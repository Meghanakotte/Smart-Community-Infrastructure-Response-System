import express from "express";
import jwt from "jsonwebtoken";
const { sign } = jwt;
import { AdminModel } from "../schema/adminSchema.js";
import { citizenModel } from "../schema/citizenSchema.js";
import { ComplaintModel } from "../schema/complaintSchema.js";
import { calculatePriorityScore, getPriorityBadge } from "../utils/priorityEngine.js";
import { sendStatusEmail } from "../services/emailService.js";

export const adminRoute = express.Router();
adminRoute.use(express.json());

// Update complaint status & feedback (Existing route preserved & enhanced)
adminRoute.patch("/complaint/:parentId/:complaintId/status", async (req, res) => {
  try {
    const { parentId, complaintId } = req.params;
    const { status: newStatus, feedback = "", remarks = "" } = req.body;

    if (!newStatus) {
      return res.status(400).json({ message: "New status is required." });
    }

    const normStatus = newStatus.toLowerCase().trim();

    // 1. Update standalone Complaint document if present
    let complaintDoc = await ComplaintModel.findById(complaintId);
    let citizenDoc = await citizenModel.findById(parentId);

    if (!citizenDoc) {
      citizenDoc = await citizenModel.findOne({ "complaints._id": complaintId });
    }

    const updatedRemark = feedback || remarks || `Status changed to '${normStatus}' by admin.`;

    if (complaintDoc) {
      complaintDoc.status = normStatus;
      if (feedback !== undefined) complaintDoc.feedback = feedback;

      // Recalculate priority
      complaintDoc.priorityScore = calculatePriorityScore({
        severity: complaintDoc.severity,
        supportCount: complaintDoc.supportCount,
        createdAt: complaintDoc.createdAt,
      });

      // Append timeline event
      complaintDoc.timeline.push({
        status: normStatus,
        timestamp: new Date(),
        updatedBy: "Admin",
        remarks: updatedRemark,
      });

      await complaintDoc.save();
    }

    // 2. Update embedded subdocument in citizenModel
    if (citizenDoc) {
      const embeddedComplaint = citizenDoc.complaints.id(complaintId);
      if (embeddedComplaint) {
        embeddedComplaint.status = normStatus;
        if (feedback !== undefined) embeddedComplaint.feedback = feedback;

        embeddedComplaint.priorityScore = calculatePriorityScore({
          severity: embeddedComplaint.severity || "Medium",
          supportCount: embeddedComplaint.supportCount || 1,
          createdAt: embeddedComplaint.createdAt || citizenDoc.createdAt,
        });

        embeddedComplaint.timeline = embeddedComplaint.timeline || [];
        embeddedComplaint.timeline.push({
          status: normStatus,
          timestamp: new Date(),
          updatedBy: "Admin",
          remarks: updatedRemark,
        });

        await citizenDoc.save();
      }
    }

    // 3. Send automated status update email to citizen
    const targetEmail = citizenDoc?.email;
    const targetUsername = citizenDoc?.username || complaintDoc?.username || "Citizen";
    const targetLocation = complaintDoc?.location || "Municipal Area";
    const targetCategory = complaintDoc?.category || "Civic Issue";

    if (targetEmail) {
      sendStatusEmail({
        toEmail: targetEmail,
        recipientName: targetUsername,
        complaintId,
        status: normStatus.toUpperCase(),
        updatedTime: new Date(),
        location: targetLocation,
        category: targetCategory,
        remarks: updatedRemark,
      });
    }

    return res.status(200).json({
      message: "Status updated successfully ✅",
      complaint: complaintDoc || citizenDoc?.complaints?.id(complaintId),
    });
  } catch (err) {
    console.error("Status patch error:", err);
    return res.status(500).json({ message: "Failed to update status", error: err.message });
  }
});

// Admin Analytics Dashboard endpoint
adminRoute.get("/analytics", async (req, res) => {
  try {
    // 1. Fetch complaints from standalone ComplaintModel
    let complaints = await ComplaintModel.find();

    // Fallback: If ComplaintModel empty, gather from citizenModel
    if (!complaints || complaints.length === 0) {
      const citizens = await citizenModel.find();
      const flat = [];
      for (const cit of citizens) {
        for (const c of cit.complaints || []) {
          flat.push({
            ...c.toObject(),
            userId: cit._id,
            username: cit.username,
          });
        }
      }
      complaints = flat;
    }

    const totalComplaints = complaints.length;
    let resolvedCount = 0;
    let pendingCount = 0;
    let inProgressCount = 0;
    let rejectedCount = 0;

    const categoryMap = {};
    const departmentMap = {};
    let totalResolutionMs = 0;
    let resolvedWithDurationCount = 0;

    const monthlyCounts = {};

    const enrichedComplaints = complaints.map((c) => {
      const doc = typeof c.toObject === "function" ? c.toObject() : c;
      const status = (doc.status || "submitted").toLowerCase();

      if (status === "resolved" || status === "completed") {
        resolvedCount++;

        // Calculate resolution time if timeline or updatedAt present
        const resolvedEvent = (doc.timeline || []).find(
          (t) => (t.status || "").toLowerCase() === "resolved" || (t.status || "").toLowerCase() === "completed"
        );
        const resolvedTime = resolvedEvent ? new Date(resolvedEvent.timestamp) : doc.updatedAt ? new Date(doc.updatedAt) : null;
        const createdTime = doc.createdAt ? new Date(doc.createdAt) : null;

        if (resolvedTime && createdTime && resolvedTime >= createdTime) {
          totalResolutionMs += resolvedTime - createdTime;
          resolvedWithDurationCount++;
        }
      } else if (status === "rejected") {
        rejectedCount++;
      } else if (status === "in-progress" || status === "assigned") {
        inProgressCount++;
      } else {
        pendingCount++;
      }

      // Group by Category
      const cat = doc.category || "Uncategorized";
      categoryMap[cat] = (categoryMap[cat] || 0) + 1;

      // Group by Department
      const dept = doc.department || "General Municipal Services";
      departmentMap[dept] = (departmentMap[dept] || 0) + 1;

      // Monthly Trend (e.g. "Jul 2026")
      const monthKey = doc.createdAt
        ? new Date(doc.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })
        : "Unknown";
      monthlyCounts[monthKey] = (monthlyCounts[monthKey] || 0) + 1;

      // Recalculate priority
      doc.priorityScore = calculatePriorityScore({
        severity: doc.severity,
        supportCount: doc.supportCount || 1,
        createdAt: doc.createdAt,
      });
      doc.priorityBadge = getPriorityBadge(doc.priorityScore);

      return doc;
    });

    // Top Priority Complaints
    const topPriority = [...enrichedComplaints]
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .slice(0, 5);

    // Most Supported Complaints
    const mostSupported = [...enrichedComplaints]
      .sort((a, b) => (b.supportCount || 1) - (a.supportCount || 1))
      .slice(0, 5);

    // Average resolution time in hours
    const avgResolutionHours =
      resolvedWithDurationCount > 0
        ? Math.round((totalResolutionMs / (1000 * 60 * 60 * resolvedWithDurationCount)) * 10) / 10
        : 0;

    res.status(200).json({
      totalComplaints,
      resolvedCount,
      pendingCount,
      inProgressCount,
      rejectedCount,
      avgResolutionHours,
      byCategory: Object.entries(categoryMap).map(([category, count]) => ({ category, count })),
      byDepartment: Object.entries(departmentMap).map(([department, count]) => ({ department, count })),
      topPriority,
      mostSupported,
      monthlyTrend: Object.entries(monthlyCounts).map(([month, count]) => ({ month, count })),
    });
  } catch (err) {
    console.error("Analytics error:", err);
    res.status(500).json({ message: "Failed to generate analytics", error: err.message });
  }
});
