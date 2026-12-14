import { Schema, model } from "mongoose";

const citizenSchema = new Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 40,
    },

    password: {
      type: String,
      required: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    phoneNumber: {
      type: Number,
      required: true,
      min: 1000000,
      max: 999999999999999,
    },

    images: [
      {
        url: {
          type: String,
          required: false,
        },
      },
    ],

    complaints: [
      {
        title: {
          type: String,
          default: "",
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
          default: "Medium",
        },
        department: {
          type: String,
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
        supporters: [
          {
            userId: Schema.Types.ObjectId,
            username: String,
            supportedAt: { type: Date, default: Date.now },
          },
        ],
        priorityScore: {
          type: Number,
          default: 20,
        },
        status: {
          type: String,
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
        timeline: [
          {
            status: String,
            timestamp: { type: Date, default: Date.now },
            updatedBy: String,
            remarks: String,
          },
        ],
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    strict: true,
    versionKey: false,
    timestamps: true,
  }
);

export const citizenModel = model("citizen", citizenSchema);
