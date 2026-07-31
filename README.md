# 🏙️ Smart City Issue Solver - Civic Infrastructure Management Platform

A polished full-stack civic issue platform built with React, Express, Node.js, and MongoDB. It allows citizens to report infrastructure problems, supports duplicate detection, tracks complaint lifecycle updates, and helps admins manage resolution workflows through analytics and department routing.

---

## ✨ What the platform offers

- 🧠 Intelligent duplicate detection for nearby or similar complaints
- ⚡ Dynamic priority scoring for urgent civic issues
- 📍 GPS-based geolocation capture and reverse geocoding
- 🔍 Smart search, filtering, sorting, and pagination
- ✉️ Automated email-style status notifications
- 🧭 Complaint timeline tracking for every status change
- 📊 Admin analytics dashboard with trend and department insights
- 🏢 Automatic department routing for civic categories

---

## 🧩 Tech stack

### Frontend
- React 19 + Vite
- React Router DOM
- Axios + SweetAlert2
- Custom polished UI styling for a modern experience

### Backend
- Node.js + Express.js
- MongoDB + Mongoose
- JWT authentication and bcrypt password hashing
- Nodemailer-based email notifications with console fallback mode

---

## 🚀 Quick start

### 1. Backend
```bash
cd backend
npm install
npm start
```

The backend will run on http://localhost:5004.
If no MONGODB_URI is set, it uses an in-memory MongoDB fallback for local testing.

### 2. Frontend
```bash
cd frontend/smart-city
npm install
npm start
```

The frontend will run on http://localhost:5173.

---

## 🔐 Default admin credentials

- Username: admin
- Password: admin123

These credentials are auto-seeded when the admin account is first needed.

---

## ✅ Verified feature checks

The following workflows were exercised successfully during local testing:

- Duplicate report detection and merge-as-support flow
- Priority score recalculation
- Geolocation-based duplicate matching
- Smart search and filtering
- Support count updates
- Admin analytics and status updates
- Complaint timeline creation and admin notifications

A test runner is included at [backend/test/run_tests.js](backend/test/run_tests.js).

Run it with:
```bash
cd backend
node test/run_tests.js
```

---

## 📜 License
ISC License
