"""B2B catalogue taxonomy, WooCommerce product extraction and draft archive contract."""

import html
import io
import json
import re
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from zipfile import ZIP_STORED, ZipFile

B2B_CATEGORIES = {
    "belts": ("Belts", {}),
    "wallets": ("Wallets", {}),
    "bags": ("Bags", {}),
    "jackets": ("Jackets", {}),
    "shoes": ("Shoes", {}),
    "sandals": ("Sandals", {}),
    "equestrian": ("Equestrian", {
        "saddles": "Saddles", "english-saddles": "English Saddles",
        "bridles-headgear": "Bridles & Headgear", "saddle-pads": "Saddle Pads",
        "horse-rugs": "Horse Rugs", "horse-boots": "Horse Boots & Leg Protection",
        "fly-veils": "Fly Veils", "fly-masks": "Fly Masks",
        "horse-harness-sets": "Horse Harness Sets", "hay-nets": "Hay Nets",
        "leather-belts-bags": "Leather Belts & Bags"
    }),
    "pet-products": ("Pet Products", {
        "dog-collars": "Dog Collars", "dog-leads": "Dog Leads",
        "dog-harnesses": "Dog Harnesses", "dog-coats": "Dog Coats"
    }),
}
LIMIT = 10
MAX_ZIP_BYTES = 20 * 1024 * 1024
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
TEXT_BREAKS = {"p", "li", "br", "h2", "h3", "h4", "td", "th"}
PRIVATE_TEXT = re.compile(r"https?://|www\.|wa\.me|[<>@]|\b(?:[\w-]+\.)+(?:com|in|net|org|shop|store)\b|"
                          r"\bTM-[A-Z0-9]+(?:-[A-Z0-9]+)+\b|[₹€$£]\s*\d|"
                          r"\b(?:USD|INR|GBP|EUR)\s*\d|\+?\d(?:[ .()\-]*\d){9,14}(?!\d)", re.I)
QUOTE_TERMS = re.compile(r"\b(?:moq|minimum order|lead[- ]?time|price|pricing|availability|sku|article(?: no)?|"
                         r"manufacturer|supplier|contact)\b", re.I)
PET_CATEGORY = re.compile(r"(?:^|[-/])(?:pet(?:-products)?|dog|dogs|canine|cat|cats)(?:[-/]|$)", re.I)
HORSE_CATEGORY = re.compile(r"(?:^|[-/])(?:equestrian|saddle[s]?|saddlery|bridle[s]?|headgear|horses?|horsewear|"
                            r"tack|girth[s]?|rein[s]?|halter[s]?|stirrup[s]?|fly|hay|harness)(?:[-/]|$)", re.I)


def plain(value):
    return " ".join(html.unescape(str(value or "")).split())


def brand_term(term):
    return re.compile(r"(?<!\w)" + re.escape(term) + r"(?!\w)", re.I)


class WooProductPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack = []
        self.text = {key: [] for key in ("title", "sku", "short", "long")}
        self.categories = []
        self.images = []
        self.meta_image = ""
        self.cell = []
        self.row = []
        self.specs = []

    def handle_starttag(self, tag, attrs):
        attrs = {key: value or "" for key, value in attrs}
        classes = set(attrs.get("class", "").split())
        section = self.stack[-1][1] if self.stack else ""
        if tag == "h1":
            section = "title"
        if "sku" in classes:
            section = "sku"
        if "woocommerce-product-details__short-description" in classes:
            section = "short"
        if attrs.get("id") == "tab-description" or "woocommerce-Tabs-panel--description" in classes:
            section = "long"
        if "woocommerce-product-gallery__image" in classes:
            section = "image"
        if "posted_in" in classes or "woocommerce-breadcrumb" in classes or attrs.get("id") == "kadence-breadcrumbs":
            section = "category"
        if tag in ("script", "style", "noscript"):
            section = ""
        if tag == "a" and section == "category" and "/product-category/" in attrs.get("href", ""):
            self.categories.append(attrs["href"])
        if section == "image":
            image = attrs.get("href") if tag == "a" else (attrs.get("data-large_image") or attrs.get("src")) if tag == "img" else None
            if image:
                self.images.append(image)
        if tag == "meta" and attrs.get("property") == "og:image":
            self.meta_image = attrs.get("content", "")
        if section in self.text and tag in TEXT_BREAKS:
            self.text[section].append(" ")
        if section == "long" and tag == "tr":
            self.row = []
        if section == "long" and tag in ("td", "th"):
            self.cell = []
        if tag not in VOID_TAGS:
            self.stack.append((tag, section))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID_TAGS:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if not self.stack:
            return
        _, section = self.stack[-1]
        if section in self.text:
            self.text[section].append(data)
        if section == "long" and any(tag in ("td", "th") for tag, scope in self.stack if scope == "long"):
            self.cell.append(data)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index][0] == tag:
                _, section = self.stack[index]
                del self.stack[index:]
                if section == "long" and tag in ("td", "th"):
                    self.row.append(plain("".join(self.cell)))
                if section == "long" and tag == "tr" and len(self.row) == 2 and all(self.row):
                    self.specs.append({"label": self.row[0], "value": self.row[1]})
                break


def parse_equestrian_page(page_html, address):
    page = WooProductPage()
    page.feed(page_html)
    paths = [urlsplit(urljoin(address, url)).path.lower().removeprefix("/product-category/") for url in page.categories]
    if not any(HORSE_CATEGORY.search(path) for path in paths) or any(PET_CATEGORY.search(path) for path in paths):
        raise ValueError("Choose a product in the supplier’s Equestrian catalogue.")
    fields = {key: plain("".join(parts)) for key, parts in page.text.items()}
    image = next(iter(page.images), page.meta_image)
    if not fields["title"] or not (fields["short"] or fields["long"]) or not image:
        raise ValueError("The supplier page is missing a product title, description or primary photo.")
    paths = [segment for path in paths for segment in path.split("/") if segment]
    subcategory = next((segment for segment in reversed(paths) if segment in B2B_CATEGORIES["equestrian"][1]), "")
    return {
        "title": fields["title"], "description": plain(fields["short"] + " " + fields["long"])[:8000],
        "sku": fields["sku"], "photo": urljoin(address, image), "specifications": page.specs[:20],
        "subcategory": subcategory,
    }


def checked_text(value, minimum, maximum, field, blocked):
    text = value.strip() if isinstance(value, str) else ""
    if not minimum <= len(text) <= maximum:
        raise ValueError(f"{field} must be {minimum} to {maximum} characters.")
    if PRIVATE_TEXT.search(text) or any(brand_term(term).search(text) for term in blocked if term):
        raise ValueError(f"{field} contains supplier, pricing or contact information. Edit the public copy.")
    return text


def checked_listing(value, blocked):
    if not isinstance(value, dict):
        raise ValueError("Review and complete the catalogue copy.")
    listing = {
        "title": checked_text(value.get("title"), 2, 120, "Title", blocked),
        "summary": checked_text(value.get("summary"), 10, 420, "Summary", blocked),
        "description": checked_text(value.get("description"), 20, 2800, "Description", blocked),
    }
    for key in ("highlights", "customization"):
        entries = value.get(key, [])
        if not isinstance(entries, list) or len(entries) > 8:
            raise ValueError(f"Use up to eight {key} lines.")
        listing[key] = [checked_text(line, 1, 240, key.capitalize(), blocked) for line in entries]
    specs = value.get("specifications", [])
    if not isinstance(specs, list) or len(specs) > 20 or any(not isinstance(row, dict) for row in specs):
        raise ValueError("Use up to twenty specification rows with a label and value.")
    listing["specifications"] = []
    for spec in specs:
        label = checked_text(spec.get("label"), 1, 60, "Specification label", blocked)
        if QUOTE_TERMS.search(label):
            raise ValueError("Keep order terms and supplier references out of the specifications.")
        listing["specifications"].append({
            "label": label, "value": checked_text(spec.get("value"), 1, 240, "Specification value", blocked)
        })
    return listing


def make_b2b_zip(products, images):
    output = io.BytesIO()
    with ZipFile(output, "w", ZIP_STORED) as archive:
        archive.writestr("b2b.json", json.dumps({
            "schema": "hittica-b2b-catalog", "version": 1, "products": products,
        }, ensure_ascii=False, indent=2))
        for name, asset in images.items():
            archive.writestr(name, asset)
    if output.tell() > MAX_ZIP_BYTES:
        raise ValueError("The B2B ZIP exceeds 20 MB. Export fewer products.")
    return output.getvalue()
