import React from "react";

export default function PriorityBadge({ score = 20, severity = "Medium" }) {
  let label = "Low Priority";
  let badgeStyle = {
    backgroundColor: "#e0f2fe",
    color: "#0369a1",
    border: "1px solid #bae6fd",
  };

  if (score >= 40 || severity === "Critical") {
    label = "High Priority";
    badgeStyle = {
      backgroundColor: "#fee2e2",
      color: "#b91c1c",
      border: "1px solid #fca5a5",
    };
  } else if (score >= 25 || severity === "High") {
    label = "Medium Priority";
    badgeStyle = {
      backgroundColor: "#fef3c7",
      color: "#b45309",
      border: "1px solid #fde68a",
    };
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "4px 10px",
        borderRadius: "9999px",
        fontSize: "0.75rem",
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
        ...badgeStyle,
      }}
    >
      <span>⚡</span> {label} ({score} pts)
    </span>
  );
}
