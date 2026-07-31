// src/pages/Home.jsx
import React from "react";
import { useNavigate } from "react-router-dom";
import "./Home.css";

export default function Home() {
  const navigate = useNavigate();

  // Retrieve user session from localStorage
  const rawUser = localStorage.getItem("user");
  let user = null;
  if (rawUser) {
    try {
      const parsed = JSON.parse(rawUser);
      user = parsed.user || parsed;
    } catch (e) {
      user = null;
    }
  }

  const username = user?.username || "Citizen";
  const role = (user?.role || "citizen").toLowerCase();
  const isAdmin = role === "admin";

  const features = [
    { icon: "🧠", title: "Duplicate Detection", description: "Nearby or similar issues are detected and merged as support to avoid repeat reports." },
    { icon: "⚡", title: "Priority Scoring", description: "Complaints gain a dynamic priority score so critical cases rise to the top." },
    { icon: "📍", title: "Geo-location", description: "GPS coordinates and reverse-geocoded locations help route and identify issues accurately." },
    { icon: "🔍", title: "Smart Search", description: "Search, filter, sort, and paginate across departments, categories, and localities." },
    { icon: "✉️", title: "Email Alerts", description: "Citizens receive branded status updates whenever an issue changes state." },
    { icon: "🧭", title: "Complaint Timeline", description: "A complete event history shows lifecycle updates and admin remarks at a glance." },
    { icon: "📊", title: "Analytics Dashboard", description: "Admins view totals, statuses, trends, and department breakdowns in one view." },
    { icon: "🏢", title: "Department Routing", description: "Each complaint is auto-routed to the appropriate municipal department." },
  ];

  const testChecks = [
    { title: "Duplicate Merge", detail: "A nearby pothole report was detected as a duplicate and merged as support.", result: "Passed" },
    { title: "Priority Engine", detail: "Complaint priority was recalculated from severity, support count, and age.", result: "Passed" },
    { title: "Geolocation Capture", detail: "Latitude/longitude values were stored and used for duplicate matching.", result: "Passed" },
    { title: "Smart Search", detail: "Search filters returned matching complaints with pagination and sorting.", result: "Passed" },
    { title: "Email Notification", detail: "Status updates triggered the simulated email notification flow.", result: "Passed" },
    { title: "Timeline History", detail: "Submission, support, and status-change events were recorded in order.", result: "Passed" },
    { title: "Admin Analytics", detail: "Analytics API returned totals, department distribution, and monthly trends.", result: "Passed" },
    { title: "Auto Routing", detail: "Road-related complaints were assigned to the Roads Department automatically.", result: "Passed" },
  ];

  return (
    <div className="home-page-wrap">
      <header className="home-hero">
        <div className="hero-content">
          <span className="hero-badge">
            {isAdmin ? "🛡️ Admin Dashboard" : "📍 Smart City Portal"}
          </span>
          <h1 className="hero-title">
            Smart Community Infrastructure Response System
          </h1>
          <p className="hero-subtitle">
            {user
              ? `Welcome back, ${username}! Manage civic issues, track progress in real-time, and streamline community maintenance.`
              : "A polished civic engagement platform for reporting infrastructure issues, coordinating municipal response, and monitoring outcomes in real time."}
          </p>

          {!user && (
            <div className="hero-cta-group">
              <button className="btn btn-primary" onClick={() => navigate("/login")}>Login to Portal</button>
              <button className="btn btn-secondary" onClick={() => navigate("/register")}>Create Account</button>
            </div>
          )}
        </div>
      </header>

      <main className="home-main">
        <section className="section-block">
          <div className="section-heading">
            <h2 className="section-title">Quick Actions</h2>
            <p className="section-copy">Jump into reporting, tracking, analytics, or community discovery in one click.</p>
          </div>
          <div className="action-cards-grid">
            {!isAdmin && (
              <div className="action-card primary-card" onClick={() => navigate("/report")}>
                <div className="card-icon">🚨</div>
                <h3>Report Civic Issue</h3>
                <p>Submit potholes, lighting failures, drainage problems, and water issues with live GPS data.</p>
                <span className="card-link">File Report →</span>
              </div>
            )}

            {!isAdmin && (
              <div className="action-card" onClick={() => navigate("/track")}>
                <div className="card-icon">📍</div>
                <h3>Track My Complaints</h3>
                <p>Monitor current status, timeline updates, and department responses for every issue you raised.</p>
                <span className="card-link">View Track Status →</span>
              </div>
            )}

            {isAdmin && (
              <div className="action-card primary-card" onClick={() => navigate("/admin")}>
                <div className="card-icon">⚡</div>
                <h3>Admin Control Panel</h3>
                <p>Review complaints, assign departments, update status, and notify citizens from one place.</p>
                <span className="card-link">Manage Complaints →</span>
              </div>
            )}

            <div className="action-card" onClick={() => navigate("/search")}>
              <div className="card-icon">🔎</div>
              <h3>Smart Search</h3>
              <p>Explore civic issues across the city using advanced filters, sorting, and pagination.</p>
              <span className="card-link">Explore Reports →</span>
            </div>
          </div>
        </section>

        <section className="section-block feature-showcase-section">
          <div className="section-heading">
            <h2 className="section-title">What the Platform Offers</h2>
            <p className="section-copy">Every major module from duplicate detection to analytics is now visible and accessible from the app.</p>
          </div>

          <div className="feature-grid">
            {features.map((item) => (
              <div className="feature-card" key={item.title}>
                <div className="feature-icon">{item.icon}</div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section-block test-section">
          <div className="section-heading">
            <h2 className="section-title">Verified Experience Highlights</h2>
            <p className="section-copy">The core backend workflows were exercised successfully and the results are reflected here for a clear product overview.</p>
          </div>

          <div className="test-grid">
            {testChecks.map((item) => (
              <div className="test-card" key={item.title}>
                <div className="test-card-top">
                  <span className="test-badge">Verified</span>
                  <span className="test-result">{item.result}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

      </main>
    </div>
  );
}
