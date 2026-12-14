"""Private loopback worker for the authenticated Hittica catalogue workspace."""

from concurrent.futures import ThreadPoolExecutor
from hmac import compare_digest
from pathlib import Path
from threading import Lock
from time import monotonic
from uuid import uuid4
import json
import os
import re

from PIL import Image
import hittica_auto as tool


PORT = 8791
BASE = "/api/admin/catalogue-tool"
MAX_BODY = 21 * 1024 * 1024
JOB_TTL = 60 * 60
MAX_WORKERS = 2
MAX_COMPLETED = 24
SLOW = {"/api/prepare", "/api/covers", "/api/b2b/prepare", "/api/b2b/image"}
OWNER_ONLY = {"/api/categories", "/api/pose-default"}
EXPECTED_ERRORS = (ValueError, KeyError, OSError, TypeError, Image.DecompressionBombError)


def prefixed(value):
    if isinstance(value, str) and value.startswith(("/b2b/assets/", "/pose-default/")):
        return BASE + value
    if isinstance(value, list):
        return [prefixed(item) for item in value]
    if isinstance(value, dict):
        return {key: prefixed(item) for key, item in value.items()}
    return value


def run_action(path, payload, owner, admin, secret):
    if path == "/api/prepare":
        rows = payload.get("products")
        shared = payload.get("batchPose")
        poses = (rows if isinstance(rows, list) else []) + [shared]
        if any(isinstance(pose, dict) and pose.get("poseUrl") for pose in poses):
            raise ValueError("Upload the pose as an image file in the catalogue workspace.")
        drafts, errors, issues, assets, originals, meta, default = tool.prepare_products(
            payload, secret, save_defaults=admin,
        )
        identifier = uuid4().hex
        with tool.BATCHES_LOCK:
            if len(tool.BATCHES) >= 8:
                del tool.BATCHES[next(iter(tool.BATCHES))]
            tool.BATCHES[identifier] = {"owner": owner, "assets": assets, "originals": originals, "rows": meta}
        return {"drafts": drafts, "rowErrors": errors, "issues": issues, "batchId": identifier,
                "exportSize": list(tool.EXPORT_SIZE), "poseDefault": default}
    if path == "/api/covers":
        with tool.BATCHES_LOCK:
            batch = tool.BATCHES.get(str(payload.get("batchId", "")))
        if not batch or batch.get("owner") != owner:
            raise ValueError("This batch is unavailable. Prepare it again.")
        made, errors = tool.make_covers(batch, payload.get("rowIds"), secret)
        return {"covers": made, "issues": errors}
    if path == "/api/b2b/prepare":
        return tool.prepare_b2b(payload, secret, owner=owner)
    if path == "/api/b2b/image":
        return tool.prepare_b2b_image(payload, secret, owner=owner)
    if path == "/api/categories" and admin:
        return tool.add_category(payload.get("name"), payload.get("storeCategory"))
    if path == "/api/pose-default" and admin:
        if payload.get("poseUrl"):
            raise ValueError("Upload the default pose as an image file.")
        return tool.set_category_default_pose(payload)
    raise ValueError("This action is unavailable.")


class Jobs:
    def __init__(self, secret):
        self.secret = secret
        self.lock = Lock()
        self.jobs = {}
        self.pool = ThreadPoolExecutor(max_workers=MAX_WORKERS)

    def start(self, path, payload, owner, admin):
        with self.lock:
            active = [job for job in self.jobs.values() if "status" not in job]
            if len(active) >= MAX_WORKERS or any(job["owner"] == owner for job in active):
                return None
            cutoff = monotonic() - JOB_TTL
            completed = [key for key, job in self.jobs.items() if "status" in job]
            for key in completed[:-MAX_COMPLETED]:
                del self.jobs[key]
            for key in completed[-MAX_COMPLETED:]:
                if self.jobs[key]["finished"] < cutoff:
                    del self.jobs[key]
            identifier = uuid4().hex
            self.jobs[identifier] = {"owner": owner}
            self.pool.submit(self.run, identifier, path, payload, owner, admin)
            return identifier

    def run(self, identifier, path, payload, owner, admin):
        status = 200
        try:
            data = prefixed(run_action(path, payload, owner, admin, self.secret))
        except EXPECTED_ERRORS as error:
            status, data = 400, {"error": str(error)}
        except Exception as error:
            print(f"Catalogue job failed ({type(error).__name__}).", flush=True)
            status, data = 500, {"error": "Preparation stopped unexpectedly. Please try again."}
        with self.lock:
            self.jobs[identifier].update(status=status, data=data, finished=monotonic())

    def read(self, identifier, owner):
        with self.lock:
            job = self.jobs.get(identifier)
            if not job or job["owner"] != owner or monotonic() - job.get("finished", monotonic()) > JOB_TTL:
                return None
            if "status" not in job:
                return {"pending": True}
            return {"status": job["status"], "data": job["data"]}


class HostedHandler(tool.Handler):
    @property
    def owner(self):
        return self.headers.get("X-Hittica-User", "")

    @property
    def admin(self):
        return self.headers.get("X-Hittica-Role") == "ADMIN"

    def local(self):
        token = self.headers.get("X-Hittica-Token", "").encode("utf-8")
        return (self.headers.get("Host") == f"127.0.0.1:{PORT}"
                and compare_digest(token, self.server.proxy_token)
                and re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", self.owner)
                and self.headers.get("X-Hittica-Role") in ("ADMIN", "CATALOGUE_STAFF"))

    def do_GET(self):
        if not self.local():
            self.send_json(403, {"error": "Catalogue access required."})
            return
        path = self.path.split("?", 1)[0]
        if path == "/hosted.js":
            self.send_data(200, (tool.HERE / "hosted.js").read_bytes(), "text/javascript; charset=utf-8")
            return
        if path == "/api/config":
            self.send_json(200, {**prefixed(tool.public_config()), "canManageCategories": self.admin})
            return
        match = re.fullmatch(r"/api/jobs/([a-f0-9]{32})", path)
        if match:
            job = self.server.jobs.read(match[1], self.owner)
            self.send_json(200 if job is not None else 404, job or {"error": "This preparation has expired."})
            return
        super().do_GET()

    def do_POST(self):
        if not self.local() or (self.path in OWNER_ONLY and not self.admin):
            self.send_json(403, {"error": "Catalogue access required."})
            return
        if self.path not in SLOW | OWNER_ONLY | {"/api/b2b/export"}:
            self.send_json(404, {"error": "Unknown catalogue tool route."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY:
                raise ValueError("The request is too large or empty.")
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError("Send a JSON object.")
            if self.path in SLOW:
                identifier = self.server.jobs.start(self.path, payload, self.owner, self.admin)
                if identifier is None:
                    self.send_json(429, {"error": "A preparation is running. Please try again when it finishes."})
                else:
                    self.send_json(202, {"jobId": identifier})
            elif self.path == "/api/b2b/export":
                self.send_data(200, tool.export_b2b(payload, owner=self.owner), "application/zip")
            else:
                self.send_json(200, prefixed(run_action(self.path, payload, self.owner, self.admin, self.server.secret)))
        except EXPECTED_ERRORS as error:
            self.send_json(400, {"error": str(error)})


def main():
    proxy_token = os.environ.get("HITTICA_CATALOGUE_PROXY_TOKEN", "")
    secret = os.environ.get("OPENAI_API_KEY", "")
    data_dir = os.environ.get("HITTICA_CATALOGUE_DATA_DIR", "")
    if len(proxy_token) < 32 or not secret or not data_dir:
        raise SystemExit("Configure the catalogue proxy token, OpenAI key and state directory.")
    state = Path(data_dir)
    state.mkdir(parents=True, exist_ok=True)
    tool.SELLERS_FILE = state / "sellers.json"
    tool.CATEGORIES_FILE = state / "custom-categories.json"
    tool.SAVED_POSES_DIR = state / "saved-defaults"
    if not tool.load_sellers():
        raise SystemExit("Install the private seller registry in the catalogue state directory.")
    with tool.LocalServer(("127.0.0.1", PORT), HostedHandler) as server:
        server.proxy_token = proxy_token.encode("utf-8")
        server.secret = secret
        server.jobs = Jobs(secret)
        server.app_html = tool.APP.read_bytes()
        print(f"Hittica Listing Preparation listening on 127.0.0.1:{PORT}.", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
