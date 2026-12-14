// Admin.jsx
import React, { useEffect, useState } from "react";
import "./Track.css";
import Swal from "sweetalert2";
import { API_BASE } from "../config";
import PriorityBadge from "../components/PriorityBadge";
import Timeline from "../components/Timeline";
import AnalyticsCharts from "../components/AnalyticsCharts";

const API_BASE1 = `${API_BASE}/city-api/citizen`;
const API_BASE2 = `${API_BASE}/city-api/admin`;

export default function Admin() {
  const [complaints, setComplaints] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  const [activeTab, setActiveTab] = useState("analytics"); // "analytics", "priority", "departments", "all"
  const [selectedDeptFilter, setSelectedDeptFilter] = useState("All");
  const [activeTimelineId, setActiveTimelineId] = useState(null);

  // Read user from localStorage
  const rawUser = localStorage.getItem("user");
  let currentUser = null;
  if (rawUser) {
    try {
      const parsed = JSON.parse(rawUser);
      currentUser = parsed.user || parsed;
    } catch {
      currentUser = null;
    }
  }
  const currentRole = (currentUser?.role || "").toLowerCase();
  const isAdmin = currentRole === "admin";

  const loadData = async () => {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      // 1. Fetch analytics stats
      const analyticsRes = await fetch(`${API_BASE2}/analytics`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (analyticsRes.ok) {
        const analyticsData = await analyticsRes.json();
        setAnalytics(analyticsData);
      }

      // 2. Fetch complaint items list
      const res = await fetch(`${API_BASE1}/track`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (res.status === 401) {
        setError("Unauthorized — please login.");
        setLoading(false);
        return;
      }
      if (res.status === 403) {
        setError("Forbidden — invalid session.");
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
          status: (c.status || "submitted").toLowerCase(),
          feedback: c.feedback || "",
        }));
      });

      // Default sort by Priority Score descending
      flat.sort((a, b) => (b.priorityScore || 20) - (a.priorityScore || 20));

      setComplaints(flat);
    } catch (err) {
      console.error("Failed to load complaints:", err);
      setError(err.message || "Failed to fetch admin data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadData();
    }
  }, [isAdmin]);

  // Update status with optional remarks & trigger email alert
  async function updateComplaintStatus(parentId, complaintId, newStatus, feedback = "") {
    const prev = complaints;

    setComplaints((arr) =>
      arr.map((c) =>
        c._id === complaintId
          ? { ...c, status: newStatus, feedback: newStatus === "rejected" ? feedback : c.feedback }
          : c
      )
    );

    try {
      const res = await fetch(
        `${API_BASE2}/complaint/${parentId}/${complaintId}/status`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus, feedback, remarks: feedback }),
        }
      );

      if (res.status === 401 || res.status === 403) {
        throw new Error("Not authorized to change status.");
      }
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Server error ${res.status}: ${text}`);
      }
      const result = await res.json();
      const emailMessage = {
        sent: "Citizen was notified by email.",
        simulated: "Status saved; email delivery was simulated in this environment.",
        disabled: "Status saved; email delivery is not configured.",
        failed: "Status saved, but email delivery failed. Check the server logs.",
      }[result.emailDelivery] || "Status saved.";

      Swal.fire({
        icon: "success",
        title: `Status Updated to '${newStatus.toUpperCase()}' ✅`,
        text: emailMessage,
        timer: 2000,
        showConfirmButton: false,
      });

      loadData(); // refresh metrics
    } catch (err) {
      console.error("Status change failed:", err);
      setError(err.message || "Failed to update status");
      setComplaints(prev);
    }
  }

  function handleMarkStatus(parentId, complaintId, targetStatus) {
    Swal.fire({
      title: `Update Status to '${targetStatus.toUpperCase()}'?`,
      input: "textarea",
      inputPlaceholder: `Enter remarks or notes for citizen (optional)...`,
      showCancelButton: true,
      confirmButtonText: "Confirm & Send Email Alert",
      cancelButtonText: "Cancel",
    }).then(({ value: remarks, isConfirmed }) => {
      if (isConfirmed) {
        updateComplaintStatus(parentId, complaintId, targetStatus, remarks || "");
      }
    });
  }

  async function handleReject(parentId, complaintId) {
    const { value: reason, isConfirmed } = await Swal.fire({
      title: "Reason for Rejection",
      input: "textarea",
      inputPlaceholder: "Please enter the reason for rejecting this complaint...",
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return "You must provide a rejection reason!";
        }
      },
      showCancelButton: true,
      confirmButtonText: "Submit Rejection & Notify Citizen",
      confirmButtonColor: "#ef4444",
      cancelButtonText: "Cancel",
    });

    if (isConfirmed && reason) {
      updateComplaintStatus(parentId, complaintId, "rejected", reason.trim());
    }
  }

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
    } else if (status === "verified") {
      label = "Verified 🔍";
      className = "status-pill status-in-progress";
    } else if (status === "assigned") {
      label = "Assigned 👤";
      className = "status-pill status-in-progress";
    }

    return <span className={className}>{label}</span>;
  };

  if (!isAdmin) {
    return (
      <div className="track-wrap">
        <div className="track-header">Admin Control Center</div>
        <div className="track-error">
          You are not authorized to access the admin panel. Please log in as an administrator.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="track-wrap">
        <div className="track-header">Admin Control Center</div>
        <div className="track-message">Loading dashboard metrics & complaints…</div>
      </div>
    );
  }

  // Filter complaints based on active tab & department selection
  let displayedComplaints = [...complaints];
  if (activeTab === "priority") {
    displayedComplaints.sort((a, b) => (b.priorityScore || 20) - (a.priorityScore || 20));
  } else if (activeTab === "departments" && selectedDeptFilter !== "All") {
    displayedComplaints = displayedComplaints.filter((c) => (c.department || "").toLowerCase() === selectedDeptFilter.toLowerCase());
  }

  return (
    <div className="track-wrap" style={{ maxWidth: "1200px" }}>
      <div className="track-header">🏛️ Admin Civic Management Center</div>
      {error && <div className="track-error" role="alert">{error}</div>}
      {message && <div className="track-message" role="status">{message}</div>}

      {/* Tabs */}
      <div style={{ display: "flex", gap: "10px", marginBottom: "20px", flexWrap: "wrap" }}>
        <button
          onClick={() => setActiveTab("analytics")}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: activeTab === "analytics" ? "#2563eb" : "#ffffff",
            color: activeTab === "analytics" ? "#ffffff" : "#334155",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          📊 Analytics Dashboard
        </button>

        <button
          onClick={() => setActiveTab("priority")}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: activeTab === "priority" ? "#2563eb" : "#ffffff",
            color: activeTab === "priority" ? "#ffffff" : "#334155",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          ⚡ Priority Queue
        </button>

        <button
          onClick={() => setActiveTab("departments")}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: activeTab === "departments" ? "#2563eb" : "#ffffff",
            color: activeTab === "departments" ? "#ffffff" : "#334155",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          🏢 Department Routing
        </button>

        <button
          onClick={() => setActiveTab("all")}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: activeTab === "all" ? "#2563eb" : "#ffffff",
            color: activeTab === "all" ? "#ffffff" : "#334155",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          📁 All Issues ({complaints.length})
        </button>
      </div>

      {/* Analytics Dashboard View */}
      {activeTab === "analytics" && analytics && (
        <div>
          {/* Summary KPIs */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px", marginBottom: "24px" }}>
            <div style={{ background: "#ffffff", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "#1e293b" }}>{analytics.totalComplaints}</div>
              <div style={{ fontSize: "0.85rem", color: "#64748b" }}>Total Complaints</div>
            </div>

            <div style={{ background: "#ffffff", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "#10b981" }}>{analytics.resolvedCount}</div>
              <div style={{ fontSize: "0.85rem", color: "#64748b" }}>Resolved Issues</div>
            </div>

            <div style={{ background: "#ffffff", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "#f59e0b" }}>{analytics.inProgressCount}</div>
              <div style={{ fontSize: "0.85rem", color: "#64748b" }}>In Progress</div>
            </div>

            <div style={{ background: "#ffffff", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "#3b82f6" }}>{analytics.pendingCount}</div>
              <div style={{ fontSize: "0.85rem", color: "#64748b" }}>Pending</div>
            </div>

            <div style={{ background: "#ffffff", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "#ef4444" }}>{analytics.rejectedCount}</div>
              <div style={{ fontSize: "0.85rem", color: "#64748b" }}>Rejected</div>
            </div>

            <div style={{ background: "#ffffff", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", textAlign: "center" }}>
              <div style={{ fontSize: "1.8rem", fontWeight: 700, color: "#8b5cf6" }}>{analytics.avgResolutionHours}h</div>
              <div style={{ fontSize: "0.85rem", color: "#64748b" }}>Avg Resolution Time</div>
            </div>
          </div>

          <AnalyticsCharts data={analytics} />
        </div>
      )}

      {/* Department Routing Filter options */}
      {activeTab === "departments" && (
        <div style={{ background: "#ffffff", padding: "14px", borderRadius: "8px", border: "1px solid #e2e8f0", marginBottom: "20px" }}>
          <label style={{ fontWeight: 600, marginRight: "12px" }}>Filter by Responsible Department:</label>
          <select
            value={selectedDeptFilter}
            onChange={(e) => setSelectedDeptFilter(e.target.value)}
            style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
          >
            <option value="All">All Departments</option>
            <option value="Roads Department">Roads Department</option>
            <option value="Electricity Department">Electricity Department</option>
            <option value="Sanitation">Sanitation</option>
            <option value="Water Supply">Water Supply</option>
            <option value="Drainage Department">Drainage Department</option>
            <option value="Parks Department">Parks Department</option>
            <option value="Traffic Department">Traffic Department</option>
          </select>
        </div>
      )}

      {/* Complaint List Grid */}
      <div className="track-grid">
        {displayedComplaints.map((c) => {
          const reported = c.reportedAt
            ? new Date(c.reportedAt).toLocaleString()
            : "Unknown";

          const status = (c.status || "submitted").toLowerCase();
          const isCompleted = status === "resolved" || status === "completed";
          const isRejected = status === "rejected";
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
                  <strong>Status:</strong> {renderStatusPill(status)}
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
                    <strong>Citizen:</strong> <span>{c._parentUsername}</span>
                  </div>
                )}
              </div>

              {/* Show Rejection Reason if available */}
              {isRejected && c.feedback && (
                <div className="feedback-box">
                  <strong>Rejection Reason:</strong> {c.feedback}
                </div>
              )}

              {/* Admin Workflow Action Buttons */}
              <div className="complaint-actions" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "14px" }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setActiveTimelineId(isTimelineOpen ? null : c._id)}
                  style={{ flex: "1 1 100%", padding: "6px", fontSize: "0.8rem" }}
                >
                  {isTimelineOpen ? "Hide Timeline" : "View Lifecycle Timeline"}
                </button>

                <button
                  className="btn btn-warning"
                  onClick={() => handleMarkStatus(c._parentId, c._id, "in-progress")}
                  disabled={isCompleted || isRejected || status === "in-progress"}
                  style={{ flex: 1, padding: "6px", fontSize: "0.8rem" }}
                >
                  In Progress ⚙️
                </button>

                <button
                  className="btn btn-success"
                  onClick={() => handleMarkStatus(c._parentId, c._id, "resolved")}
                  disabled={isCompleted}
                  style={{ flex: 1, padding: "6px", fontSize: "0.8rem" }}
                >
                  {isCompleted ? "Resolved ✅" : "Mark Resolved"}
                </button>

                <button
                  className="btn btn-danger"
                  onClick={() => handleReject(c._parentId, c._id)}
                  disabled={isRejected}
                  style={{ flex: 1, padding: "6px", fontSize: "0.8rem" }}
                >
                  {isRejected ? "Rejected ❌" : "Reject"}
                </button>
              </div>

              {isTimelineOpen && (
                <Timeline events={c.timeline || []} currentStatus={status} />
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
