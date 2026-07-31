import nodemailer from "nodemailer";

/**
 * Creates Nodemailer transporter based on environment variables or console fallback mode.
 */
let transporter = null;

try {
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    console.log("✉️ Nodemailer transporter initialized with SMTP server.");
  } else {
    console.log("ℹ️ SMTP credentials not provided. Email notifications will run in Console Test Mode.");
  }
} catch (err) {
  console.warn("⚠️ Failed to initialize Nodemailer transporter:", err.message);
}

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
        <p style="font-size: 16px; font-weight: bold;">Hello ${recipientName || "Citizen"},</p>
        <p>Your complaint status has been updated. Here are the latest details:</p>

        <div style="background-color: #f8fafc; border-left: 4px solid ${badgeColor}; padding: 16px; margin: 16px 0; border-radius: 4px;">
          <p style="margin: 4px 0;"><strong>Complaint ID:</strong> #${complaintId}</p>
          <p style="margin: 4px 0;"><strong>Status:</strong> <span style="background-color: ${badgeColor}; color: white; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: bold;">${status}</span></p>
          <p style="margin: 4px 0;"><strong>Category:</strong> ${category || "General"}</p>
          <p style="margin: 4px 0;"><strong>Location:</strong> ${location}</p>
          <p style="margin: 4px 0;"><strong>Updated Time:</strong> ${new Date(updatedTime || Date.now()).toLocaleString()}</p>
          ${remarks ? `<p style="margin: 8px 0 4px 0; color: #475569;"><strong>Remarks/Feedback:</strong> ${remarks}</p>` : ""}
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
    console.log(`[Email Service] No target email provided for Complaint #${complaintId} (${status})`);
    return false;
  }

  const subject = `[Smart City] Status Update: Complaint #${complaintId} is now '${status}'`;
  const html = generateEmailTemplate({ recipientName, complaintId, status, updatedTime, location, category, remarks });

  if (transporter) {
    try {
      await transporter.sendMail({
        from: `"Smart City Portal" <${process.env.SMTP_USER || "noreply@smartcity.gov"}>`,
        to: toEmail,
        subject,
        html,
      });
      console.log(`✅ Email sent successfully to ${toEmail} for Complaint #${complaintId}`);
      return true;
    } catch (err) {
      console.error(`❌ Failed to send email via SMTP to ${toEmail}:`, err.message);
    }
  }

  // Fallback log
  console.log("\n=======================================================");
  console.log(`📬 [SIMULATED EMAIL TO: ${toEmail}]`);
  console.log(`SUBJECT: ${subject}`);
  console.log(`BODY SUMMARY: Complaint ID #${complaintId} | Status: ${status} | Location: ${location}`);
  console.log("=======================================================\n");
  return true;
}
