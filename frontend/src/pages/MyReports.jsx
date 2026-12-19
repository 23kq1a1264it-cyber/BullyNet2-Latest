import { useEffect, useState } from "react";
import { apiRequest } from "../api";

function MyReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    try {
      const data = await apiRequest("/reports/my");
      setReports(data.reports || []);
    } catch (err) {
      setError(err.message || "Unable to load reports");
    } finally {
      setLoading(false);
    }
  };

  const getStatusClass = (status) => {
    return status?.toLowerCase() || "pending";
  };

  if (loading) return <div className="page-container">Loading reports...</div>;

  return (
    <div className="page-container">
      <h1>My Reports</h1>
      <p>Track the reports you have submitted.</p>

      {error && <p>{error}</p>}

      {!error && reports.length === 0 && (
        <p>You haven't submitted any reports yet.</p>
      )}

      <div className="reports-list">
        {reports.map((report) => (
          <div className="report-card" key={report.id}>
            <h3>Report #{report.id}</h3>
            <p><strong>Reason:</strong> {report.reason}</p>
            <p><strong>Reported Message:</strong> {report.reported_text}</p>
            <p><strong>Description:</strong> {report.description || "No description"}</p>
            <p>
              <strong>Status:</strong>{" "}
              <span className={`status ${getStatusClass(report.status)}`}>
                {report.status}
              </span>
            </p>
            <p>
              <strong>Submitted:</strong>{" "}
              {report.created_at
                ? new Date(report.created_at).toLocaleString()
                : "N/A"}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default MyReports;