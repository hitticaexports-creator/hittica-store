"use strict";

const catalogueBase = "/api/admin/catalogue-tool";

window.catalogueFetch = async function catalogueFetch(path, options) {
  const response = await fetch(catalogueBase + path, options);
  if (response.status !== 202) return response;
  const { jobId } = await response.json();
  if (!/^[a-f\d]{32}$/.test(jobId)) throw new Error("Preparation could not start.");
  for (;;) {
    await new Promise(resolve => setTimeout(resolve, 2000));
    const poll = await fetch(catalogueBase + "/api/jobs/" + jobId);
    if (!poll.ok) return poll;
    const result = await poll.json();
    if (!result.pending) {
      return new Response(JSON.stringify(result.data), {
        status: result.status,
        headers: { "Content-Type": "application/json" },
      });
    }
  }
};

window.uploadCatalogueDrafts = async function uploadCatalogueDrafts(packages, channel, report) {
  const retail = channel === "retail";
  const endpoint = retail ? "/api/admin/products/bulk-upload" : "/api/admin/b2b/import";
  const filename = retail ? "hittica-grouped-products.zip" : "hittica-b2b-catalogue.zip";
  const totals = { created: 0, skipped: 0, issues: [] };
  const describe = () => `${totals.created} drafts uploaded. ${totals.skipped} existing or duplicate products skipped.`;
  const issue = (row) => totals.issues.push(`${row.name || "Row " + row.row}: ${row.reason || "Upload failed."}`);

  for (const [index, file] of packages.entries()) {
    report(`Uploading batch ${index + 1} of ${packages.length}. ${describe()}`);
    const data = new FormData();
    data.append("file", file, filename);
    try {
      const response = await fetch(`${endpoint}?mode=import`, { method: "POST", body: data });
      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(failure.error || `Server returned HTTP ${response.status}.`);
      }
      if (retail) {
        const events = (await response.text()).split("\n").filter(Boolean).map(line => JSON.parse(line));
        for (const event of events) {
          if (event.type === "start") (event.invalid || []).forEach(issue);
          if (event.type === "row" && event.status === "failed") issue(event);
          if (event.type === "error") totals.issues.push(event.message);
        }
        const done = events.find(event => event.type === "done");
        if (!done) throw new Error("The server did not confirm this batch.");
        totals.created += done.created;
        totals.skipped += done.skipped;
      } else {
        const result = await response.json();
        if (!Number.isInteger(result.created)) throw new Error("The server did not confirm this batch.");
        totals.created += result.created;
        totals.skipped += result.duplicates.length;
        result.invalid.forEach(issue);
        result.results.filter(row => row.status === "failed").forEach(issue);
      }
    } catch (error) {
      totals.issues.push(`Batch ${index + 1}: ${error.message} You can retry the upload. Already saved drafts will be skipped.`);
      break;
    }
  }
  report([describe(), ...totals.issues].join("\n"), totals.issues.length > 0);
};
