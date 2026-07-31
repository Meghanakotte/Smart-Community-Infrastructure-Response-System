/**
 * Automatically assign department based on complaint category.
 * Rules:
 * - Road Damage / Road / Pothole -> Roads Department
 * - Street Light -> Electricity Department
 * - Garbage -> Sanitation
 * - Water Leakage -> Water Supply
 * - Drainage -> Drainage Department
 * - Public Park / Park -> Parks Department
 * - Traffic Signal / Traffic -> Traffic Department
 */

export function assignDepartment(category = "") {
  const normCategory = (category || "").toLowerCase().trim();

  if (normCategory.includes("road") || normCategory.includes("pothole")) {
    return "Roads Department";
  }
  if (normCategory.includes("light") || normCategory.includes("electric")) {
    return "Electricity Department";
  }
  if (normCategory.includes("garbage") || normCategory.includes("waste") || normCategory.includes("sanitation")) {
    return "Sanitation";
  }
  if (normCategory.includes("water") || normCategory.includes("leakage")) {
    return "Water Supply";
  }
  if (normCategory.includes("drainage") || normCategory.includes("sewage")) {
    return "Drainage Department";
  }
  if (normCategory.includes("park") || normCategory.includes("garden")) {
    return "Parks Department";
  }
  if (normCategory.includes("traffic") || normCategory.includes("signal")) {
    return "Traffic Department";
  }

  return "General Municipal Services";
}
