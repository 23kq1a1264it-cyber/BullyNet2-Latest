
import { useEffect, useState } from "react";
import { apiRequest } from "../api";

export default function UserActivity() {
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const fetchActivity = async () => {
    try {
      setLoading(true);
      const data = await apiRequest("/admin/activity");
      setActivity(data.activity || []);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load user activity");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivity();
  }, []);

  const filteredActivity = activity.filter((user) => {
    const search = searchTerm.toLowerCase().trim();

    return (
      String(user.user_id).includes(search) ||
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

  const totalMessages = activity.reduce(
    (sum, user) => sum + user.message_count, 0
  );

  const totalDetections = activity.reduce(
    (sum, user) => sum + user.cyberbullying_detections, 0
  );

  const totalReports = activity.reduce(
    (sum, user) => sum + user.report_count, 0
  );

  return (
    <div style={{
      minHeight: "100vh",
      padding: "30px",
      color: "white",
      background: "linear-gradient(135deg, #061b49, #0879c9)",
    }}>

      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "15px",
      }}>
        <div>
          <h1>User Activity Monitoring</h1>
          <p>Monitor user analysis, cyberbullying detections and reports.</p>
        </div>

        <button
          onClick={fetchActivity}
          style={{
            padding: "11px 18px",
            border: "none",
            borderRadius: "8px",
            background: "#00d4ff",
            color: "#061b49",
            fontWeight: "bold",
            cursor: "pointer",
          }}
        >
          ↻ Refresh Activity
        </button>
      </div>

      {/* SUMMARY CARDS */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
        gap: "18px",
        margin: "28px 0",
      }}>
        <div style={cardStyle}>
          <h3>Total Users</h3>
          <h1>{activity.length}</h1>
        </div>

        <div style={cardStyle}>
          <h3>Messages Analysed</h3>
          <h1>{totalMessages}</h1>
        </div>

        <div style={cardStyle}>
          <h3>Cyberbullying Detections</h3>
          <h1>{totalDetections}</h1>
        </div>

        <div style={cardStyle}>
          <h3>Reports Submitted</h3>
          <h1>{totalReports}</h1>
        </div>
      </div>

      {/* USER ACTIVITY TABLE */}
      <section style={cardStyle}>
        <h2>User Activity Details</h2>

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

        {loading && <p>Loading user activity...</p>}

        {error && (
          <p style={{ color: "#ffb3b3" }}>{error}</p>
        )}

        {!loading && !error && (
          <>
            <p>
              Showing {filteredActivity.length} of {activity.length} users
            </p>

            <div style={{ overflowX: "auto" }}>
              <table style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
                minWidth: "850px",
              }}>
                <thead>
                  <tr>
                    {[
                      "User ID",
                      "Full Name",
                      "Username",
                      "Messages",
                      "Detections",
                      "Reports",
                      "Last Activity",
                      "Status",
                    ].map((heading) => (
                      <th key={heading} style={{
                        padding: "13px",
                        borderBottom: "1px solid #ffffff55",
                      }}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredActivity.map((user) => (
                    <tr key={user.user_id}>
                      <td style={{ padding: "13px" }}>
                        {user.user_id}
                      </td>

                      <td style={{ padding: "13px" }}>
                        {user.full_name}
                      </td>

                      <td style={{ padding: "13px" }}>
                        {user.username}
                      </td>

                      <td style={{ padding: "13px" }}>
                        {user.message_count}
                      </td>

                      <td style={{
                        padding: "13px",
                        color: user.cyberbullying_detections > 0
                          ? "#ff7777" : "white",
                        fontWeight: "bold",
                      }}>
                        {user.cyberbullying_detections}
                      </td>

                      <td style={{ padding: "13px" }}>
                        {user.report_count}
                      </td>

                      <td style={{ padding: "13px" }}>
                        {user.last_activity
                          ? new Date(user.last_activity).toLocaleString()
                          : "No activity"}
                      </td>

                      <td style={{
                        padding: "13px",
                        color: user.is_blocked ? "#ff7777" : "#86efac",
                        fontWeight: "bold",
                      }}>
                        {user.is_blocked ? "Blocked" : "Active"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredActivity.length === 0 && (
                <p style={{
                  textAlign: "center",
                  padding: "20px",
                }}>
                  No user activity found.
                </p>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
