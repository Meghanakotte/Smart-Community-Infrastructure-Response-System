import express from "express";
import jwt from "jsonwebtoken";
const { sign, verify } = jwt;
import { citizenModel } from "../schema/citizenSchema.js";
import { AdminModel } from "../schema/adminSchema.js";
import { ComplaintModel } from "../schema/complaintSchema.js";
import { hash, compare } from "bcryptjs";
import { assignDepartment } from "../utils/departmentRouter.js";
import { calculatePriorityScore, getPriorityBadge } from "../utils/priorityEngine.js";
import { isDuplicateComplaint } from "../utils/duplicateDetector.js";
import { sendStatusEmail } from "../services/emailService.js";

export const cityRoute = express.Router();
cityRoute.use(express.json());
const cookieOptions = {
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
};

// Helper middleware to extract user from JWT token if available
const optionalAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = req.cookies?.token || (authHeader && authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : null);
    if (token) {
      const decoded = verify(token, "abcdef");
      req.user = decoded;
    }
  } catch (err) {
    // Ignore invalid token in optionalAuth
  }
  next();
};

// Citizen login
cityRoute.post("/login", async (req, res) => {
  try {
    const user = req.body;

    if (!user.username || !user.password || !user)
      return res.status(400).json({ message: "Invalid Login Details!" });

    const exist = await citizenModel.findOne({ username: req.body.username });

    if (!exist) return res.status(400).json({ message: "User Not exists!" });

    const validPass = await compare(user.password, exist.password);

    if (!validPass)
      return res.status(400).json({ message: "Incorrect Password" });

    const Encrypted_token = sign({ id: exist._id, username: exist.username }, "abcdef", {
      expiresIn: "1d",
    });

    res.cookie("token", Encrypted_token, {
      ...cookieOptions,
    });

    res.status(200).json({
      message: "Login Success ✅",
      token: Encrypted_token,
      UserData: exist,
    });
  } catch (err) {
    res.status(404).json({ message: "User Login Failed!" });
  }
});

// Admin login
cityRoute.post("/admin", async (req, res) => {
  let { username, password } = req.body;

  let valid = await AdminModel.findOne({ username: username });

  // Auto-seed default admin account if not existing yet
  if (!valid && username === "admin" && password === "admin123") {
    try {
      valid = await AdminModel.create({
        username: "admin",
        password: "admin123",
      });
    } catch (err) {
      console.error("Auto admin creation error:", err);
    }
  }

  if (!valid)
    return res.status(400).json({ message: "Invalid Admin Account Details" });

  const Encrypted_token = sign({ username: username, role: "admin" }, "abcdef", {
    expiresIn: "1d",
  });

  res.cookie("token", Encrypted_token, {
    ...cookieOptions,
  });

  res.status(200).json({
    message: "Login Success ✅",
    token: Encrypted_token,
    UserData: { ...valid.toObject(), role: "admin" },
  });
});

// Citizen registration
cityRoute.post("/register", async (req, res) => {
  try {
    const user = req.body;

    if (!user.username || !user.password)
      return res.status(400).json({ message: "Invalid Username or Password" });

    const exists = await citizenModel.findOne({ username: user.username });

    if (exists === null || exists === undefined) {
      const Hashpassword = await hash(user.password, 10);

      const schema = new citizenModel({
        username: user.username,
        password: Hashpassword,
        email: user.email,
        phoneNumber: user.phoneNumber,
        images: [],
        complaints: [],
      });

      await schema.save();
      res.status(200).json({ message: "User Created Success ✅" });
    } else {
      return res.status(409).json({ message: "User Already exists!" });
    }
  } catch (err) {
    res.status(404).json({ message: "Error Occured During Registration ❌", err });
  }
});

// Get single citizen profile by ID
cityRoute.get("/citizen/:id", async (req, res) => {
  try {
    const citizen = await citizenModel.findById(req.params.id).select("-password");
    if (!citizen) return res.status(404).json({ message: "Citizen not found" });
    res.status(200).json(citizen);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Check duplicate endpoint before submission
cityRoute.post("/complaints/check-duplicate", async (req, res) => {
  try {
    const { category, location, locationName, latitude, longitude, title, description } = req.body;

    if (!category || (!location && !locationName)) {
      return res.status(400).json({ message: "Category and location are required for duplicate check." });
    }

    const candidate = { category, location: location || locationName, latitude, longitude, title, description };

    // Find active (non-resolved, non-rejected) complaints
    const existingComplaints = await ComplaintModel.find({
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
cityRoute.post("/complaint/:id/support", async (req, res) => {
  try {
    const complaintId = req.params.id;
    const { userId, username } = req.body;

    if (!userId || !username) {
      return res.status(400).json({ message: "User information required to support an issue." });
    }

    const complaint = await ComplaintModel.findById(complaintId);
    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found." });
    }

    // Check if user already supported
    const alreadySupported = complaint.supporters.some(
      (s) => s.userId?.toString() === userId.toString() || s.username === username
    );

    if (alreadySupported) {
      return res.status(400).json({ message: "You have already supported this issue." });
    }

    // Add supporter
    complaint.supporters.push({
      userId,
      username,
      supportedAt: new Date(),
    });
    complaint.supportCount = complaint.supporters.length + 1; // initial submitter + supporters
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
      updatedBy: username,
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
          "complaints.$.supporters": { userId, username, supportedAt: new Date() },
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

    const query = {};

    // Keyword search in title, description, or location
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), "i");
      query.$or = [{ title: regex }, { description: regex }, { location: regex }, { locationName: regex }];
    }

    if (category && category !== "All") {
      query.category = new RegExp(`^${category.trim()}$`, "i");
    }

    if (department && department !== "All") {
      query.department = new RegExp(`^${department.trim()}$`, "i");
    }

    if (status && status !== "All") {
      query.status = status.toLowerCase().trim();
    }

    if (locality && locality.trim()) {
      query.$or = [
        { location: new RegExp(locality.trim(), "i") },
        { locationName: new RegExp(locality.trim(), "i") },
      ];
    }

    if (priority && priority !== "All") {
      if (priority.toUpperCase() === "HIGH") query.priorityScore = { $gte: 40 };
      else if (priority.toUpperCase() === "MEDIUM") query.priorityScore = { $gte: 25, $lt: 40 };
      else if (priority.toUpperCase() === "LOW") query.priorityScore = { $lt: 25 };
    }

    // Sort order
    let sortOptions = { createdAt: -1 };
    if (sortBy === "oldest") sortOptions = { createdAt: 1 };
    else if (sortBy === "priority") sortOptions = { priorityScore: -1, createdAt: -1 };
    else if (sortBy === "supported") sortOptions = { supportCount: -1, createdAt: -1 };

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.max(1, Math.min(100, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    const total = await ComplaintModel.countDocuments(query);
    const complaints = await ComplaintModel.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(limitNum);

    // Refresh priority scores dynamically
    const enriched = complaints.map((c) => {
      const doc = c.toObject();
      doc.priorityScore = calculatePriorityScore({
        severity: doc.severity,
        supportCount: doc.supportCount,
        createdAt: doc.createdAt,
      });
      doc.priorityBadge = getPriorityBadge(doc.priorityScore);
      return doc;
    });

    res.status(200).json({
      items: enriched,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum) || 1,
      },
    });
  } catch (err) {
    console.error("Search error:", err);
    res.status(500).json({ message: "Search failed", error: err.message });
  }
});

// Submit complaint endpoint (Extended)
cityRoute.post("/:id/complaints", async (req, res) => {
  try {
    const citizenId = req.params.id;
    const { location, locationName, latitude, longitude, category, description, severity, url, title } = req.body;

    if (!location || !category || !description) {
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
      latitude: latitude ? Number(latitude) : null,
      longitude: longitude ? Number(longitude) : null,
      category,
      description: description.trim(),
      severity: issueSeverity,
      department: assignedDept,
    };

    // Duplicate Check against existing active complaints
    const activeComplaints = await ComplaintModel.find({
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
        (s) => s.userId?.toString() === citizen._id.toString() || s.username === citizen.username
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
        citizen,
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
      latitude: latitude ? Number(latitude) : null,
      longitude: longitude ? Number(longitude) : null,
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
    if (citizen.email) {
      sendStatusEmail({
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

    res.status(200).json({ message: "Complaint added", citizen, complaint: savedComplaint });
  } catch (err) {
    console.error("Complaint creation error:", err);
    res.status(500).json({ message: err.message });
  }
});

// Track all complaints (Existing route preserved & enhanced)
cityRoute.get("/track", async (req, res) => {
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
    const list = await citizenModel.find();
    if (!list || list.length === 0) {
      return res.status(202).json({ message: "Empty List !" });
    }

    res.status(200).json({ message: "The Todo List are:", items: list });
  } catch (err) {
    res.status(400).json({ message: "Todo List Retrieval Failed" });
  }
});

// Track user complaints by username (Existing route preserved & enhanced)
cityRoute.get("/track/:username", async (req, res) => {
  try {
    let user = req.params.username;
    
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

    const list = await citizenModel.find({ username: user });

    if (!list || list.length === 0) {
      return res.status(202).json({ message: "Empty List !" });
    }

    res.status(200).json({ message: "The Todo List are:", items: list });
  } catch (err) {
    res.status(400).json({ message: "Todo List Retrieval Failed" });
  }
});

// Delete complaint (Existing route preserved & enhanced)
cityRoute.delete("/complaint/:pid/:id", async (req, res) => {
  try {
    let { pid, id } = req.params;

    // Delete from ComplaintModel
    await ComplaintModel.findByIdAndDelete(id);

    // Delete from embedded complaints array in parent citizen document
    const parent = await citizenModel.findById(pid);

    if (parent) {
      parent.complaints = parent.complaints.filter((c) => c._id.toString() !== id);
      await parent.save();
    }

    return res.status(200).json({ message: "Complaint deleted successfully ✅✅" });
  } catch (err) {
    res.status(404).json({ message: "Invalid Request ❌❌" });
  }
});
