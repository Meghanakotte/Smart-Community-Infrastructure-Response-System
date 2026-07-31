/**
 * Intelligent Duplicate Detection Utility
 * Uses case-insensitive token/keyword overlap (Jaccard similarity) and Haversine distance formula (~100m).
 */

// Calculate Haversine distance between two lat/lon points in meters
export function haversineDistance(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return Infinity;
  
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // Distance in meters
}

// Helper to normalize and tokenize text into lowercase word sets
function tokenize(text = "") {
  if (!text) return new Set();
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\w\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length > 2) // Ignore very short words like "in", "on", "a"
  );
}

// Compute Jaccard similarity index between two texts
export function textSimilarity(text1 = "", text2 = "") {
  const setA = tokenize(text1);
  const setB = tokenize(text2);

  if (setA.size === 0 || setB.size === 0) return 0;

  let intersectionSize = 0;
  for (const word of setA) {
    if (setB.has(word)) intersectionSize++;
  }

  const unionSize = new Set([...setA, ...setB]).size;
  return unionSize === 0 ? 0 : intersectionSize / unionSize;
}

/**
 * Check if a new complaint candidate matches an existing complaint.
 * Criteria:
 * 1. Same category (normalized)
 * 2. Same/similar location OR distance <= 100 meters
 * 3. Title/Description similarity > threshold (e.g. 0.25)
 */
export function isDuplicateComplaint(newComplaint, existingComplaint) {
  // Check category match
  const cat1 = (newComplaint.category || "").toLowerCase().trim();
  const cat2 = (existingComplaint.category || "").toLowerCase().trim();
  if (cat1 !== cat2 && !cat1.includes(cat2) && !cat2.includes(cat1)) {
    return { isDuplicate: false, score: 0, reason: null };
  }

  // Check geo distance if lat/lon provided
  let distanceMeters = Infinity;
  if (
    newComplaint.latitude != null &&
    newComplaint.longitude != null &&
    existingComplaint.latitude != null &&
    existingComplaint.longitude != null
  ) {
    distanceMeters = haversineDistance(
      newComplaint.latitude,
      newComplaint.longitude,
      existingComplaint.latitude,
      existingComplaint.longitude
    );
  }

  // Check location string similarity
  const loc1 = (newComplaint.location || newComplaint.locationName || "").toLowerCase();
  const loc2 = (existingComplaint.location || existingComplaint.locationName || "").toLowerCase();
  const locSim = textSimilarity(loc1, loc2);
  const locationMatches = distanceMeters <= 100 || locSim > 0.4 || loc1 === loc2 || loc1.includes(loc2) || loc2.includes(loc1);

  if (!locationMatches) {
    return { isDuplicate: false, score: 0, reason: null };
  }

  // Check text similarity of title and description
  const title1 = newComplaint.title || newComplaint.description || "";
  const title2 = existingComplaint.title || existingComplaint.description || "";
  const titleSim = textSimilarity(title1, title2);

  const desc1 = newComplaint.description || "";
  const desc2 = existingComplaint.description || "";
  const descSim = textSimilarity(desc1, desc2);

  const combinedTextSim = Math.max(titleSim, descSim, (titleSim + descSim) / 2);

  // If geo distance <= 100 meters and same category, or location matches + text similarity >= 0.2
  if (distanceMeters <= 100 || combinedTextSim >= 0.2 || locSim >= 0.6) {
    return {
      isDuplicate: true,
      score: combinedTextSim,
      distanceMeters: Math.round(distanceMeters),
      reason: distanceMeters <= 100 
        ? `Located within ${Math.round(distanceMeters)}m in the same category` 
        : `High location and description similarity (${Math.round(combinedTextSim * 100)}%)`,
    };
  }

  return { isDuplicate: false, score: combinedTextSim, reason: null };
}
