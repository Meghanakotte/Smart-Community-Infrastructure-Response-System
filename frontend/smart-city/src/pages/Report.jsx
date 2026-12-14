// src/pages/Report.jsx
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import "./Report.css";
import Swal from "sweetalert2";
import { API_BASE } from "../config";

const api = axios.create({ baseURL: `${API_BASE}/city-api`, withCredentials: true });

export default function Report() {
  const [location, setLocation] = useState("");
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("Road / Pothole");
  const [severity, setSeverity] = useState("Medium");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [user, setUser] = useState(null);
  const [loadingUser, setLoadingUser] = useState(true);

  // Duplicate Check State
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  // Department Mapping helper
  const getAssignedDepartment = (cat) => {
    const c = (cat || "").toLowerCase();
    if (c.includes("road") || c.includes("pothole")) return "Roads Department";
    if (c.includes("light")) return "Electricity Department";
    if (c.includes("garbage")) return "Sanitation";
    if (c.includes("water") || c.includes("leakage")) return "Water Supply";
    if (c.includes("drainage")) return "Drainage Department";
    if (c.includes("park")) return "Parks Department";
    if (c.includes("traffic")) return "Traffic Department";
    return "General Municipal Services";
  };

  const getCurrentLocation = async (reverseGeocode = true) => {
    if (!navigator.geolocation)
      return console.log("Geolocation not supported by your browser.");
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lon } = pos.coords;
          setLatitude(lat);
          setLongitude(lon);

          if (!reverseGeocode) {
            setLocation(`${lat.toFixed(6)}, ${lon.toFixed(6)}`);
            return;
          }
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 8000);
          let res;
          try {
            res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
              { headers: { Accept: "application/json" }, signal: controller.signal }
            );
          } finally {
            clearTimeout(timeout);
          }
          if (!res.ok) throw new Error("Reverse geocoding failed");
          const data = await res.json();
          setLocation(
            typeof data.display_name === "string" && data.display_name.trim()
              ? data.display_name
              : `${lat.toFixed(6)}, ${lon.toFixed(6)}`
          );
        } catch (error) {
          console.warn("Reverse geocoding failed; using coordinates:", error.message);
          setLocation(
            `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(
              6
            )}`
          );
        } finally {
          setDetectingLocation(false);
        }
      },
      (err) => {
        console.log("Unable to get location: " + err.message);
        setDetectingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Check duplicate complaint candidate
  const checkDuplicateComplaint = useCallback(async () => {
    if (!location || !description || description.length < 5) return;

    try {
      setCheckingDuplicate(true);
      const res = await api.post("/citizen/complaints/check-duplicate", {
        category,
        location,
        latitude,
        longitude,
        title: description.substring(0, 50),
        description,
      });

      if (res.data.hasDuplicate) {
        setDuplicateWarning(res.data);
      } else {
        setDuplicateWarning(null);
      }
    } catch (err) {
      console.debug("Duplicate check soft error:", err?.message);
    } finally {
      setCheckingDuplicate(false);
    }
  }, [category, description, latitude, longitude, location]);

  useEffect(() => {
    const timer = setTimeout(() => {
      checkDuplicateComplaint();
    }, 800);
    return () => clearTimeout(timer);
  }, [checkDuplicateComplaint]);

  useEffect(() => {
    if (message?.text) {
      Swal.fire({
        icon: message.type === "error" ? "error" : "success",
        title: message.type === "error" ? "Error" : message.title || "Success",
        text: message.text,
        confirmButtonText: "OK",
      });
      setMessage(null);
    }
  }, [message]);

  useEffect(() => {
    let mounted = true;
    setLoadingUser(true);
    api.get("/citizen/auth/me")
      .then(({ data }) => {
        if (mounted) setUser(data.user);
      })
      .catch((error) => {
        if (mounted) setUser(null);
        if (error.response?.status !== 401) {
          console.error("Unable to verify citizen session:", error.message);
        }
      })
      .finally(() => {
        if (mounted) setLoadingUser(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSupportDuplicate = async () => {
    if (!duplicateWarning?.duplicate?._id || !user) return;
    const userId = user._id || user.id;

    try {
      setSubmitting(true);
      const res = await api.post(
        `/citizen/complaint/${duplicateWarning.duplicate._id}/support`,
        { userId, username: user.username }
      );

      setMessage({
        type: "success",
        title: "Support Recorded!",
        text: res.data.message || "You have been added as a supporter for this existing issue.",
      });

      setLocation("");
      setDescription("");
      setDuplicateWarning(null);
    } catch (err) {
      setMessage({
        type: "error",
        text: err.response?.data?.message || "Could not support issue.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const submitIssue = async (e) => {
    e.preventDefault();
    setMessage(null);
    if (loadingUser)
      return setMessage({
        type: "error",
        text: "Checking login status — please wait.",
      });
    if (!user || (!user._id && !user.id))
      return setMessage({
        type: "error",
        text: "User not logged in. Please login first.",
      });
    const complaintData = {
      location: location.trim(),
      locationName: location.trim(),
      latitude,
      longitude,
      category,
      severity,
      description: description.trim(),
      url: url.trim(),
    };
    if (!complaintData.location || !complaintData.description)
      return setMessage({
        type: "error",
        text: "Please provide location and description.",
      });

    const userId = user._id || user.id;
    try {
      setSubmitting(true);
      const res = await api.post(
        `/citizen/${userId}/complaints`,
        complaintData
      );

      if (res.data.isDuplicate) {
        setMessage({
          type: "success",
          title: "Duplicate Issue Merged ✅",
          text: res.data.message,
        });
      } else {
        setMessage({
          type: "success",
          title: "Success ✅",
          text: `Complaint submitted! Auto-assigned to ${getAssignedDepartment(category)}.`,
        });
      }

      setLocation("");
      setCategory("Road / Pothole");
      setSeverity("Medium");
      setDescription("");
      setUrl("");
      setLatitude(null);
      setLongitude(null);
      setDuplicateWarning(null);
    } catch (err) {
      console.error("Submit error:", err);
      setMessage({
        type: "error",
        text:
          err.response?.data?.message ||
          err.message ||
          "Failed to submit complaint. Check server logs / CORS / network.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="report-page">
      <div className="report-card">
        <h2>Report a Civic Issue</h2>
        {loadingUser && <p className="helper">Checking login status...</p>}
        {!loadingUser && !user && (
          <p style={{ color: "red" }}>
            You are not logged in. Please login to submit a complaint.
          </p>
        )}

        <form className="report-form" onSubmit={submitIssue}>
          <label>Location</label>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="text"
              placeholder="Enter area / street / landmark"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              disabled={!user || submitting}
              required
              style={{ flex: 1 }}
            />
            <button
              type="button"
              onClick={() => getCurrentLocation(true)}
              disabled={!user || submitting || detectingLocation}
              style={{ padding: "0.5rem 0.8rem", whiteSpace: "nowrap" }}
            >
              {detectingLocation ? "Detecting GPS..." : "📍 GPS Location"}
            </button>
          </div>

          {latitude != null && longitude != null && (
            <p style={{ fontSize: "0.8rem", color: "#2563eb", margin: "4px 0 0 0" }}>
              🌐 Coordinates saved: {latitude.toFixed(4)}, {longitude.toFixed(4)}
            </p>
          )}
          {checkingDuplicate && <p className="helper">Checking for similar reports…</p>}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <label>Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={!user}
              >
                <option>Road / Pothole</option>
                <option>Street Light</option>
                <option>Drainage</option>
                <option>Garbage</option>
                <option>Water Leakage</option>
                <option>Public Park</option>
                <option>Traffic Signal</option>
              </select>
            </div>

            <div>
              <label>Severity Level</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                disabled={!user}
              >
                <option value="Critical">Critical (Score: 40)</option>
                <option value="High">High (Score: 30)</option>
                <option value="Medium">Medium (Score: 20)</option>
                <option value="Low">Low (Score: 10)</option>
              </select>
            </div>
          </div>

          <p style={{ fontSize: "0.85rem", color: "#166534", backgroundColor: "#f0fdf4", padding: "8px 12px", borderRadius: "6px", margin: "4px 0" }}>
            🏢 <strong>Auto-Assigned Department:</strong> {getAssignedDepartment(category)}
          </p>

          <label>Description</label>
          <textarea
            placeholder="Describe the issue in detail"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            disabled={!user}
            rows={4}
          />

          {/* Live Duplicate Warning Card */}
          {duplicateWarning && (
            <div style={{ background: "#fffbe6", border: "1px solid #ffe58f", padding: "14px", borderRadius: "8px", margin: "10px 0" }}>
              <h4 style={{ margin: "0 0 6px 0", color: "#d48806", fontSize: "0.95rem" }}>
                ⚠️ Potential Duplicate Issue Detected
              </h4>
              <p style={{ margin: "0 0 8px 0", fontSize: "0.85rem", color: "#595959" }}>
                {duplicateWarning.message} ({duplicateWarning.reason})
              </p>
              <button
                type="button"
                onClick={handleSupportDuplicate}
                disabled={submitting}
                style={{ background: "#faad14", color: "#fff", border: "none", padding: "6px 14px", borderRadius: "6px", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer" }}
              >
                👍 Support Existing Complaint Instead (+1 Support)
              </button>
            </div>
          )}

          <label>Image URL (Optional)</label>
          <input
            type="text"
            placeholder="Paste image link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={!user}
          />

          <div className="report-actions">
            <button type="submit" disabled={!user || submitting}>
              {submitting ? "Submitting..." : "Submit Complaint"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
