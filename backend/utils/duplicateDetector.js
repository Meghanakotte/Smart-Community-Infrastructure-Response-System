/**
 * Intelligent Duplicate Detection Utility
 * Uses case-insensitive token/keyword overlap (Jaccard similarity) and Haversine distance formula (~100m).
 */

// Calculate Haversine distance between two lat/lon points in meters
export function haversineDistance(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((coordinate) => coordinate == null || coordinate === "")) return Infinity;
  const coordinates = [lat1, lon1, lat2, lon2].map(Number);
  if (
    coordinates.some((coordinate) => !Number.isFinite(coordinate)) ||
    coordinates[0] < -90 || coordinates[0] > 90 ||
    coordinates[2] < -90 || coordinates[2] > 90 ||
    coordinates[1] < -180 || coordinates[1] > 180 ||
    coordinates[3] < -180 || coordinates[3] > 180
  ) return Infinity;
  [lat1, lon1, lat2, lon2] = coordinates;
  
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  const boundedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(boundedA), Math.sqrt(1 - boundedA));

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
 * A duplicate must have the same category, a nearby/similar location, and
 * overlapping issue text; proximity alone must not merge unrelated reports.
 */
export function isDuplicateComplaint(newComplaint, existingComplaint) {
  // Check category match
  const cat1 = (newComplaint.category || "").toLowerCase().trim();
  const cat2 = (existingComplaint.category || "").toLowerCase().trim();
  if (!cat1 || cat1 !== cat2) {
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
  const locationMatches =
    distanceMeters <= 100 ||
    locSim >= 0.6 ||
    (loc1.length > 0 && loc2.length > 0 && (loc1 === loc2 || loc1.includes(loc2) || loc2.includes(loc1)));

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

  if (combinedTextSim >= 0.2) {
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
