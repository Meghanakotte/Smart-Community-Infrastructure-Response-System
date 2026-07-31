// Automated integration tests for core features
const base = 'http://localhost:5004/city-api';

async function req(path, opts = {}) {
  const res = await fetch(base + path, opts);
  const txt = await res.text();
  let json = null;
  try { json = JSON.parse(txt); } catch (e) { json = txt; }
  return { status: res.status, body: json };
}

async function main() {
  console.log('Starting automated feature tests...');

  // 1. Register testuser
  let r = await req('/citizen/register', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ username: 'testuser', password: 'pass123', email: 'testuser@example.com', phoneNumber: 1234567890 }) });
  console.log('register testuser ->', r.status, r.body?.message || r.body);

  // 2. Login testuser
  r = await req('/citizen/login', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ username: 'testuser', password: 'pass123' }) });
  console.log('login testuser ->', r.status);
  const user = r.body?.UserData || r.body;
  if (!user || !user._id) {
    console.error('Login failed; aborting tests. Response:', r.body);
    process.exit(1);
  }
  const userId = user._id;
  console.log('userId:', userId);

  // 3. Submit first complaint
  const complaintA = {
    location: 'MG Road near bus stop',
    locationName: 'MG Road',
    latitude: 12.971600,
    longitude: 77.594600,
    category: 'Road',
    description: 'Large pothole causing traffic',
    severity: 'High'
  };
  r = await req(`/citizen/${userId}/complaints`, { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(complaintA) });
  console.log('submit complaint A ->', r.status, r.body?.message || 'ok');
  const saved = r.body?.complaint || r.body?.complaint || r.body;
  const complaintId = saved && saved._id ? saved._id : (saved && saved.complaint?._id) || null;
  console.log('complaintId:', complaintId);

  // 4. Duplicate check with nearby point
  const candidate = { ...complaintA, latitude: 12.971650, longitude: 77.594650 };
  r = await req('/citizen/complaints/check-duplicate', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(candidate) });
  console.log('duplicate-check ->', r.status, r.body);

  // 5. Submit second (nearby) complaint to trigger merge
  r = await req(`/citizen/${userId}/complaints`, { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(candidate) });
  console.log('submit complaint B (should merge) ->', r.status, r.body?.message);

  // 6. Register supporter and support the complaint
  await req('/citizen/register', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ username: 'supporter', password: 'pass123', email: 'supporter@example.com', phoneNumber: 1111111111 }) });
  r = await req('/citizen/login', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ username: 'supporter', password: 'pass123' }) });
  const supp = r.body?.UserData || r.body;
  const suppId = supp._id;
  r = await req(`/citizen/complaint/${complaintId}/support`, { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ userId: suppId, username: supp.username }) });
  console.log('support complaint ->', r.status, r.body?.message || r.body);

  // 7. Search complaints
  r = await req('/citizen/complaints/search?search=pothole&limit=5');
  console.log('search ->', r.status, Array.isArray(r.body?.items) ? `${r.body.items.length} items` : r.body);

  // 8. Admin analytics
  r = await req('/admin/analytics');
  console.log('admin analytics ->', r.status, r.body && r.body.totalComplaints !== undefined ? `totalComplaints=${r.body.totalComplaints}` : r.body);

  // 9. Admin update status to resolved (will trigger simulated email)
  r = await req(`/admin/complaint/${userId}/${complaintId}/status`, { method: 'PATCH', headers: {'content-type':'application/json'}, body: JSON.stringify({ status: 'resolved', feedback: 'Fixed by crew' }) });
  console.log('status patch ->', r.status, r.body?.message || r.body);

  console.log('All tests complete. Note: backend uses in-memory Mongo so data will reset on restart.');
}

main().catch((e)=>{ console.error('Test run error:', e); process.exit(1); });
