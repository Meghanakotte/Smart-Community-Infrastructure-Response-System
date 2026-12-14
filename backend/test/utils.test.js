import assert from "node:assert/strict";
import test from "node:test";
import { haversineDistance, isDuplicateComplaint } from "../utils/duplicateDetector.js";
import { calculatePendingDays, calculatePriorityScore } from "../utils/priorityEngine.js";
import { generateEmailTemplate } from "../services/emailService.js";

test("priority score combines severity, support, and elapsed whole days", () => {
  const score = calculatePriorityScore({
    severity: "High",
    supportCount: 3,
    createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
  });
  assert.equal(score, 36);
  assert.equal(calculatePriorityScore({ createdAt: "not-a-date" }), 21);
  assert.equal(calculatePendingDays(Date.now() + 60_000), 0);
});

test("haversine distance rejects invalid coordinates and handles nearby locations", () => {
  assert.ok(haversineDistance(12.9716, 77.5946, 12.97165, 77.59465) < 10);
  assert.equal(haversineDistance(null, 77.5, 12.9, 77.5), Infinity);
  assert.equal(haversineDistance(91, 77.5, 12.9, 77.5), Infinity);
});

test("duplicate detection needs matching category, location, and issue text", () => {
  const existing = {
    category: "Road",
    location: "MG Road bus stop",
    latitude: 12.9716,
    longitude: 77.5946,
    title: "Large pothole blocking the bus lane",
    description: "Large pothole blocking the bus lane",
  };
  assert.equal(isDuplicateComplaint({
    ...existing,
    latitude: 12.97165,
    longitude: 77.59465,
  }, existing).isDuplicate, true);
  assert.equal(isDuplicateComplaint({
    ...existing,
    title: "Broken street light",
    description: "Broken street light leaves the road dark",
  }, existing).isDuplicate, false);
  assert.equal(isDuplicateComplaint({ ...existing, category: "Water" }, existing).isDuplicate, false);
});

test("email templates escape user-controlled content", () => {
  const html = generateEmailTemplate({
    recipientName: "<script>alert(1)</script>",
    complaintId: "123",
    status: "Resolved",
    updatedTime: new Date(),
    location: "Main <img src=x>",
    category: "Road",
    remarks: "<script>unsafe</script>",
  });
  assert.equal(html.includes("<script>"), false);
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&lt;img"));
});
