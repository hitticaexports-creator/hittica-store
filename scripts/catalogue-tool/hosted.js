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
