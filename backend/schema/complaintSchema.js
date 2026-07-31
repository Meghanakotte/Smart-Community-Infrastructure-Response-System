import { Schema, model } from "mongoose";

const timelineEventSchema = new Schema(
  {
    status: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: String,
      default: "System",
    },
    remarks: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

const supporterSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "citizen",
    },
    username: {
      type: String,
      required: true,
    },
    supportedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const complaintSchema = new Schema(
  {
    title: {
      type: String,
      default: function() {
        return this.description ? this.description.substring(0, 50) : "Civic Issue Report";
      },
    },
    location: {
      type: String,
      required: true,
    },
    locationName: {
      type: String,
      default: "",
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
    category: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    severity: {
      type: String,
      enum: ["Critical", "High", "Medium", "Low"],
      default: "Medium",
    },
    department: {
      type: String,
      required: true,
      default: "General Municipal Services",
    },
    supportCount: {
      type: Number,
      default: 1,
    },
    citizensReportingCount: {
      type: Number,
      default: 1,
    },
    supporters: [supporterSchema],
    priorityScore: {
      type: Number,
      default: 20,
    },
    status: {
      type: String,
      enum: ["submitted", "pending", "verified", "assigned", "in-progress", "resolved", "completed", "rejected"],
      default: "submitted",
    },
    feedback: {
      type: String,
      default: "",
    },
    imageUrl: {
      type: String,
      default: "",
    },
    timeline: [timelineEventSchema],
    userId: {
      type: Schema.Types.ObjectId,
      ref: "citizen",
      required: true,
    },
    username: {
      type: String,
      required: true,
    },
  },
  {
    strict: true,
    versionKey: false,
    timestamps: true,
  }
);

// Compound and single-field indexes as requested
complaintSchema.index({ status: 1 });
complaintSchema.index({ category: 1 });
complaintSchema.index({ department: 1 });
complaintSchema.index({ priorityScore: -1 });
complaintSchema.index({ locationName: 1 });
complaintSchema.index({ createdAt: -1 });

export const ComplaintModel = model("complaint", complaintSchema);
