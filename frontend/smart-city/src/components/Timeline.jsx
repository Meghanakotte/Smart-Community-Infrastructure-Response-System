import React from "react";
import "./Timeline.css";

export default function Timeline({ events = [], currentStatus = "submitted" }) {
  // Standard stages in order
  const standardStages = [
    { key: "submitted", label: "Complaint Submitted" },
    { key: "verified", label: "Verified" },
    { key: "assigned", label: "Assigned" },
    { key: "in-progress", label: "In Progress" },
    { key: "resolved", label: "Resolved" },
  ];

  const normCurrentStatus = (currentStatus || "submitted").toLowerCase();

  return (
    <div className="timeline-container">
      <h4 className="timeline-title">📍 Issue Lifecycle Timeline</h4>
      <div className="timeline-list">
        {events && events.length > 0 ? (
          events.map((event, index) => {
            const statusKey = (event.status || "").toLowerCase();
            const isRejected = statusKey === "rejected";
            const isResolved = statusKey === "resolved" || statusKey === "completed";

            let icon = "⚙️";
            let dotClass = "timeline-dot-active";
            if (isRejected) {
              icon = "❌";
              dotClass = "timeline-dot-rejected";
            } else if (isResolved) {
              icon = "✅";
              dotClass = "timeline-dot-resolved";
            } else if (statusKey === "submitted") {
              icon = "📝";
            } else if (statusKey === "verified") {
              icon = "🔍";
            } else if (statusKey === "assigned") {
              icon = "👤";
            }

            return (
              <div key={index} className="timeline-item">
                <div className={`timeline-dot ${dotClass}`}>{icon}</div>
                <div className="timeline-content">
                  <div className="timeline-header">
                    <span className="timeline-status">{event.status || "Updated"}</span>
                    <span className="timeline-time">
                      {event.timestamp ? new Date(event.timestamp).toLocaleString() : "Recently"}
                    </span>
                  </div>
                  {event.updatedBy && (
                    <div className="timeline-author">By: {event.updatedBy}</div>
                  )}
                  {event.remarks && (
                    <div className="timeline-remarks">"{event.remarks}"</div>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="timeline-item">
            <div className="timeline-dot timeline-dot-active">📝</div>
            <div className="timeline-content">
              <div className="timeline-header">
                <span className="timeline-status">Submitted</span>
                <span className="timeline-time">Pending Update</span>
              </div>
              <div className="timeline-remarks">Complaint registered into system.</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
