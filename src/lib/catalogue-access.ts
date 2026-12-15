export const CATALOGUE_PREPARATION = "/admin/catalogue-preparation";
export const CATALOGUE_TOOL_API = "/api/admin/catalogue-tool";
export const RETAIL_DRAFT_UPLOAD = "/api/admin/products/bulk-upload";
export const B2B_DRAFT_UPLOAD = "/api/admin/b2b/import";

export const CATALOGUE_VIEWS = [
  ["retail", "Prepare retail"],
  ["b2b", "Prepare B2B"],
  ["retail-import", "Import retail drafts"],
  ["b2b-import", "Import B2B drafts"],
] as const;

export function isCatalogueEndpoint(path: string) {
  return path === CATALOGUE_TOOL_API || path.startsWith(`${CATALOGUE_TOOL_API}/`) ||
    path === RETAIL_DRAFT_UPLOAD || path === B2B_DRAFT_UPLOAD;
}
