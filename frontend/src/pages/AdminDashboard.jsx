
import { useEffect, useState } from "react";
import { apiRequest } from "../api";

export default function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [error, setError] = useState("");
  const [analyticsError, setAnalyticsError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [actionLoading, setActionLoading] = useState(null);
  const [success, setSuccess] = useState("");

  const fetchUsers = async () => {
    try {
      const data = await apiRequest("/admin/users");
      setUsers(data.users || []);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load users");
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const data = await apiRequest("/admin/analytics");
      setAnalytics(data);
      setAnalyticsError("");
    } catch (err) {
      setAnalyticsError(err.message || "Unable to load analytics");
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const refreshDashboard = () => {
    setLoading(true);
    setAnalyticsLoading(true);
    fetchUsers();
    fetchAnalytics();
  };

  useEffect(() => {
    fetchUsers();
    fetchAnalytics();
  }, []);

  const handleBlockToggle = async (user) => {
    const nextBlockedStatus = !user.is_blocked;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextBlockedStatus ? "block" : "unblock"
      } ${user.full_name}?`
    );

    if (!confirmed) return;

    setActionLoading(user.id);
    setSuccess("");
    setError("");

    try {
      const result = await apiRequest(
        `/admin/users/${user.id}/block`,
        {
          method: "PATCH",
          body: JSON.stringify({
            is_blocked: nextBlockedStatus,
          }),
        }
      );

      setUsers((previousUsers) =>
        previousUsers.map((item) =>
          item.id === user.id
            ? { ...item, is_blocked: nextBlockedStatus }
            : item
        )
      );

      setSelectedUser((previousUser) =>
        previousUser?.id === user.id
          ? { ...previousUser, is_blocked: nextBlockedStatus }
          : previousUser
      );

      setSuccess(result.message || "User status updated.");
    } catch (err) {
      setError(err.message || "Unable to update user status");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteUser = async (user) => {
    const confirmed = window.confirm(
      `WARNING!\n\nAre you sure you want to permanently delete ${user.full_name}?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    setActionLoading(user.id);
    setSuccess("");
    setError("");

    try {
      const result = await apiRequest(
        `/admin/users/${user.id}`,
        { method: "DELETE" }
      );

      setUsers((previousUsers) =>
        previousUsers.filter((item) => item.id !== user.id)
      );

      setSelectedUser((previousUser) =>
        previousUser?.id === user.id ? null : previousUser
      );

      setSuccess(result.message || "User deleted successfully.");
    } catch (err) {
      setError(err.message || "Unable to delete user");
    } finally {
      setActionLoading(null);
    }
  };

  const filteredUsers = users.filter((user) => {
    const search = searchTerm.toLowerCase().trim();

    return (
      String(user.id).includes(search) ||
      (user.full_name || "").toLowerCase().includes(search) ||
      (user.username || "").toLowerCase().includes(search) ||
      (user.email || "").toLowerCase().includes(search)
    );
  });

  const cardStyle = {
    background: "rgba(255,255,255,0.12)",
    border: "1px solid rgba(255,255,255,0.2)",
    borderRadius: "16px",
    padding: "22px",
    color: "white",
  };

  const buttonStyle = {
    border: "none",
    padding: "9px 14px",
    borderRadius: "8px",
    cursor: "pointer",
    fontWeight: "bold",
  };

  const StatCard = ({ title, value, subtitle }) => (
    <div style={cardStyle}>
      <p style={{ opacity: 0.8, margin: 0 }}>{title}</p>
      <h1 style={{ fontSize: "32px", margin: "12px 0" }}>
        {value ?? 0}
      </h1>
      {subtitle && <small style={{ opacity: 0.7 }}>{subtitle}</small>}
    </div>
  );

  const DistributionBar = ({ label, value, total, color }) => {
    const percentage = total > 0
      ? Math.round((Number(value || 0) / total) * 100)
      : 0;

    return (
      <div style={{ marginBottom: "18px" }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "7px",
        }}>
          <span>{label}</span>
          <strong>{value || 0} ({percentage}%)</strong>
        </div>
        <div style={{
          height: "10px",
          background: "rgba(255,255,255,0.15)",
          borderRadius: "20px",
          overflow: "hidden",
        }}>
          <div style={{
            width: `${percentage}%`,
            height: "100%",
            background: color,
            borderRadius: "20px",
          }} />
        </div>
      </div>
    );
  };

  const messageStats = analytics?.messages || {};
  const reportStats = analytics?.reports || {};
  const userStats = analytics?.users || {};

  const riskDistribution = messageStats.risk_distribution || {};
  const categoryDistribution = messageStats.category_distribution || {};
  const recentActivity = analytics?.recent_activity || [];

  const totalMessages = Number(messageStats.total || 0);
  const totalReports = Number(reportStats.total || 0);

  return (
    <div style={{
      minHeight: "100vh",
      padding: "30px",
      color: "white",
      background: "linear-gradient(135deg, #061b49, #0879c9)",
    }}>

      {/* HEADER */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "15px",
      }}>
        <div>
          <h1>Admin Dashboard</h1>
          <p>Manage BullyNet 2.0 users and platform activity.</p>
        </div>

        <button
          onClick={refreshDashboard}
          style={{
            ...buttonStyle,
            background: "#00d4ff",
            color: "#061b49",
          }}
        >
          ↻ Refresh Dashboard
        </button>
      </div>

      {/* USER STATISTICS */}
      <h2 style={{ marginTop: "30px" }}>User Statistics</h2>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
        gap: "18px",
        margin: "20px 0 30px",
      }}>
        <StatCard title="Total Users" value={users.length} />
        <StatCard
          title="Admin Accounts"
          value={users.filter(user => user.is_admin).length}
        />
        <StatCard
          title="Regular Users"
          value={users.filter(user => !user.is_admin).length}
        />
        <StatCard
          title="Blocked Users"
          value={users.filter(user => user.is_blocked).length}
        />
      </div>

      {/* AI ANALYTICS */}
      <h2>AI Detection Analytics</h2>

      {analyticsLoading && <p>Loading AI analytics...</p>}
      {analyticsError && (
        <p style={{ color: "#ffb3b3" }}>{analyticsError}</p>
      )}

      {!analyticsLoading && analytics && (
        <>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "18px",
            margin: "20px 0",
          }}>
            <StatCard title="Total Messages Analysed" value={totalMessages} />
            <StatCard
              title="Cyberbullying Detections"
              value={messageStats.cyberbullying_detections || 0}
            />
            <StatCard title="Total Reports" value={totalReports} />
            <StatCard
              title="Pending Reports"
              value={reportStats.pending || 0}
            />
          </div>

          {/* RISK DISTRIBUTION */}
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "20px",
            marginBottom: "25px",
          }}>
            <section style={cardStyle}>
              <h2>Risk Distribution</h2>
              <DistributionBar
                label="High Risk"
                value={riskDistribution.High || 0}
                total={totalMessages}
                color="#ef4444"
              />
              <DistributionBar
                label="Medium Risk"
                value={riskDistribution.Medium || 0}
                total={totalMessages}
                color="#f59e0b"
              />
              <DistributionBar
                label="Low Risk"
                value={riskDistribution.Low || 0}
                total={totalMessages}
                color="#22c55e"
              />
            </section>

            {/* CATEGORY DISTRIBUTION */}
            <section style={cardStyle}>
              <h2>Detection Categories</h2>
              {["Safe", "Offensive", "Cyberbullying", "Severe Cyberbullying"].map(
                (category) => (
                  <DistributionBar
                    key={category}
                    label={category}
                    value={categoryDistribution[category] || 0}
                    total={totalMessages}
                    color={
                      category === "Safe" ? "#22c55e" :
                      category === "Offensive" ? "#f59e0b" :
                      category === "Cyberbullying" ? "#f97316" : "#ef4444"
                    }
                  />
                )
              )}
            </section>
          </div>

          {/* REPORT STATISTICS */}
          <section style={{ ...cardStyle, marginBottom: "25px" }}>
            <h2>Report Management Statistics</h2>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: "15px",
            }}>
              <StatCard title="All Reports" value={reportStats.total} />
              <StatCard title="Pending" value={reportStats.pending} />
              <StatCard title="Reviewing" value={reportStats.reviewing} />
              <StatCard title="Resolved" value={reportStats.resolved} />
            </div>
          </section>

          {/* RECENT ACTIVITY */}
          <section style={{ ...cardStyle, marginBottom: "30px" }}>
            <h2>Recent Platform Activity</h2>

            {recentActivity.length === 0 ? (
              <p>No recent activity available.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                }}>
                  <thead>
                    <tr>
                      {["Activity", "Details", "Date"].map(item => (
                        <th key={item} style={{
                          padding: "12px",
                          borderBottom: "1px solid #ffffff55",
                        }}>
                          {item}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {recentActivity.map((item, index) => (
                      <tr key={item.id || index}>
                        <td style={{ padding: "12px" }}>
                          {item.type || item.activity || "Activity"}
                        </td>
                        <td style={{ padding: "12px" }}>
                          {item.description ||
                            item.message ||
                            item.reported_text ||
                            item.status ||
                            "Platform activity"}
                        </td>
                        <td style={{ padding: "12px" }}>
                          {item.created_at
                            ? new Date(item.created_at).toLocaleString()
                            : "Not available"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* USER MANAGEMENT */}
      <section style={cardStyle}>
        <h2>User Management</h2>

        {loading && <p>Loading users...</p>}
        {error && <p style={{ color: "#ffb3b3" }}>{error}</p>}
        {success && <p style={{ color: "#9cffb1" }}>{success}</p>}

        {!loading && (
          <>
            <input
              type="text"
              placeholder="Search by name, username, email or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: "100%",
                padding: "13px",
                margin: "15px 0",
                borderRadius: "10px",
                border: "1px solid #ffffff55",
                background: "rgba(255,255,255,0.12)",
                color: "white",
                boxSizing: "border-box",
              }}
            />

            <p>Showing {filteredUsers.length} of {users.length} users</p>

            <div style={{ overflowX: "auto" }}>
              <table style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
              }}>
                <thead>
                  <tr>
                    {[
                      "ID", "Full Name", "Username", "Email",
                      "Role", "Status", "Action",
                    ].map(item => (
                      <th key={item} style={{
                        padding: "14px",
                        borderBottom: "1px solid #ffffff55",
                      }}>
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredUsers.map(user => (
                    <tr key={user.id}>
                      <td style={{ padding: "14px" }}>{user.id}</td>
                      <td style={{ padding: "14px" }}>{user.full_name}</td>
                      <td style={{ padding: "14px" }}>{user.username}</td>
                      <td style={{ padding: "14px" }}>{user.email}</td>
                      <td style={{ padding: "14px" }}>
                        {user.is_admin ? "Admin" : "User"}
                      </td>
                      <td style={{ padding: "14px" }}>
                        {user.is_blocked ? "Blocked" : "Active"}
                      </td>
                      <td style={{ padding: "14px" }}>
                        <div style={{
                          display: "flex",
                          gap: "8px",
                          flexWrap: "wrap",
                        }}>
                          <button
                            onClick={() => setSelectedUser(user)}
                            style={{
                              ...buttonStyle,
                              background: "#00d4ff",
                              color: "#061b49",
                            }}
                          >
                            View
                          </button>

                          {!user.is_admin && (
                            <>
                              <button
                                disabled={actionLoading === user.id}
                                onClick={() => handleBlockToggle(user)}
                                style={{
                                  ...buttonStyle,
                                  background: user.is_blocked
                                    ? "#16a34a" : "#dc2626",
                                  color: "white",
                                  opacity: actionLoading === user.id ? 0.6 : 1,
                                }}
                              >
                                {actionLoading === user.id
                                  ? "Please wait..."
                                  : user.is_blocked ? "Unblock" : "Block"}
                              </button>

                              <button
                                disabled={actionLoading === user.id}
                                onClick={() => handleDeleteUser(user)}
                                style={{
                                  ...buttonStyle,
                                  background: "#991b1b",
                                  color: "white",
                                  opacity: actionLoading === user.id ? 0.6 : 1,
                                }}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredUsers.length === 0 && (
                <p style={{ textAlign: "center", padding: "20px" }}>
                  No matching users found.
                </p>
              )}
            </div>
          </>
        )}
      </section>

      {/* USER DETAILS POPUP */}
      {selectedUser && (
        <div
          onClick={() => setSelectedUser(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              ...cardStyle,
              background: "#092d61",
              width: "100%",
              maxWidth: "430px",
            }}
          >
            <h2>User Details</h2>
            <p><b>ID:</b> {selectedUser.id}</p>
            <p><b>Name:</b> {selectedUser.full_name}</p>
            <p><b>Username:</b> {selectedUser.username}</p>
            <p><b>Email:</b> {selectedUser.email}</p>
            <p><b>Role:</b> {selectedUser.is_admin ? "Admin" : "User"}</p>
            <p><b>Status:</b> {selectedUser.is_blocked ? "Blocked" : "Active"}</p>
            <p>
              <b>Joined:</b>{" "}
              {selectedUser.created_at
                ? new Date(selectedUser.created_at).toLocaleString()
                : "Not available"}
            </p>

            <button
              onClick={() => setSelectedUser(null)}
              style={{
                ...buttonStyle,
                width: "100%",
                background: "#00d4ff",
                color: "#061b49",
                marginTop: "12px",
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
