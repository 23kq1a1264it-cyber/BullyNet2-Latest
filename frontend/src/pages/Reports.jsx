
import { useEffect, useState } from "react";
import { apiRequest } from "../api";

export default function Reports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState("All");
  const [actionLoading, setActionLoading] = useState(null);

  const fetchReports = async () => {
    try {
      const data = await apiRequest("/reports/admin");
      setReports(data.reports || []);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const updateStatus = async (report, status) => {
    setActionLoading(report.id);
    setError("");
    setSuccess("");

    try {
      const result = await apiRequest(
        `/reports/admin/${report.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            admin_note: report.admin_note || "",
          }),
        }
      );

      setReports(previous =>
        previous.map(item =>
          item.id === report.id
            ? {
                ...item,
                status: result.status,
                admin_note: result.admin_note,
                reviewed_at:
                  status === "Resolved"
                    ? new Date().toISOString()
                    : null,
              }
            : item
        )
      );

      setSuccess(result.message);
    } catch (err) {
      setError(err.message || "Unable to update report");
    } finally {
      setActionLoading(null);
    }
  };

  const filteredReports = reports.filter(report =>
    filter === "All" ? true : report.status === filter
  );

  const cardStyle = {
    background: "rgba(255,255,255,0.12)",
    border: "1px solid rgba(255,255,255,0.2)",
    borderRadius: "14px",
    padding: "20px",
    color: "white",
  };

  const buttonStyle = {
    padding: "9px 13px",
    border: "none",
    borderRadius: "8px",
    fontWeight: "bold",
    cursor: "pointer",
  };

  return (
    <div style={{
      minHeight: "100vh",
      padding: "30px",
      color: "white",
      background: "linear-gradient(135deg, #061b49, #0879c9)",
    }}>
      <h1>Reports Management</h1>
      <p>Review and manage cyberbullying reports.</p>

      {/* STATISTICS */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
        gap: "16px",
        margin: "28px 0",
      }}>
        {[
          ["Total Reports", reports.length],
          ["Pending", reports.filter(r => r.status === "Pending").length],
          ["Reviewing", reports.filter(r => r.status === "Reviewing").length],
          ["Resolved", reports.filter(r => r.status === "Resolved").length],
        ].map(([label, value]) => (
          <div key={label} style={cardStyle}>
            <h3>{label}</h3>
            <h1>{value}</h1>
          </div>
        ))}
      </div>

      <section style={cardStyle}>
        <h2>Submitted Reports</h2>

        {error && <p style={{ color: "#ffb3b3" }}>{error}</p>}
        {success && <p style={{ color: "#9cffb1" }}>{success}</p>}

        <div style={{
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
          margin: "18px 0",
        }}>
          {["All", "Pending", "Reviewing", "Resolved"].map(status => (
            <button
              key={status}
              onClick={() => setFilter(status)}
              style={{
                ...buttonStyle,
                background: filter === status ? "#00d4ff" : "#ffffff22",
                color: filter === status ? "#061b49" : "white",
              }}
            >
              {status}
            </button>
          ))}
        </div>

        {loading ? (
          <p>Loading reports...</p>
        ) : filteredReports.length === 0 ? (
          <p>No reports found.</p>
        ) : (
          <div style={{ display: "grid", gap: "16px" }}>
            {filteredReports.map(report => (
              <div
                key={report.id}
                style={{
                  background: "#ffffff12",
                  border: "1px solid #ffffff30",
                  borderRadius: "12px",
                  padding: "18px",
                }}
              >
                <h3>Report #{report.id}</h3>

                <p><b>User ID:</b> {report.user_id}</p>
                <p><b>Reason:</b> {report.reason}</p>

                <p><b>Reported Text:</b></p>
                <p style={{
                  background: "#00000030",
                  padding: "12px",
                  borderRadius: "8px",
                  overflowWrap: "anywhere",
                }}>
                  {report.reported_text}
                </p>

                <p><b>Description:</b> {report.description || "None"}</p>
                <p><b>Status:</b> {report.status}</p>

                <p>
                  <b>Submitted:</b>{" "}
                  {report.created_at
                    ? new Date(report.created_at).toLocaleString()
                    : "N/A"}
                </p>

                <label><b>Admin Note:</b></label>
                <textarea
                  value={report.admin_note || ""}
                  onChange={e => {
                    const value = e.target.value;
                    setReports(previous =>
                      previous.map(item =>
                        item.id === report.id
                          ? { ...item, admin_note: value }
                          : item
                      )
                    );
                  }}
                  placeholder="Add review notes..."
                  rows="2"
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "10px",
                    marginTop: "8px",
                    borderRadius: "8px",
                  }}
                />

                <div style={{
                  display: "flex",
                  gap: "10px",
                  flexWrap: "wrap",
                  marginTop: "14px",
                }}>
                  {["Pending", "Reviewing", "Resolved"].map(status => (
                    <button
                      key={status}
                      disabled={actionLoading === report.id}
                      onClick={() => updateStatus(report, status)}
                      style={{
                        ...buttonStyle,
                        background:
                          report.status === status
                            ? "#00d4ff"
                            : "#ffffff22",
                        color:
                          report.status === status
                            ? "#061b49"
                            : "white",
                        opacity:
                          actionLoading === report.id ? 0.6 : 1,
                      }}
                    >
                      {actionLoading === report.id
                        ? "Please wait..."
                        : status}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
