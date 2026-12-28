export function canRunEditSorceJob(job, userId) {
  return Boolean(
    job &&
    typeof userId === "string" &&
    userId.length > 0 &&
    job.target_agent === "edit_sorc" &&
    job.status === "approved" &&
    job.approved_by === userId
  );
}

export function hasSingleClaimedJob(rows) {
  return Array.isArray(rows) && rows.length === 1;
}

export function createEditSorceFailurePatch(currentStatus, code, detail, now = new Date().toISOString()) {
  if (currentStatus !== "running") return null;
  return {
    status: "failed",
    result: {
      error_code: String(code || "EDIT_SORC_EXECUTION_FAILED").slice(0, 100),
      detail: String(detail || "").slice(0, 500)
    },
    updated_at: now
  };
}
