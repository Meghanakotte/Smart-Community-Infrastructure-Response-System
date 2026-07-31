// src/App.jsx
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import Report from "./pages/Report";
import Track from "./pages/Track";
import Admin from "./pages/Admin";
import Login from "./pages/Login";
import Register from "./pages/Register.jsx";
import SearchPage from "./pages/SearchPage.jsx";
import All_Reports from "./pages/All_Reports.jsx";
import { AuthProvider } from "./auth/AuthContext";
import "./App.css";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login isAdmin={false} />} />
          <Route path="/admin-login" element={<Login isAdmin={true} />} />
          <Route path="/register" element={<Register />} />
          <Route path="/report" element={<Report />} />
          <Route path="/track" element={<Track />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/all-reports" element={<All_Reports />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
