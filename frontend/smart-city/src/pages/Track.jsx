// Track.jsx
import React, { useEffect, useState } from "react";
import "./Track.css";
import Swal from "sweetalert2";
import { API_BASE } from "../config";
import PriorityBadge from "../components/PriorityBadge";
import Timeline from "../components/Timeline";

const API_BASE_CITIZEN = `${API_BASE}/city-api/citizen`;

export default function Track() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [activeTimelineId, setActiveTimelineId] = useState(null);

  // read user from localStorage once
  const rawUser = localStorage.getItem("user");
  const currentUser = rawUser ? JSON.parse(rawUser).user : null;
  const currentUsername = currentUser?.username || null;
  const currentRole = currentUser?.role || null;
  const isAdmin = currentRole === "admin";

  useEffect(() => {
    async function loadComplaints() {
      setLoading(true);
      setError(null);
      setMessage(null);

      try {
        const obj = JSON.parse(localStorage.getItem("user"));
        if (!obj || !obj.user || !obj.user.username) {
          setError("User session missing. Please login first.");
          setLoading(false);
          return;
        }

        const res = await fetch(`${API_BASE_CITIZEN}/track/${obj.user.username}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
        });

        if (res.status === 401) {
          setError("Unauthorized — no token provided. Please login.");
          setLoading(false);
          return;
        }
        if (res.status === 403) {
          setError(
            "Forbidden — invalid or expired session. Please login again."
          );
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

        const citizens = Array.isArray(data)
          ? data
          : Array.isArray(data.items)
          ? data.items
          : [];

        const flat = citizens.flatMap((citizen) => {
          const createdAtCitizen = citizen.createdAt || null;
          const username = citizen.username || null;
          return (citizen.complaints || []).map((c) => ({
            ...c,
            _parentId: citizen._id || citizen.id || null,
            _parentUsername: username,
            reportedAt: c.createdAt || createdAtCitizen || null,
            status: c.status || "submitted",
          }));
        });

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
  }, []);

  // DELETE complaint
  async function handleDelete(parentId, complaintId) {
    const { value: ok } = await Swal.fire({
      title: "Delete this complaint?",
      text: "This action cannot be undone.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, delete it",
      cancelButtonText: "Cancel",
    });
    if (!ok) return;

    // optimistic UI
    const prev = complaints;
    setComplaints((arr) => arr.filter((c) => c._id !== complaintId));

    try {
      const res = await fetch(
        `${API_BASE_CITIZEN}/complaint/${parentId}/${complaintId}`,
        {
          method: "DELETE",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        }
      );

      if (res.status === 401 || res.status === 403) {
        throw new Error("Not authorized to delete this complaint.");
      }
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Server error ${res.status}: ${text}`);
      }
    } catch (err) {
      console.error("Delete failed:", err);
      setError(err.message || "Failed to delete complaint");
      setComplaints(prev);
    }
  }

  if (loading) {
    return (
      <div className="track-wrap">
        <div className="track-header">My Reported Complaints</div>
        <div className="track-message">Loading complaints…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="track-wrap">
        <div className="track-header">My Reported Complaints</div>
        <div className="track-error">{error}</div>
      </div>
    );
  }

  if (message) {
    return (
      <div className="track-wrap">
        <div className="track-header">My Reported Complaints</div>
        <div className="track-message">{message}</div>
      </div>
    );
  }

  if (!complaints.length) {
    return (
      <div className="track-wrap">
        <div className="track-header">My Reported Complaints</div>
        <div className="track-message">No complaints found for your account.</div>
      </div>
    );
  }

  return (
    <div className="track-wrap">
      <div className="track-header">My Reported Complaints</div>

      <div className="track-grid">
        {complaints.map((c) => {
          const reported = c.reportedAt
            ? new Date(c.reportedAt).toLocaleString()
            : "Unknown";

          const isOwner =
            currentUsername && c._parentUsername === currentUsername;
          const canDelete = isOwner || isAdmin;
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
                  <strong>Reported:</strong> <span>{reported}</span>
                </div>

                <div className="meta-item">
                  <strong>Status:</strong>{" "}
                  <span className={`status-pill status-${c.status || "submitted"}`}>
                    {c.status || "submitted"}
                  </span>
                </div>

                <div className="meta-item">
                  <strong>Department:</strong> <span>{c.department || "General"}</span>
                </div>

                <div className="meta-item">
                  <strong>Support Count:</strong> <span>{c.supportCount || 1}</span>
                </div>

                {c.latitude != null && c.longitude != null && (
                  <div className="meta-item">
                    <strong>Coordinates:</strong> <span>{c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}</span>
                  </div>
                )}
              </div>

              <div className="complaint-actions" style={{ display: "flex", gap: "10px", marginTop: "14px" }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setActiveTimelineId(isTimelineOpen ? null : c._id)}
                  style={{ flex: 1, padding: "8px 12px", borderRadius: "6px" }}
                >
                  {isTimelineOpen ? "Hide Timeline" : "View Timeline"}
                </button>

                {canDelete && (
                  <button
                    className="btn btn-danger"
                    onClick={() => handleDelete(c._parentId, c._id)}
                  >
                    Delete
                  </button>
                )}
              </div>

              {isTimelineOpen && (
                <Timeline events={c.timeline || []} currentStatus={c.status} />
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
