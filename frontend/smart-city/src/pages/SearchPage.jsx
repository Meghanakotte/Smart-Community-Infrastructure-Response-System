import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE } from "../config";
import PriorityBadge from "../components/PriorityBadge";
import Timeline from "../components/Timeline";
import "./SearchPage.css";
import Swal from "sweetalert2";

const api = axios.create({ baseURL: `${API_BASE}/city-api`, withCredentials: true });

export default function SearchPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [department, setDepartment] = useState("All");
  const [status, setStatus] = useState("All");
  const [locality, setLocality] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [submittedLocality, setSubmittedLocality] = useState("");
  const [priority, setPriority] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(1);
  const limit = 6;

  const [results, setResults] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTimelineId, setActiveTimelineId] = useState(null);

  // Read current user
  const rawUser = localStorage.getItem("user");
  let currentUser = null;
  if (rawUser) {
    try {
      const parsed = JSON.parse(rawUser);
      currentUser = parsed.user || parsed;
    } catch (error) {
      console.warn("Unable to read saved user:", error.message);
    }
  }

  const categories = [
    "All",
    "Road / Pothole",
    "Street Light",
    "Garbage",
    "Water Leakage",
    "Drainage",
    "Public Park",
    "Traffic Signal",
  ];

  const departments = [
    "All",
    "Roads Department",
    "Electricity Department",
    "Sanitation",
    "Water Supply",
    "Drainage Department",
    "Parks Department",
    "Traffic Department",
  ];

  const statuses = ["All", "submitted", "pending", "verified", "assigned", "in-progress", "resolved", "rejected"];

  const fetchComplaints = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        search: submittedSearch,
        category,
        department,
        status,
        locality: submittedLocality,
        priority,
        sortBy,
        page,
        limit,
      };

      const res = await api.get("/citizen/complaints/search", { params });
      setResults(res.data.items || []);
      setPagination(res.data.pagination || { total: 0, pages: 1 });
    } catch (err) {
      console.error("Search fetch error:", err);
      setError("Failed to fetch search results. Check network or server connection.");
    } finally {
      setLoading(false);
    }
  }, [category, department, status, priority, sortBy, page, submittedSearch, submittedLocality]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    const nextSearch = search.trim();
    const nextLocality = locality.trim();
    setSubmittedSearch(nextSearch);
    setSubmittedLocality(nextLocality);
    if (page === 1 && nextSearch === submittedSearch && nextLocality === submittedLocality) {
      fetchComplaints();
    }
  };

  const handleSupportIssue = async (complaintId) => {
    if (!currentUser || (!currentUser._id && !currentUser.id)) {
      return Swal.fire({
        icon: "warning",
        title: "Login Required",
        text: "Please login as a citizen to support this issue.",
      });
    }

    const userId = currentUser._id || currentUser.id;
    const username = currentUser.username;

    try {
      const res = await api.post(`/citizen/complaint/${complaintId}/support`, {
        userId,
        username,
      });

      Swal.fire({
        icon: "success",
        title: "Support Added! ✅",
        text: res.data.message || "Thank you for supporting this issue.",
      });

      fetchComplaints(); // Refresh list
    } catch (err) {
      Swal.fire({
        icon: "info",
        title: "Notice",
        text: err.response?.data?.message || "Could not record support.",
      });
    }
  };

  return (
    <div className="search-page-container">
      <div className="search-header">
        <h2>🔍 Smart City Issue Finder</h2>
        <p>Filter, search, and discover civic issues across departments and localities</p>
      </div>

      {/* Filter Form Bar */}
      <div className="filter-card">
        <form onSubmit={handleSearchSubmit} className="filter-form">
          <div className="search-input-group">
            <input
              type="text"
              placeholder="Search keyword in title, description, area..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="search-input"
            />
            <button type="submit" className="btn-search">
              Search
            </button>
          </div>

          <div className="filters-grid">
            <div className="filter-item">
              <label>Category</label>
              <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="filter-item">
              <label>Department</label>
              <select value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1); }}>
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="filter-item">
              <label>Status</label>
              <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                {statuses.map((s) => (
                  <option key={s} value={s}>{s.toUpperCase()}</option>
                ))}
              </select>
            </div>

            <div className="filter-item">
              <label>Priority</label>
              <select value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }}>
                <option value="All">All Priorities</option>
                <option value="HIGH">High Priority (40+ pts)</option>
                <option value="MEDIUM">Medium Priority (25-39 pts)</option>
                <option value="LOW">Low Priority (&lt;25 pts)</option>
              </select>
            </div>

            <div className="filter-item">
              <label>Sort By</label>
              <select value={sortBy} onChange={(e) => { setSortBy(e.target.value); setPage(1); }}>
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="priority">Highest Priority</option>
                <option value="supported">Most Supported</option>
              </select>
            </div>

            <div className="filter-item">
              <label>Locality / Area</label>
              <input
                type="text"
                placeholder="Filter locality..."
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                onBlur={() => {
                  const nextLocality = locality.trim();
                  setPage(1);
                  setSubmittedLocality(nextLocality);
                  if (page === 1 && nextLocality === submittedLocality) fetchComplaints();
                }}
              />
            </div>
          </div>
        </form>
      </div>

      {/* Results Header */}
      <div className="results-meta">
        <span>Found <strong>{pagination.total}</strong> matching complaints</span>
        <span>Page {page} of {pagination.pages || 1}</span>
      </div>

      {loading && <div className="loading-spinner">Fetching issues...</div>}
      {error && <div className="error-message">{error}</div>}

      {!loading && results.length === 0 && (
        <div className="no-results">
          <h3>No complaints found</h3>
          <p>Try clearing filters or searching for another keyword.</p>
        </div>
      )}

      {/* Results Grid */}
      <div className="search-grid">
        {results.map((c) => {
          const isTimelineOpen = activeTimelineId === c._id;
          const reportedDate = c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "Recently";
          const supportersCount = c.supportCount || 1;
          const citizensCount = c.citizensReportingCount || supportersCount;

          return (
            <article className="search-card" key={c._id}>
              <div className="search-card-header">
                <div className="search-card-title-group">
                  <h3>{c.title || c.location}</h3>
                  <span className="category-pill">{c.category}</span>
                </div>
                <PriorityBadge score={c.priorityScore || 20} severity={c.severity} />
              </div>

              <p className="search-card-desc">{c.description}</p>

              <div className="search-card-details">
                <div className="detail-chip">
                  <strong>📍 Location:</strong> {c.location || c.locationName || "—"}
                </div>
                {c.latitude != null && c.longitude != null && (
                  <div className="detail-chip coordinates">
                    <strong>🌐 Coordinates:</strong> {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}
                  </div>
                )}
                <div className="detail-chip dept">
                  <strong>🏢 Department:</strong> {c.department || "General"}
                </div>
                <div className="detail-chip">
                  <strong>📅 Reported:</strong> {reportedDate}
                </div>
                <div className="detail-chip support">
                  <strong>👍 Support Count:</strong> {supportersCount} ({citizensCount} citizens)
                </div>
              </div>

              <div className="search-card-actions">
                <button
                  className="btn-support"
                  onClick={() => handleSupportIssue(c._id)}
                >
                  👍 Support Issue (+1)
                </button>

                <button
                  className="btn-timeline-toggle"
                  onClick={() => setActiveTimelineId(isTimelineOpen ? null : c._id)}
                >
                  {isTimelineOpen ? "Hide Timeline" : "View Timeline"}
                </button>
              </div>

              {isTimelineOpen && (
                <Timeline events={c.timeline || []} currentStatus={c.status} />
              )}
            </article>
          );
        })}
      </div>

      {/* Pagination Controls */}
      {pagination.pages > 1 && (
        <div className="pagination-bar">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="btn-page"
          >
            ← Previous
          </button>

          {Array.from({ length: pagination.pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              className={`btn-page-num ${page === p ? "active" : ""}`}
              onClick={() => setPage(p)}
            >
              {p}
            </button>
          ))}

          <button
            disabled={page >= pagination.pages}
            onClick={() => setPage((p) => p + 1)}
            className="btn-page"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
