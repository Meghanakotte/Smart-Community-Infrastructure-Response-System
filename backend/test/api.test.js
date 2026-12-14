import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { hash } from "bcryptjs";
import { connect, disconnect } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.JWT_SECRET ||= "test-only-signing-key-with-at-least-32-characters";
process.env.NODE_ENV = "test";

const [{ app }, { AdminModel }, { citizenModel }, { ComplaintModel }] = await Promise.all([
  import("../server.js"),
  import("../schema/adminSchema.js"),
  import("../schema/citizenSchema.js"),
  import("../schema/complaintSchema.js"),
]);

let mongo;
let server;
let baseUrl;
let userSequence = 0;
let primary;
let other;
let adminCookie;
let complaintId;
let complaintOwnerId;

async function request(path, { method = "GET", body, cookie } = {}) {
  const headers = { origin: "http://localhost:5173" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  const setCookie = response.headers.get("set-cookie");
  return {
    status: response.status,
    data,
    cookie: setCookie ? setCookie.split(";")[0] : null,
  };
}

async function registerAndLogin() {
  userSequence += 1;
  const username = `citizen${userSequence}`;
  const registration = await request("/city-api/citizen/register", {
    method: "POST",
    body: {
      username,
      password: "CitizenPass123!",
      email: `${username}@example.com`,
      phoneNumber: "9876543210",
    },
  });
  assert.equal(registration.status, 201);
  const login = await request("/city-api/citizen/login", {
    method: "POST",
    body: { username, password: "CitizenPass123!" },
  });
  assert.equal(login.status, 200);
  assert.ok(login.cookie);
  assert.equal(Object.hasOwn(login.data.UserData, "password"), false);
  return { username, id: String(login.data.UserData._id), cookie: login.cookie };
}

before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await connect(mongo.getUri());
  await Promise.all([citizenModel.init(), ComplaintModel.init(), AdminModel.init()]);
  await AdminModel.create({
    username: "test-admin",
    password: await hash("AdminPass123!", 10),
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  primary = await registerAndLogin();
  other = await registerAndLogin();
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await disconnect();
  if (mongo) await mongo.stop();
});

test("registration validates input, hashes passwords, and authenticates a citizen", async () => {
  const invalid = await request("/city-api/citizen/register", {
    method: "POST",
    body: { username: "x", password: "short", email: "bad", phoneNumber: "1" },
  });
  assert.equal(invalid.status, 400);
  const tooLongPassword = await request("/city-api/citizen/register", {
    method: "POST",
    body: {
      username: "longpassword",
      password: "p".repeat(73),
      email: "long@example.com",
      phoneNumber: "9876543210",
    },
  });
  assert.equal(tooLongPassword.status, 400);
  const citizen = await citizenModel.findById(primary.id).lean();
  assert.notEqual(citizen.password, "CitizenPass123!");
  assert.match(citizen.password, /^\$2/);

  const identity = await request("/city-api/citizen/auth/me", { cookie: primary.cookie });
  assert.equal(identity.status, 200);
  assert.equal(identity.data.user.username, primary.username);
  assert.equal((await request("/city-api/citizen/auth/me")).status, 401);

  const profile = await request(`/city-api/citizen/citizen/${primary.id}`, { cookie: primary.cookie });
  assert.equal(profile.status, 200);
  assert.equal(Object.hasOwn(profile.data, "password"), false);
  assert.equal((await request(`/city-api/citizen/citizen/${primary.id}`, { cookie: other.cookie })).status, 403);
});

test("complaint submission validates coordinates and routes a valid report", async () => {
  const invalid = await request(`/city-api/citizen/${primary.id}/complaints`, {
    method: "POST",
    cookie: primary.cookie,
    body: {
      location: "MG Road bus stop",
      category: "Road",
      description: "Large pothole blocking the bus lane",
      latitude: 120,
      longitude: 77.5946,
    },
  });
  assert.equal(invalid.status, 400);

  const result = await request(`/city-api/citizen/${primary.id}/complaints`, {
    method: "POST",
    cookie: primary.cookie,
    body: {
      location: "MG Road bus stop",
      locationName: "MG Road",
      latitude: 12.9716,
      longitude: 77.5946,
      category: "Road",
      description: "Large pothole blocking the bus lane",
      severity: "Critical",
    },
  });
  assert.equal(result.status, 201);
  assert.equal(result.data.complaint.department, "Roads Department");
  assert.equal(result.data.complaint.timeline.length, 1);
  complaintId = String(result.data.complaint._id);
  complaintOwnerId = primary.id;

  const history = await request(`/city-api/citizen/track/${primary.username}`, { cookie: primary.cookie });
  assert.equal(history.status, 200);
  assert.equal(history.data.items[0].complaints[0]._id, complaintId);
});

test("duplicate detection matches similar reports but not unrelated nearby issues", async () => {
  const duplicate = await request("/city-api/citizen/complaints/check-duplicate", {
    method: "POST",
    body: {
      category: "Road",
      location: "MG Road bus stop",
      latitude: 12.97165,
      longitude: 77.59465,
      title: "Large pothole blocking the bus lane",
      description: "Large pothole blocking the bus lane",
    },
  });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.data.hasDuplicate, true);

  const differentIssue = await request("/city-api/citizen/complaints/check-duplicate", {
    method: "POST",
    body: {
      category: "Road",
      location: "MG Road bus stop",
      latitude: 12.97165,
      longitude: 77.59465,
      title: "A damaged pedestrian crossing",
      description: "The painted crossing is missing near the bus stop",
    },
  });
  assert.equal(differentIssue.data.hasDuplicate, false);

  const merged = await request(`/city-api/citizen/${other.id}/complaints`, {
    method: "POST",
    cookie: other.cookie,
    body: {
      location: "MG Road bus stop",
      latitude: 12.97165,
      longitude: 77.59465,
      category: "Road",
      description: "Large pothole blocking the bus lane",
      severity: "Critical",
    },
  });
  assert.equal(merged.status, 200);
  assert.equal(merged.data.isDuplicate, true);
  assert.equal(merged.data.complaint.supportCount, 2);

  const ownerCannotSupport = await request(`/city-api/citizen/complaint/${complaintId}/support`, {
    method: "POST",
    cookie: primary.cookie,
  });
  assert.equal(ownerCannotSupport.status, 409);
});

test("supporting, search filtering, priority scoring, and pagination work", async () => {
  const supporter = await registerAndLogin();
  const support = await request(`/city-api/citizen/complaint/${complaintId}/support`, {
    method: "POST",
    cookie: supporter.cookie,
  });
  assert.equal(support.status, 200);
  assert.equal(support.data.complaint.supportCount, 3);
  const repeatSupport = await request(`/city-api/citizen/complaint/${complaintId}/support`, {
    method: "POST",
    cookie: supporter.cookie,
  });
  assert.equal(repeatSupport.status, 400);

  const secondComplaint = await request(`/city-api/citizen/${other.id}/complaints`, {
    method: "POST",
    cookie: other.cookie,
    body: {
      location: "Lake View water tower",
      category: "Water Leakage",
      description: "A water pipe has burst beside the tower",
      severity: "Low",
    },
  });
  assert.equal(secondComplaint.status, 201);

  const invalidPage = await request("/city-api/citizen/complaints/search?page=0&limit=1");
  assert.equal(invalidPage.status, 400);
  const secondPage = await request("/city-api/citizen/complaints/search?page=2&limit=1");
  assert.equal(secondPage.status, 200);
  assert.equal(secondPage.data.items.length, 1);
  assert.equal(secondPage.data.pagination.total, 2);
  assert.equal(secondPage.data.pagination.pages, 2);

  const search = await request("/city-api/citizen/complaints/search?search=pothole&priority=HIGH&page=1&limit=1");
  assert.equal(search.status, 200);
  assert.equal(search.data.items.length, 1);
  assert.equal(search.data.pagination.total, 1);
  assert.ok(search.data.items[0].priorityScore >= 40);
});

test("citizens cannot access admin workflows or another citizen's complaints", async () => {
  assert.equal((await request("/city-api/admin/analytics")).status, 401);
  assert.equal((await request("/city-api/admin/analytics", { cookie: primary.cookie })).status, 403);
  const crossOrigin = await fetch(`${baseUrl}/city-api/citizen/${primary.id}/complaints`, {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      cookie: primary.cookie,
      "content-type": "application/json",
    },
    body: JSON.stringify({}),
  });
  assert.equal(crossOrigin.status, 403);
  assert.equal((await request(`/city-api/citizen/track/${primary.username}`, { cookie: other.cookie })).status, 403);

  const forbiddenDelete = await request(`/city-api/citizen/complaint/${complaintOwnerId}/${complaintId}`, {
    method: "DELETE",
    cookie: other.cookie,
  });
  assert.equal(forbiddenDelete.status, 403);
});

test("admin login, status transition, timeline, analytics, and input validation work", async () => {
  const login = await request("/city-api/citizen/admin", {
    method: "POST",
    body: { username: "test-admin", password: "AdminPass123!" },
  });
  assert.equal(login.status, 200);
  adminCookie = login.cookie;

  const invalidStatus = await request(`/city-api/admin/complaint/${complaintOwnerId}/${complaintId}/status`, {
    method: "PATCH",
    cookie: adminCookie,
    body: { status: "made-up-status" },
  });
  assert.equal(invalidStatus.status, 400);

  const update = await request(`/city-api/admin/complaint/${complaintOwnerId}/${complaintId}/status`, {
    method: "PATCH",
    cookie: adminCookie,
    body: { status: "resolved", feedback: "Repair completed." },
  });
  assert.equal(update.status, 200);
  assert.equal(update.data.complaint.timeline.at(-1).status, "resolved");
  assert.ok(["simulated", "sent", "disabled"].includes(update.data.emailDelivery));

  const analytics = await request("/city-api/admin/analytics", { cookie: adminCookie });
  assert.equal(analytics.status, 200);
  assert.equal(analytics.data.totalComplaints, 2);
  assert.equal(analytics.data.resolvedCount, 1);
  const allComplaints = await request("/city-api/citizen/track", { cookie: adminCookie });
  assert.equal(allComplaints.status, 200);

  const legacyAdmin = await AdminModel.create({
    username: "legacy-admin",
    password: "LegacyPass123!",
  });
  const legacyLogin = await request("/city-api/citizen/admin", {
    method: "POST",
    body: { username: "legacy-admin", password: "LegacyPass123!" },
  });
  assert.equal(legacyLogin.status, 200);
  const migratedAdmin = await AdminModel.findById(legacyAdmin._id);
  assert.match(migratedAdmin.password, /^\$2/);
});

test("citizen can delete their own complaint and logout invalidates the cookie", async () => {
  const result = await request(`/city-api/citizen/complaint/${complaintOwnerId}/${complaintId}`, {
    method: "DELETE",
    cookie: primary.cookie,
  });
  assert.equal(result.status, 200);
  assert.equal(await ComplaintModel.countDocuments({ _id: complaintId }), 0);

  const logout = await request("/city-api/citizen/logout", { method: "POST", cookie: primary.cookie });
  assert.equal(logout.status, 200);
  const afterLogout = await request("/city-api/citizen/auth/me", { cookie: logout.cookie || "" });
  assert.equal(afterLogout.status, 401);
});
