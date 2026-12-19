
import { useState, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  Outlet,
  useNavigate,
} from "react-router-dom";

import { apiRequest } from "./api";
import "./App.css";

import Dashboard from "./pages/Dashboard";
import RiskDistribution from "./pages/RiskDistribution";
import Analyzer from "./pages/Analyzer";
import History from "./pages/History";
import Notifications from "./pages/Notifications";
import AdminDashboard from "./pages/AdminDashboard";
import Reports from "./pages/Reports";
import SubmitReport from "./pages/SubmitReport";
import MyReports from "./pages/MyReports";
import UserActivity from "./pages/UserActivity";
import Profile from "./pages/Profile";

// LOGIN AND REGISTER PAGE
function Login({ onLogin }) {
  const [isRegister, setIsRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    username: "",
    identifier: "",
    password: "",
  });

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (isRegister) {
        await apiRequest("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            username: form.username,
            password: form.password,
          }),
        });

        alert("Registration successful! Please login.");
        setIsRegister(false);

        setForm({
          full_name: "",
          email: "",
          username: "",
          identifier: "",
          password: "",
        });
      } else {
        const data = await apiRequest("/auth/login", {
          method: "POST",
          body: JSON.stringify({
            identifier: form.identifier,
            password: form.password,
          }),
        });

        onLogin(data);
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="logo">
          BullyNet<span> 2.0</span>
        </h1>

        <p className="auth-subtitle">
          AI-Powered Cyber Safety Platform
        </p>

        <h2>{isRegister ? "Create Account" : "Welcome Back"}</h2>

        <p className="auth-description">
          {isRegister
            ? "Register to protect your digital space."
            : "Login to continue to your dashboard."}
        </p>

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <>
              <label>Full Name</label>
              <input
                name="full_name"
                value={form.full_name}
                onChange={handleChange}
                placeholder="Enter your full name"
                required
              />

              <label>Email</label>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="Enter your email"
                required
              />

              <label>Username</label>
              <input
                name="username"
                value={form.username}
                onChange={handleChange}
                placeholder="Choose a username"
                required
              />
            </>
          )}

          {!isRegister && (
            <>
              <label>Username or Email</label>
              <input
                name="identifier"
                value={form.identifier}
                onChange={handleChange}
                placeholder="Enter username or email"
                required
              />
            </>
          )}

          <label>Password</label>
          <input
            type="password"
            name="password"
            value={form.password}
            onChange={handleChange}
            placeholder="Minimum 8 characters"
            minLength={8}
            required
          />

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : isRegister
              ? "Create Account"
              : "Login"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister
            ? "Already have an account?"
            : "New to BullyNet?"}

          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError("");
            }}
          >
            {isRegister ? "Login" : "Register"}
          </button>
        </p>
      </div>
    </div>
  );
}

// SIDEBAR AND PAGE LAYOUT
function ProtectedLayout({ user, onLogout }) {
  const navigate = useNavigate();

  const handleLogout = () => {
    onLogout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <h2 className="logo">
          BullyNet<span> 2.0</span>
        </h2>

        <nav>
          <NavLink to="/dashboard" end>
            Dashboard
          </NavLink>

          <NavLink to="/risk-distribution">
            Risk Distribution
          </NavLink>

          <NavLink to="/analyzer">
            AI Analyzer
          </NavLink>

          <NavLink to="/history">
            History
          </NavLink>

          <NavLink to="/notifications">
            Notifications
          </NavLink>

          <NavLink to="/submit-report">
            Submit Report
          </NavLink>

          <NavLink to="/my-reports">
            My Reports
          </NavLink>

          <NavLink to="/profile">
            My Profile
          </NavLink>

          {user?.is_admin && (
            <>
              <NavLink to="/admin">
                Admin Panel
              </NavLink>

              <NavLink to="/reports">
                Reports
              </NavLink>

              <NavLink to="/user-activity">
                User Activity
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-bottom">
          <button onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>

      <Outlet />
    </div>
  );
}

// MAIN APPLICATION
function AppContent() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("bullynet_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [stats, setStats] = useState({
    total: 0,
    high: 0,
    medium: 0,
    low: 0,
  });

  const fetchStats = async () => {
    try {
      const data = await apiRequest("/stats/", {
        method: "GET",
      });

      setStats({
        total: data.total_messages || 0,
        high: data.high_risk || 0,
        medium: data.medium_risk || 0,
        low: data.low_risk || 0,
      });
    } catch (err) {
      console.error("STATS ERROR:", err);
    }
  };

  useEffect(() => {
    if (user) {
      fetchStats();
    }
  }, [user]);

  const handleLogin = (data) => {
    localStorage.setItem("bullynet_token", data.access_token);
    localStorage.setItem("bullynet_user", JSON.stringify(data.user));
    setUser(data.user);
  };

  const handleLogout = () => {
    localStorage.removeItem("bullynet_token");
    localStorage.removeItem("bullynet_user");

    setUser(null);

    setStats({
      total: 0,
      high: 0,
      medium: 0,
      low: 0,
    });
  };

  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <Login onLogin={handleLogin} />
          )
        }
      />

      <Route
        element={
          user ? (
            <ProtectedLayout
              user={user}
              onLogout={handleLogout}
            />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      >
        <Route
          path="/dashboard"
          element={<Dashboard user={user} stats={stats} />}
        />

        <Route
          path="/risk-distribution"
          element={<RiskDistribution stats={stats} />}
        />

        <Route
          path="/analyzer"
          element={<Analyzer onAnalysisComplete={fetchStats} />}
        />

        <Route path="/history" element={<History />} />

        <Route path="/notifications" element={<Notifications />} />

        <Route
          path="/submit-report"
          element={<SubmitReport />}
        />

        <Route
          path="/my-reports"
          element={<MyReports />}
        />

        <Route
          path="/profile"
          element={<Profile />}
        />

        <Route
          path="/admin"
          element={
            user?.is_admin ? (
              <AdminDashboard />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route
          path="/reports"
          element={
            user?.is_admin ? (
              <Reports />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />

        <Route
          path="/user-activity"
          element={
            user?.is_admin ? (
              <UserActivity />
            ) : (
              <Navigate to="/dashboard" replace />
            )
          }
        />
      </Route>

      <Route
        path="/"
        element={
          <Navigate
            to={user ? "/dashboard" : "/login"}
            replace
          />
        }
      />

      <Route
        path="*"
        element={
          <Navigate
            to={user ? "/dashboard" : "/login"}
            replace
          />
        }
      />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
