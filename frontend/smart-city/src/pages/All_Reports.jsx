// All_Reports.jsx
import React, { useEffect, useState } from "react";
import "./Track.css";
import { API_BASE } from "../config";
import PriorityBadge from "../components/PriorityBadge";
import Timeline from "../components/Timeline";

const API_BASE_CITIZEN = `${API_BASE}/city-api/citizen`;

export default function All_Reports() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [activeTimelineId, setActiveTimelineId] = useState(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    async function loadComplaints() {
      setLoading(true);
      setError(null);
      setMessage(null);

      try {
        const res = await fetch(`${API_BASE_CITIZEN}/complaints/search?limit=100&page=${page}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
        });

        if (res.status === 401) {
          setError("Unauthorized — please login.");
          setLoading(false);
          return;
        }
        if (res.status === 403) {
          setError("Forbidden — invalid or expired session.");
          setLoading(false);
          return;
        }
        if (res.status === 202) {
          const body = await res.json().catch(() => ({}));
          setMessage(body.message || "No complaints yet.");
          setComplaints([]);
          setLoading(false);
          return;
        }

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(`Server error ${res.status}: ${text}`);
        }

        const data = await res.json();
        setPages(data.pagination?.pages || 1);

        const flat = (data.items || []).map((complaint) => ({
          ...complaint,
          reportedAt: complaint.createdAt || null,
          status: (complaint.status || "submitted").toLowerCase(),
        }));

        // Sort newest first
        flat.sort((a, b) => {
          const ta = a.reportedAt ? new Date(a.reportedAt).getTime() : 0;
          const tb = b.reportedAt ? new Date(b.reportedAt).getTime() : 0;
          return tb - ta;
        });

        setComplaints(flat);
      } catch (err) {
        console.error("Failed to load complaints:", err);
        setError(err.message || "Failed to fetch complaints");
      } finally {
        setLoading(false);
      }
    }

    loadComplaints();
  }, [page]);

  const renderStatusPill = (status) => {
    let label = "Submitted";
    let className = "status-pill status-pending";

    if (status === "resolved" || status === "completed") {
      label = "Solved ✅";
      className = "status-pill status-resolved";
    } else if (status === "rejected") {
      label = "Rejected ❌";
      className = "status-pill status-rejected";
    } else if (status === "in-progress") {
      label = "In Progress ⚙️";
      className = "status-pill status-in-progress";
    }

    return <span className={className}>{label}</span>;
  };

  if (loading) {
    return (
      <div className="track-wrap">
        <div className="track-header">Community Complaints</div>
        <div className="track-message">Loading complaints…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="track-wrap">
        <div className="track-header">Community Complaints</div>
        <div className="track-error">{error}</div>
      </div>
    );
  }

  if (message) {
    return (
      <div className="track-wrap">
        <div className="track-header">Community Complaints</div>
        <div className="track-message">{message}</div>
      </div>
    );
  }

  if (!complaints.length) {
    return (
      <div className="track-wrap">
        <div className="track-header">Community Complaints</div>
        <div className="track-message">No complaints found.</div>
      </div>
    );
  }

  return (
    <div className="track-wrap">
      <div className="track-header">Community Complaints</div>

      <div className="track-grid">
        {complaints.map((c) => {
          const reported = c.reportedAt
            ? new Date(c.reportedAt).toLocaleString()
            : "Unknown";
          const isTimelineOpen = activeTimelineId === c._id;

          return (
            <article
              className="complaint-card"
              key={c._id || `${c._parentId}-${c.location}-${reported}`}
            >
              <div className="complaint-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <h3 className="complaint-location">{c.location || "—"}</h3>
                  <span className="complaint-category">{c.category || "—"}</span>
                </div>
                <PriorityBadge score={c.priorityScore || 20} severity={c.severity} />
              </div>

              <p className="complaint-description">
                {c.description || "No description provided."}
              </p>

              <div className="complaint-meta" style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                <div className="meta-item">
                  <strong>Status:</strong> {renderStatusPill(c.status)}
                </div>

                <div className="meta-item">
                  <strong>Department:</strong> <span>{c.department || "General"}</span>
                </div>

                <div className="meta-item">
                  <strong>Support Count:</strong> <span>{c.supportCount || 1}</span>
                </div>

                <div className="meta-item">
                  <strong>Reported:</strong> <span>{reported}</span>
                </div>

                {c._parentUsername && (
                  <div className="meta-item">
                    <strong>User:</strong> <span>{c._parentUsername}</span>
                  </div>
                )}
              </div>

              <div className="complaint-actions" style={{ marginTop: "14px" }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setActiveTimelineId(isTimelineOpen ? null : c._id)}
                  style={{ width: "100%", padding: "8px", borderRadius: "6px" }}
                >
                  {isTimelineOpen ? "Hide Timeline" : "View Lifecycle Timeline"}
                </button>
              </div>

              {isTimelineOpen && (
                <Timeline events={c.timeline || []} currentStatus={c.status} />
              )}
            </article>
          );
        })}
      </div>
      {pages > 1 && (
        <div className="pagination-bar">
          <button className="btn-page" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>
            Previous
          </button>
          <span>Page {page} of {pages}</span>
          <button className="btn-page" disabled={page === pages} onClick={() => setPage((value) => value + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
