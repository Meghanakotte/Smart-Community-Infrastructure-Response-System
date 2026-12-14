import nodemailer from "nodemailer";

const smtpValues = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"];
const configuredValues = smtpValues.filter((name) => process.env[name]);
const smtpConfigured = configuredValues.length === smtpValues.length;
const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : null;

if (configuredValues.length > 0 && !smtpConfigured) {
  console.error("Email notifications are disabled: configure SMTP_HOST, SMTP_USER, and SMTP_PASS together.");
}

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

/**
 * Generate reusable email HTML template
 */
export function generateEmailTemplate({ recipientName, complaintId, status, updatedTime, location, category, remarks }) {
  const statusColors = {
    Submitted: "#3b82f6",
    Verified: "#8b5cf6",
    Assigned: "#0284c7",
    "In Progress": "#f59e0b",
    Resolved: "#10b981",
    Completed: "#10b981",
    Rejected: "#ef4444",
  };

  const badgeColor = statusColors[status] || "#6b7280";

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <div style="background-color: #1e293b; color: #ffffff; padding: 16px; border-radius: 6px 6px 0 0; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">Smart City Issue Solver</h2>
        <p style="margin: 4px 0 0 0; font-size: 13px; color: #cbd5e1;">Civic Issue Status Notification</p>
      </div>

      <div style="padding: 24px; color: #334155;">
        <p style="font-size: 16px; font-weight: bold;">Hello ${escapeHtml(recipientName || "Citizen")},</p>
        <p>Your complaint status has been updated. Here are the latest details:</p>

        <div style="background-color: #f8fafc; border-left: 4px solid ${badgeColor}; padding: 16px; margin: 16px 0; border-radius: 4px;">
          <p style="margin: 4px 0;"><strong>Complaint ID:</strong> #${escapeHtml(complaintId)}</p>
          <p style="margin: 4px 0;"><strong>Status:</strong> <span style="background-color: ${badgeColor}; color: white; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: bold;">${escapeHtml(status)}</span></p>
          <p style="margin: 4px 0;"><strong>Category:</strong> ${escapeHtml(category || "General")}</p>
          <p style="margin: 4px 0;"><strong>Location:</strong> ${escapeHtml(location)}</p>
          <p style="margin: 4px 0;"><strong>Updated Time:</strong> ${escapeHtml(new Date(updatedTime || Date.now()).toLocaleString())}</p>
          ${remarks ? `<p style="margin: 8px 0 4px 0; color: #475569;"><strong>Remarks/Feedback:</strong> ${escapeHtml(remarks)}</p>` : ""}
        </div>

        <p style="font-size: 13px; color: #64748b;">Thank you for contributing to a cleaner, safer, and smarter city!</p>
      </div>

      <div style="text-align: center; padding: 12px; border-top: 1px solid #e5e7eb; color: #94a3b8; font-size: 12px;">
        &copy; ${new Date().getFullYear()} Smart City Infrastructure Management System.
      </div>
    </div>
  `;
}

/**
 * Send complaint status update email
 */
export async function sendStatusEmail({ toEmail, recipientName, complaintId, status, updatedTime, location, category, remarks }) {
  if (!toEmail) {
    return "disabled";
  }

  const subject = `[Smart City] Status Update: Complaint #${String(complaintId).replace(/[\r\n]/g, "")} is now '${String(status).replace(/[\r\n]/g, "")}'`;
  const html = generateEmailTemplate({ recipientName, complaintId, status, updatedTime, location, category, remarks });

  if (transporter) {
    try {
      await transporter.sendMail({
        from: `"Smart City Portal" <${process.env.SMTP_USER}>`,
        to: toEmail,
        subject,
        html,
      });
      return "sent";
    } catch (err) {
      console.error(`Email delivery failed for complaint ${complaintId}:`, err.message);
      return "failed";
    }
  }

  if (process.env.NODE_ENV === "production") return "disabled";
  console.info(`[Simulated email] ${subject} to ${toEmail}`);
  return "simulated";
}
