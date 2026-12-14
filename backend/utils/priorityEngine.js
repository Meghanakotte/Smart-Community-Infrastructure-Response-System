/**
 * Priority Score Engine
 * Priority = Severity Score + Support Count + Days Pending
 * 
 * Severity:
 * Critical = 40
 * High = 30
 * Medium = 20
 * Low = 10
 * 
 * Support Count: +1 point per supporter
 * Pending Days: +1 point per day pending
 */

export function calculateSeverityScore(severity = "Medium") {
  const norm = typeof severity === "string" ? severity.toLowerCase().trim() : "";
  switch (norm) {
    case "critical":
      return 40;
    case "high":
      return 30;
    case "medium":
      return 20;
    case "low":
      return 10;
    default:
      return 20;
  }
}

export function calculatePendingDays(createdAt) {
  if (!createdAt) return 0;
  const createdDate = new Date(createdAt);
  if (!Number.isFinite(createdDate.getTime())) return 0;
  const diffTime = Math.max(0, Date.now() - createdDate.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
}

export function calculatePriorityScore({ severity = "Medium", supportCount = 1, createdAt = new Date() }) {
  const severityScore = calculateSeverityScore(severity);
  const numericSupportCount = Number(supportCount);
  const supportersPoints = Number.isFinite(numericSupportCount)
    ? Math.max(1, Math.floor(numericSupportCount))
    : 1;
  const pendingDays = calculatePendingDays(createdAt);

  return severityScore + supportersPoints + pendingDays;
}

export function getPriorityBadge(score) {
  if (score >= 40) return { label: "High Priority", color: "danger", code: "HIGH" };
  if (score >= 25) return { label: "Medium Priority", color: "warning", code: "MEDIUM" };
  return { label: "Low Priority", color: "info", code: "LOW" };
}
