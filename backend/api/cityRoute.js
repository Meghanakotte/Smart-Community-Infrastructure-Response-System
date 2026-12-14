import express from "express";
import jwt from "jsonwebtoken";
import { citizenModel } from "../schema/citizenSchema.js";
import { AdminModel } from "../schema/adminSchema.js";
import { ComplaintModel } from "../schema/complaintSchema.js";
import { hash, compare } from "bcryptjs";
import { assignDepartment } from "../utils/departmentRouter.js";
import { calculatePriorityScore, getPriorityBadge } from "../utils/priorityEngine.js";
import { isDuplicateComplaint } from "../utils/duplicateDetector.js";
import { sendStatusEmail } from "../services/emailService.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

export const cityRoute = express.Router();
cityRoute.use(express.json());
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  path: "/",
  maxAge: 24 * 60 * 60 * 1000,
};

const validId = (id) => /^[a-f\d]{24}$/i.test(id || "");
const validCoordinates = (latitude, longitude) =>
  (latitude == null && longitude == null) ||
  (latitude != null &&
    longitude != null &&
    Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude)) &&
    Number(latitude) >= -90 &&
    Number(latitude) <= 90 &&
    Number(longitude) >= -180 &&
    Number(longitude) <= 180);
const safeCitizen = (citizen) => ({
  _id: citizen._id,
  username: citizen.username,
  email: citizen.email,
  role: "citizen",
});
const validPassword = (password) =>
  typeof password === "string" &&
  password.length >= 8 &&
  Buffer.byteLength(password, "utf8") <= 72;
const createToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1d" });

// Citizen login
cityRoute.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== "string" || !validPassword(password)) {
      return res.status(400).json({ message: "Username and a valid password (8-72 UTF-8 bytes) are required." });
    }
    const citizen = await citizenModel.findOne({ username: username.trim() });
    if (!citizen || !(await compare(password, citizen.password))) {
      return res.status(401).json({ message: "Invalid username or password." });
    }
    res.cookie("token", createToken({
      id: citizen._id.toString(),
      username: citizen.username,
      role: "citizen",
    }), cookieOptions);
    return res.status(200).json({ message: "Login successful.", UserData: safeCitizen(citizen) });
  } catch (err) {
    console.error("Citizen login error:", err);
    return res.status(500).json({ message: "Unable to log in." });
  }
});

// Admin login
cityRoute.post("/admin", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== "string" || !validPassword(password)) {
      return res.status(400).json({ message: "Username and a valid password (8-72 UTF-8 bytes) are required." });
    }
    const admin = await AdminModel.findOne({ username: username.trim() });
    const hasBcryptHash = /^\$2[aby]\$\d{2}\$/.test(admin?.password || "");
    const passwordMatches = admin && (hasBcryptHash
      ? await compare(password, admin.password)
      : password === admin.password);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Invalid username or password." });
    }
    if (!hasBcryptHash) {
      admin.password = await hash(password, 12);
      await admin.save();
    }
    res.cookie("token", createToken({
      id: admin._id.toString(),
      username: admin.username,
      role: "admin",
    }), cookieOptions);
    return res.status(200).json({
      message: "Login successful.",
      UserData: { _id: admin._id, username: admin.username, role: "admin" },
    });
  } catch (err) {
    console.error("Admin login error:", err);
    return res.status(500).json({ message: "Unable to log in." });
  }
});

// Citizen registration
cityRoute.post("/register", async (req, res) => {
  try {
    const { username, password, email, phoneNumber } = req.body || {};
    if (
      typeof username !== "string" ||
      username.trim().length < 3 ||
      username.trim().length > 40 ||
      !validPassword(password) ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\d{7,15}$/.test(String(phoneNumber ?? ""))
    ) {
      return res.status(400).json({ message: "Provide a valid username, password (8-128 characters), email, and phone number." });
    }
    const normalizedUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const exists = await citizenModel.findOne({
      $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
    });
    if (exists) return res.status(409).json({ message: "Username or email is already registered." });
    const citizen = await citizenModel.create({
      username: normalizedUsername,
      password: await hash(password, 12),
      email: normalizedEmail,
      phoneNumber: Number(phoneNumber),
    });
    return res.status(201).json({ message: "Account created successfully.", userId: citizen._id });
  } catch (err) {
    console.error("Citizen registration error:", err);
    if (err.code === 11000) return res.status(409).json({ message: "Username or email is already registered." });
    return res.status(500).json({ message: "Unable to register account." });
  }
});

cityRoute.get("/auth/me", requireAuth, async (req, res) => {
  try {
    const model = req.user.role === "admin" ? AdminModel : citizenModel;
    const account = await model.findById(req.user.id).select("-password");
    if (!account) return res.status(401).json({ message: "Account no longer exists." });
    return res.status(200).json({
      user: req.user.role === "admin"
        ? { _id: account._id, username: account.username, role: "admin" }
        : safeCitizen(account),
    });
  } catch (err) {
    console.error("Session lookup error:", err);
    return res.status(500).json({ message: "Unable to retrieve session." });
  }
});

cityRoute.post("/logout", (req, res) => {
  const { maxAge, ...clearOptions } = cookieOptions;
  res.clearCookie("token", clearOptions);
  return res.status(200).json({ message: "Logged out." });
});

// Get single citizen profile by ID
cityRoute.get("/citizen/:id", requireAuth, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid citizen id." });
    if (req.user.id !== req.params.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "You may only view your own profile." });
    }
    const citizen = await citizenModel.findById(req.params.id).select("-password");
    if (!citizen) return res.status(404).json({ message: "Citizen not found" });
    res.status(200).json(citizen);
  } catch (err) {
    console.error("Citizen profile error:", err);
    res.status(500).json({ message: "Unable to retrieve citizen profile." });
  }
});

// Check duplicate endpoint before submission
cityRoute.post("/complaints/check-duplicate", async (req, res) => {
  try {
    const { category, location, locationName, latitude, longitude, title, description } = req.body;

    const candidateLocation = location || locationName;
    if (
      typeof category !== "string" || category.trim().length === 0 || category.length > 80 ||
      typeof candidateLocation !== "string" || candidateLocation.trim().length === 0 || candidateLocation.length > 300 ||
      (locationName != null && typeof locationName !== "string") ||
      (title != null && (typeof title !== "string" || title.length > 160)) ||
      (description != null && (typeof description !== "string" || description.length > 5000)) ||
      !validCoordinates(latitude, longitude)
    ) {
      return res.status(400).json({ message: "Category and location are required for duplicate check." });
    }

    const candidate = { category, location: candidateLocation, latitude, longitude, title, description };

    // Find active (non-resolved, non-rejected) complaints
    const existingComplaints = await ComplaintModel.find({
      category: new RegExp(`^${category.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
      status: { $nin: ["resolved", "completed", "rejected"] },
    });

    let duplicate = null;
    for (const item of existingComplaints) {
      const check = isDuplicateComplaint(candidate, item);
      if (check.isDuplicate) {
        duplicate = {
          complaint: item,
          reason: check.reason,
          score: check.score,
        };
        break;
      }
    }

    if (duplicate) {
      return res.status(200).json({
        hasDuplicate: true,
        message: `Similar complaint found: "${duplicate.complaint.title || duplicate.complaint.description}"`,
        duplicate: duplicate.complaint,
        reason: duplicate.reason,
      });
    }

    return res.status(200).json({ hasDuplicate: false, message: "No duplicate detected." });
  } catch (err) {
    console.error("Duplicate check error:", err);
    res.status(500).json({ message: "Failed to check duplicates", error: err.message });
  }
});

// Support existing complaint endpoint
cityRoute.post("/complaint/:id/support", requireAuth, requireRole("citizen"), async (req, res) => {
  try {
    const complaintId = req.params.id;
    if (!validId(complaintId)) return res.status(400).json({ message: "Invalid complaint id." });

    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found." });
    }
    if (complaint.userId?.toString() === req.user.id) {
      return res.status(409).json({ message: "You cannot support your own reported issue." });
    }

    // Check if user already supported
    if (["resolved", "completed", "rejected"].includes(complaint.status)) {
      return res.status(409).json({ message: "This issue is no longer accepting support." });
    }
    const alreadySupported = complaint.supporters.some((s) => s.userId?.toString() === req.user.id);

    if (alreadySupported) {
      return res.status(400).json({ message: "You have already supported this issue." });
    }

    // Add supporter
    complaint.supporters.push({
      userId: req.user.id,
      username: req.user.username,
      supportedAt: new Date(),
    });
    complaint.supportCount = complaint.supporters.length + 1;
    complaint.citizensReportingCount = complaint.supportCount;

    // Recalculate priority
    complaint.priorityScore = calculatePriorityScore({
      severity: complaint.severity,
      supportCount: complaint.supportCount,
      createdAt: complaint.createdAt,
    });

    // Add timeline entry
    complaint.timeline.push({
      status: complaint.status,
      timestamp: new Date(),
      updatedBy: req.user.username,
      remarks: `Citizen supported this issue (Total Support: ${complaint.supportCount})`,
    });

    await complaint.save();

    // Sync embedded subdocument in citizen model if present
    await citizenModel.updateOne(
      { "complaints._id": complaint._id },
      {
        $set: {
          "complaints.$.supportCount": complaint.supportCount,
          "complaints.$.citizensReportingCount": complaint.citizensReportingCount,
          "complaints.$.priorityScore": complaint.priorityScore,
        },
        $push: {
          "complaints.$.supporters": {
            userId: req.user.id,
            username: req.user.username,
            supportedAt: new Date(),
          },
        },
      }
    );

    res.status(200).json({
      message: "Thank you for supporting this issue! Support count updated. ✅",
      complaint,
    });
  } catch (err) {
    console.error("Support error:", err);
    res.status(500).json({ message: "Failed to record support", error: err.message });
  }
});

// Smart Search & Pagination Endpoint
cityRoute.get("/complaints/search", async (req, res) => {
  try {
    const {
      search,
      category,
      department,
      status,
      locality,
      priority,
      page = 1,
      limit = 10,
      sortBy = "newest",
    } = req.query;

    const textFilters = [search, category, department, status, locality, priority, sortBy];
    if (textFilters.some((value) => value != null && typeof value !== "string")) {
      return res.status(400).json({ message: "Search filters must be single text values." });
    }
    if ((search && search.length > 100) || (locality && locality.length > 100) ||
      (category && category.length > 80) || (department && department.length > 100)) {
      return res.status(400).json({ message: "Search filters exceed the allowed length." });
    }

    const query = {};
    const clauses = [];

    // Keyword search in title, description, or location
    if (typeof search === "string" && search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      clauses.push({ $or: [{ title: regex }, { description: regex }, { location: regex }, { locationName: regex }] });
    }

    if (category && category !== "All") {
      query.category = new RegExp(`^${String(category).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    }

    if (department && department !== "All") {
      query.department = new RegExp(`^${String(department).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    }

    if (status && status !== "All") {
      const normalizedStatus = String(status).toLowerCase().trim();
      const statuses = ["submitted", "pending", "verified", "assigned", "in-progress", "resolved", "completed", "rejected"];
      if (!statuses.includes(normalizedStatus)) return res.status(400).json({ message: "Invalid status filter." });
      query.status = normalizedStatus;
    }

    if (typeof locality === "string" && locality.trim()) {
      const regex = new RegExp(locality.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      clauses.push({ $or: [{ location: regex }, { locationName: regex }] });
    }

    if (clauses.length) query.$and = clauses;

    const normalizedPriority = String(priority || "All").toUpperCase();
    if (!["ALL", "HIGH", "MEDIUM", "LOW"].includes(normalizedPriority)) {
      return res.status(400).json({ message: "Invalid priority filter." });
    }

    const pageNum = Number(page);
    const limitNum = Number(limit);
    if (!Number.isSafeInteger(pageNum) || pageNum < 1 || pageNum > 1000000 ||
      !Number.isSafeInteger(limitNum) || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({ message: "Page must be a positive integer and limit must be between 1 and 100." });
    }
    if (!["newest", "oldest", "priority", "supported"].includes(String(sortBy))) {
      return res.status(400).json({ message: "Invalid sort order." });
    }
    const skip = (pageNum - 1) * limitNum;

    const complaints = await ComplaintModel.find(query).lean();

    let enriched = complaints.map((doc) => {
      doc.priorityScore = calculatePriorityScore({
        severity: doc.severity,
        supportCount: doc.supportCount,
        createdAt: doc.createdAt,
      });
      doc.priorityBadge = getPriorityBadge(doc.priorityScore);
      return doc;
    });
    if (normalizedPriority === "HIGH") enriched = enriched.filter((item) => item.priorityScore >= 40);
    if (normalizedPriority === "MEDIUM") enriched = enriched.filter((item) => item.priorityScore >= 25 && item.priorityScore < 40);
    if (normalizedPriority === "LOW") enriched = enriched.filter((item) => item.priorityScore < 25);
    if (sortBy === "oldest") enriched.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    else if (sortBy === "priority") enriched.sort((a, b) => b.priorityScore - a.priorityScore || new Date(b.createdAt) - new Date(a.createdAt));
    else if (sortBy === "supported") enriched.sort((a, b) => (b.supportCount || 1) - (a.supportCount || 1) || new Date(b.createdAt) - new Date(a.createdAt));
    else enriched.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.status(200).json({
      items: enriched.slice(skip, skip + limitNum),
      pagination: {
        total: enriched.length,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(enriched.length / limitNum) || 1,
      },
    });
  } catch (err) {
    console.error("Search error:", err);
    res.status(500).json({ message: "Search failed", error: err.message });
  }
});

// Submit complaint endpoint (Extended)
cityRoute.post("/:id/complaints", requireAuth, requireRole("citizen"), async (req, res) => {
  try {
    const citizenId = req.params.id;
    const { location, locationName, latitude, longitude, category, description, severity, url, title } = req.body;

    if (!validId(citizenId)) return res.status(400).json({ message: "Invalid citizen id." });
    if (citizenId !== req.user.id) return res.status(403).json({ message: "You may only submit complaints for your own account." });
    if (
      typeof location !== "string" ||
      !location.trim() ||
      location.length > 300 ||
      typeof category !== "string" ||
      !category.trim() ||
      category.length > 80 ||
      typeof description !== "string" ||
      description.trim().length < 5 ||
      description.length > 5000 ||
      !validCoordinates(latitude, longitude) ||
      (severity != null && !["Critical", "High", "Medium", "Low"].includes(severity))
    ) {
      return res.status(400).json({ message: "Location, category, and description are required." });
    }

    const citizen = await citizenModel.findById(citizenId);
    if (!citizen) return res.status(404).json({ message: "Citizen user not found." });

    const assignedDept = assignDepartment(category);
    const issueTitle = title || (description.length > 50 ? description.substring(0, 50) + "..." : description);
    const issueSeverity = severity || "Medium";

    const candidateComplaint = {
      title: issueTitle,
      location: location.trim(),
      locationName: locationName || location.trim(),
      latitude: latitude == null ? null : Number(latitude),
      longitude: longitude == null ? null : Number(longitude),
      category,
      description: description.trim(),
      severity: issueSeverity,
      department: assignedDept,
    };

    // Duplicate Check against existing active complaints
    const activeComplaints = await ComplaintModel.find({
      category: new RegExp(`^${category.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
      status: { $nin: ["resolved", "completed", "rejected"] },
    });

    let duplicateMatch = null;
    for (const existing of activeComplaints) {
      const check = isDuplicateComplaint(candidateComplaint, existing);
      if (check.isDuplicate) {
        duplicateMatch = { existing, check };
        break;
      }
    }

    // If duplicate exists
    if (duplicateMatch) {
      const { existing, check } = duplicateMatch;
      
      // Add user to supporters if not already supported
      const alreadySupported = existing.supporters.some(
        (s) => s.userId?.toString() === citizen._id.toString() ||
          existing.userId?.toString() === citizen._id.toString() ||
          s.username === citizen.username
      );

      if (!alreadySupported) {
        existing.supporters.push({
          userId: citizen._id,
          username: citizen.username,
          supportedAt: new Date(),
        });
        existing.supportCount = existing.supporters.length + 1;
        existing.citizensReportingCount = existing.supportCount;

        existing.priorityScore = calculatePriorityScore({
          severity: existing.severity,
          supportCount: existing.supportCount,
          createdAt: existing.createdAt,
        });

        existing.timeline.push({
          status: existing.status,
          timestamp: new Date(),
          updatedBy: citizen.username,
          remarks: `Duplicate report merged as support (${check.reason}).`,
        });

        await existing.save();

        // Also update embedded subdocument in citizen model if present
        await citizenModel.updateOne(
          { "complaints._id": existing._id },
          {
            $set: {
              "complaints.$.supportCount": existing.supportCount,
              "complaints.$.citizensReportingCount": existing.citizensReportingCount,
              "complaints.$.priorityScore": existing.priorityScore,
            },
          }
        );
      }

      return res.status(200).json({
        isDuplicate: true,
        message: `An issue in this category and area already exists. Your report has been merged as support! ${check.reason}`,
        complaint: existing,
      });
    }

    // Create new standalone Complaint
    const initialPriority = calculatePriorityScore({
      severity: issueSeverity,
      supportCount: 1,
      createdAt: new Date(),
    });

    const newComplaint = new ComplaintModel({
      title: issueTitle,
      location: location.trim(),
      locationName: locationName || location.trim(),
      latitude: latitude == null ? null : Number(latitude),
      longitude: longitude == null ? null : Number(longitude),
      category,
      description: description.trim(),
      severity: issueSeverity,
      department: assignedDept,
      supportCount: 1,
      citizensReportingCount: 1,
      supporters: [],
      priorityScore: initialPriority,
      status: "submitted",
      imageUrl: url || "",
      userId: citizen._id,
      username: citizen.username,
      timeline: [
        {
          status: "submitted",
          timestamp: new Date(),
          updatedBy: citizen.username,
          remarks: "Complaint submitted by citizen.",
        },
      ],
    });

    const savedComplaint = await newComplaint.save();

    // Push into citizen's embedded complaints for backwards compatibility
    const embeddedComplaint = {
      _id: savedComplaint._id,
      title: savedComplaint.title,
      location: savedComplaint.location,
      locationName: savedComplaint.locationName,
      latitude: savedComplaint.latitude,
      longitude: savedComplaint.longitude,
      category: savedComplaint.category,
      description: savedComplaint.description,
      severity: savedComplaint.severity,
      department: savedComplaint.department,
      supportCount: savedComplaint.supportCount,
      citizensReportingCount: savedComplaint.citizensReportingCount,
      priorityScore: savedComplaint.priorityScore,
      status: savedComplaint.status,
      imageUrl: savedComplaint.imageUrl,
      timeline: savedComplaint.timeline,
      createdAt: savedComplaint.createdAt,
    };

    citizen.complaints.push(embeddedComplaint);
    await citizen.save();

    // Send automated confirmation email
    let emailDelivery = "disabled";
    if (citizen.email) {
      emailDelivery = await sendStatusEmail({
        toEmail: citizen.email,
        recipientName: citizen.username,
        complaintId: savedComplaint._id.toString(),
        status: "Submitted",
        updatedTime: savedComplaint.createdAt,
        location: savedComplaint.location,
        category: savedComplaint.category,
        remarks: `Department assigned: ${savedComplaint.department}. Priority Score: ${savedComplaint.priorityScore}`,
      });
    }

    return res.status(201).json({
      message: "Complaint added",
      citizen: safeCitizen(citizen),
      complaint: savedComplaint,
      emailDelivery,
    });
  } catch (err) {
    console.error("Complaint creation error:", err);
    res.status(500).json({ message: err.message });
  }
});

// Track all complaints (Existing route preserved & enhanced)
cityRoute.get("/track", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    // Sync standalone complaints to preserve consistency
    const standaloneComplaints = await ComplaintModel.find().sort({ createdAt: -1 });

    if (standaloneComplaints && standaloneComplaints.length > 0) {
      // Group by username/userId
      const citizenMap = new Map();

      for (const c of standaloneComplaints) {
        const key = c.userId ? c.userId.toString() : c.username;
        if (!citizenMap.has(key)) {
          citizenMap.set(key, {
            _id: c.userId,
            username: c.username,
            complaints: [],
          });
        }

        const doc = c.toObject();
        doc.priorityScore = calculatePriorityScore({
          severity: doc.severity,
          supportCount: doc.supportCount,
          createdAt: doc.createdAt,
        });

        citizenMap.get(key).complaints.push(doc);
      }

      return res.status(200).json({ message: "The Todo List are:", items: Array.from(citizenMap.values()) });
    }

    // Fallback to citizenModel if standalone is empty
    const list = await citizenModel.find().select("-password -email -phoneNumber");
    if (!list || list.length === 0) {
      return res.status(202).json({ message: "Empty List !" });
    }

    res.status(200).json({ message: "The Todo List are:", items: list });
  } catch (err) {
    res.status(400).json({ message: "Todo List Retrieval Failed" });
  }
});

// Track user complaints by username (Existing route preserved & enhanced)
cityRoute.get("/track/:username", requireAuth, async (req, res) => {
  try {
    let user = req.params.username;
    if (req.user.username !== user && req.user.role !== "admin") {
      return res.status(403).json({ message: "You may only view your own complaints." });
    }
    
    // Fetch standalone complaints
    const standaloneComplaints = await ComplaintModel.find({ username: user }).sort({ createdAt: -1 });

    if (standaloneComplaints && standaloneComplaints.length > 0) {
      const enriched = standaloneComplaints.map((c) => {
        const doc = c.toObject();
        doc.priorityScore = calculatePriorityScore({
          severity: doc.severity,
          supportCount: doc.supportCount,
          createdAt: doc.createdAt,
        });
        return doc;
      });

      return res.status(200).json({
        message: "The Todo List are:",
        items: [{ username: user, complaints: enriched }],
      });
    }

    const list = await citizenModel.find({ username: user }).select("-password -email -phoneNumber");

    if (!list || list.length === 0) {
      return res.status(202).json({ message: "Empty List !" });
    }

    res.status(200).json({ message: "The Todo List are:", items: list });
  } catch (err) {
    res.status(400).json({ message: "Todo List Retrieval Failed" });
  }
});

// Delete complaint (Existing route preserved & enhanced)
cityRoute.delete("/complaint/:pid/:id", requireAuth, async (req, res) => {
  try {
    let { pid, id } = req.params;
    if (!validId(pid) || !validId(id)) return res.status(400).json({ message: "Invalid complaint or citizen id." });
    const complaint = await ComplaintModel.findById(id);
    if (!complaint) return res.status(404).json({ message: "Complaint not found." });
    if (req.user.role !== "admin" && complaint.userId?.toString() !== req.user.id) {
      return res.status(403).json({ message: "You may only delete your own complaints." });
    }
    if (req.user.role !== "admin" && pid !== req.user.id) {
      return res.status(403).json({ message: "Invalid complaint owner." });
    }

    await ComplaintModel.findByIdAndDelete(id);

    // Delete from embedded complaints array in parent citizen document
    const parent = await citizenModel.findById(pid);

    if (parent) {
      parent.complaints = parent.complaints.filter((c) => c._id.toString() !== id);
      await parent.save();
    }

    return res.status(200).json({ message: "Complaint deleted successfully." });
  } catch (err) {
    console.error("Complaint deletion error:", err);
    res.status(500).json({ message: "Unable to delete complaint." });
  }
});
