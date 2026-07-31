import React from "react";
import "./AnalyticsCharts.css";

export default function AnalyticsCharts({ data }) {
  if (!data) return null;

  const { byCategory = [], byDepartment = [], monthlyTrend = [], totalComplaints = 1 } = data;

  const maxCatCount = Math.max(...byCategory.map((c) => c.count), 1);
  const maxDeptCount = Math.max(...byDepartment.map((d) => d.count), 1);
  const maxMonthCount = Math.max(...monthlyTrend.map((m) => m.count), 1);

  return (
    <div className="analytics-grid">
      {/* Category Distribution Chart */}
      <div className="analytics-card">
        <h3 className="analytics-card-title">📊 Complaints by Category</h3>
        <div className="chart-bars">
          {byCategory.length === 0 ? (
            <p className="no-data">No category data yet.</p>
          ) : (
            byCategory.map((item, idx) => {
              const pct = Math.round((item.count / maxCatCount) * 100);
              return (
                <div key={idx} className="bar-row">
                  <div className="bar-label-group">
                    <span className="bar-label">{item.category}</span>
                    <span className="bar-value">{item.count}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill bar-fill-blue"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Department Routing Breakdown Chart */}
      <div className="analytics-card">
        <h3 className="analytics-card-title">🏢 Complaints by Department</h3>
        <div className="chart-bars">
          {byDepartment.length === 0 ? (
            <p className="no-data">No department data yet.</p>
          ) : (
            byDepartment.map((item, idx) => {
              const pct = Math.round((item.count / maxDeptCount) * 100);
              return (
                <div key={idx} className="bar-row">
                  <div className="bar-label-group">
                    <span className="bar-label">{item.department}</span>
                    <span className="bar-value">{item.count}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill bar-fill-green"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Monthly Trend Chart */}
      <div className="analytics-card full-width">
        <h3 className="analytics-card-title">📈 Monthly Complaint Trend</h3>
        <div className="monthly-chart-container">
          {monthlyTrend.length === 0 ? (
            <p className="no-data">No monthly trend data available.</p>
          ) : (
            <div className="monthly-bars">
              {monthlyTrend.map((m, idx) => {
                const heightPct = Math.max(15, Math.round((m.count / maxMonthCount) * 100));
                return (
                  <div key={idx} className="monthly-bar-col">
                    <span className="col-val">{m.count}</span>
                    <div className="col-track">
                      <div
                        className="col-fill"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="col-label">{m.month}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
