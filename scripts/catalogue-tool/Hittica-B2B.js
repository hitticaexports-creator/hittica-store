"use strict";

const $ = id => document.getElementById(id);
const drafts = [];
let config;
let preparing = false;
let exporting = false;

function status(node, message, error = false) {
  node.textContent = message;
  node.dataset.error = String(error);
}

function options(select, entries, selected) {
  select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
  if (entries.some(([value]) => value === selected)) select.value = selected;
}

function showSource() {
  const supplier = $("seller").value;
  $("url-source").hidden = !supplier;
  $("manual-source").hidden = Boolean(supplier);
  $("url").required = Boolean(supplier);
  $("url").disabled = !supplier;
  for (const id of ["source-title", "source-facts", "source-photo"]) {
    $(id).required = !supplier;
    $(id).disabled = Boolean(supplier);
  }
}

function updateCategory(preferredSeller = $("seller").value) {
  const category = config.categories.find(entry => entry.id === $("category").value);
  options($("subcategory"), [["", "Use category only"], ...Object.entries(category.subcategories)]);
  $("subcategory").disabled = !Object.keys(category.subcategories).length;
  options($("seller"), [["", "Manual entry with an authorized photo"],
    ...config.sellers.filter(seller => seller.categories.includes(category.id)).map(seller => [seller.id, seller.name])], preferredSeller);
  showSource();
}

function updateReview() {
  $("review").hidden = !drafts.length;
  $("draft-count").textContent = `${drafts.length} of ${config.limit} drafts`;
  $("prepare-button").disabled = preparing || drafts.length >= config.limit;
  $("export").disabled = exporting || !drafts.length ||
    drafts.some(draft => !draft.imageVersion || !draft.part("approved").checked || draft.editingImage);
}

function clearExportDownloads() {
  $("export-parts").replaceChildren();
  $("export-parts").hidden = true;
  status($("export-status"), "");
}

async function request(path, data) {
  const response = await catalogueFetch(`/api/b2b/${path}`, data === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || `The tool returned HTTP ${response.status}.`);
  }
  return path === "export" ? response.blob() : response.json();
}

function photoData(file) {
  if (!file || file.size > 12_000_000) throw new Error("Choose a JPEG, PNG or WebP photo smaller than 12 MB.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("The photo file could not be read."));
    reader.readAsDataURL(file);
  });
}

function download(name, blob) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function lines(value) {
  return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function readListing(item) {
  const read = key => item.part(key).value.trim();
  const specifications = lines(read("specifications")).map(line => {
    const split = line.indexOf(":");
    if (split < 1 || !line.slice(split + 1).trim()) throw new Error(`${read("title")}: enter each specification as Label: Value.`);
    return { label: line.slice(0, split).trim(), value: line.slice(split + 1).trim() };
  });
  return { title: read("title"), summary: read("summary"), description: read("description"),
    highlights: lines(read("highlights")), customization: lines(read("customization")), specifications };
}

async function updateImage(item, action) {
  if (item.editingImage) return;
  const part = item.part;
  if (!part("authorized").checked) {
    status(part("image-status"), "Confirm photo permission before preparing the catalogue image.", true);
    return;
  }
  item.editingImage = true;
  const buttons = ["clean", "replace", "use", "remove"].map(part);
  for (const button of buttons) button.disabled = true;
  part("approved").disabled = true;
  updateReview();
  status(part("image-status"), action === "clean" ? "Cleaning the product photo. Keep this tab open." : "Preparing the catalogue photo.");
  try {
    const data = { id: item.id, action, authorized: true };
    if (action === "replace") data.photo = await photoData(part("replacement").files[0]);
    const result = await request("image", data);
    item.imageVersion = result.imageVersion;
    part("image").src = result.imageUrl;
    part("image").hidden = false;
    part("empty-image").hidden = true;
    part("approved").checked = false;
    status(part("image-status"), "Compare the product and approve the current photo before export.");
  } catch (error) {
    status(part("image-status"), error.message, true);
  } finally {
    for (const button of buttons) button.disabled = false;
    part("approved").disabled = !item.imageVersion;
    item.editingImage = false;
    updateReview();
  }
}

function addDraft(item) {
  clearExportDownloads();
  const card = $("draft-template").content.firstElementChild.cloneNode(true);
  const part = name => card.querySelector(`[data-part="${name}"]`);
  item.part = part;
  const category = config.categories.find(entry => entry.id === item.category);
  part("heading").textContent = item.draft.title || "Review product";
  part("category").textContent = [category.name, category.subcategories[item.subcategory], item.reference].filter(Boolean).join(" · ");
  part("title").addEventListener("input", () => { part("heading").textContent = part("title").value || "Review product"; });
  for (const key of ["title", "summary", "description"]) part(key).value = item.draft[key];
  for (const key of ["highlights", "customization"]) part(key).value = item.draft[key].join("\n");
  part("specifications").value = item.draft.specifications.map(row => `${row.label}: ${row.value}`).join("\n");
  part("supplier").textContent = [item.source.seller, item.source.sku, item.source.url].filter(Boolean).join(" · ");
  part("facts").textContent = item.source.details;
  part("original").src = item.originalUrl;
  part("use").hidden = !item.manual;
  status(part("copy-status"), item.warning, Boolean(item.warning));
  for (const action of ["clean", "replace", "use"]) part(action).addEventListener("click", () => {
    clearExportDownloads();
    updateImage(item, action);
  });
  part("approved").addEventListener("change", updateReview);
  part("remove").addEventListener("click", () => {
    clearExportDownloads();
    drafts.splice(drafts.indexOf(item), 1);
    card.remove();
    updateReview();
  });
  drafts.push(item);
  $("drafts").append(card);
  updateReview();
  return card;
}

$("category").addEventListener("change", () => updateCategory());
$("seller").addEventListener("change", showSource);
$("prepare").addEventListener("submit", async event => {
  event.preventDefault();
  if (!config || preparing || drafts.length >= config.limit) return;
  preparing = true;
  updateReview();
  status($("prepare-status"), "Preparing the product and Hittica copy.");
  try {
    const data = { category: $("category").value, subcategory: $("subcategory").value, sellerId: $("seller").value };
    if (data.sellerId) data.sourceUrl = $("url").value.trim();
    else {
      data.sourceTitle = $("source-title").value;
      data.sourceDetails = $("source-facts").value;
      data.sourcePhoto = await photoData($("source-photo").files[0]);
    }
    const result = await request("prepare", data);
    if (drafts.some(item => item.reference === result.reference)) throw new Error("This product is already in the review batch.");
    addDraft(result).scrollIntoView({ block: "start", behavior: "smooth" });
    status($("prepare-status"), "Draft ready for copy and photo review.");
  } catch (error) {
    status($("prepare-status"), error.message, true);
  } finally {
    preparing = false;
    updateReview();
  }
});

$("legacy-zip-limit").addEventListener("change", clearExportDownloads);
$("drafts").addEventListener("input", clearExportDownloads);
$("export").addEventListener("click", async () => {
  if (exporting) return;
  exporting = true;
  clearExportDownloads();
  $("legacy-zip-limit").disabled = true;
  updateReview();
  try {
    const items = drafts.map(item => ({
      id: item.id, imageVersion: item.imageVersion, approved: item.part("approved").checked, listing: readListing(item),
    }));
    const limit = $("legacy-zip-limit").checked ? 5 : config.limit;
    const packages = [];
    for (let start = 0; start < items.length; start += limit) {
      packages.push(await request("export", { items: items.slice(start, start + limit) }));
    }
    if (packages.length === 1) {
      download("hittica-b2b-catalogue.zip", packages[0]);
      status($("export-status"), "B2B catalogue ZIP downloaded. Preview and import it in B2B Catalogue in Hittica Admin.");
    } else {
      packages.forEach((zip, index) => {
        const part = index + 1;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary";
        button.textContent = `Download ZIP ${part} of ${packages.length}`;
        button.addEventListener("click", () => download(`hittica-b2b-catalogue-part-${part}.zip`, zip));
        $("export-parts").append(button);
      });
      $("export-parts").hidden = false;
      status($("export-status"), "Download and import each ZIP separately in B2B Catalogue in Hittica Admin.");
    }
  } catch (error) {
    status($("export-status"), error.message, true);
  } finally {
    exporting = false;
    $("legacy-zip-limit").disabled = false;
    updateReview();
  }
});

$("intake").addEventListener("click", () => {
  const intake = drafts.map(item => ({ reference: item.reference, category: item.category, ...item.source }));
  download("hittica-b2b-private-intake.json", new Blob([JSON.stringify(intake, null, 2)], { type: "application/json" }));
});

request("config").then(result => {
  config = result;
  $("version").textContent = `· Tool ${config.version}`;
  options($("category"), config.categories.map(entry => [entry.id, entry.name]), "equestrian");
  updateCategory("tm-exports");
  updateReview();
}).catch(error => status($("prepare-status"), error.message, true));
