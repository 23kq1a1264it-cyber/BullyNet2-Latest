
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";

function History() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const fetchHistory = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/history/", {
        method: "GET",
      });

      setHistory(data.history || []);
    } catch (err) {
      setError(err.message || "Unable to load history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const high = history.filter(
    (item) => item.risk_level?.toLowerCase() === "high"
  ).length;

  const medium = history.filter(
    (item) => item.risk_level?.toLowerCase() === "medium"
  ).length;

  const low = history.filter(
    (item) => item.risk_level?.toLowerCase() === "low"
  ).length;

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      const matchesSearch =
        (item.message || "")
          .toLowerCase()
          .includes(search.toLowerCase()) ||
        (item.category || "")
          .toLowerCase()
          .includes(search.toLowerCase());

      const matchesFilter =
        filter === "all" ||
        item.risk_level?.toLowerCase() === filter;

      return matchesSearch && matchesFilter;
    });
  }, [history, search, filter]);

  const getRiskClass = (risk) => {
    const value = (risk || "").toLowerCase();

    if (value === "high") return "risk-high";
    if (value === "medium") return "risk-medium";
    return "risk-low";
  };

  return (
    <main className="main-content">
      <header className="topbar">
        <div>
          <h1>Analysis History</h1>
          <p>Track and review your AI-powered detection reports.</p>
        </div>

        <button onClick={fetchHistory} disabled={loading}>
          {loading ? "Loading..." : "Refresh History"}
        </button>
      </header>

      <section className="stats">
        <div className="stat-card">
          <p>Total Reports</p>
          <h2>{history.length}</h2>
        </div>

        <div className="stat-card">
          <p>High Risk</p>
          <h2 className="risk-high">{high}</h2>
        </div>

        <div className="stat-card">
          <p>Medium Risk</p>
          <h2 className="risk-medium">{medium}</h2>
        </div>

        <div className="stat-card">
          <p>Low Risk</p>
          <h2 className="risk-low">{low}</h2>
        </div>
      </section>

      <section className="analyzer">
        <h2>Previous Analysis Reports</h2>

        <div className="history-controls">
          <input
            type="search"
            placeholder="Search messages or categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All Risk Levels</option>
            <option value="high">High Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="low">Low Risk</option>
          </select>
        </div>

        {loading && <p>Loading analysis reports...</p>}

        {error && (
          <div className="analysis-result">
            <h3>History Error</h3>
            <p className="auth-error">{error}</p>
            <button onClick={fetchHistory}>Try Again</button>
          </div>
        )}

        {!loading && !error && filteredHistory.length === 0 && (
          <div className="analysis-result">
            <h3>No Reports Found</h3>
            <p>
              {history.length === 0
                ? "Analyze your first message to create a report."
                : "Try another search term or risk filter."}
            </p>
          </div>
        )}

        {!loading && !error && filteredHistory.map((item) => (
          <article className="analysis-result history-card" key={item.id}>
            <div className="history-heading">
              <h3>Analysis Report #{item.id}</h3>
              <span className={getRiskClass(item.risk_level)}>
                {(item.risk_level || "Unknown").toUpperCase()}
              </span>
            </div>

            <div className="history-message">
              <strong>Analyzed Message</strong>
              <p>{item.message || "No message available"}</p>
            </div>

            <div className="history-details">
              <p>
                <strong>Category:</strong> {item.category || "Unknown"}
              </p>

              <p>
                <strong>Risk Score:</strong>{" "}
                {item.risk_score != null
                  ? `${Number(item.risk_score).toFixed(2)}%`
                  : "N/A"}
              </p>
            </div>

            <small>
              {item.created_at
                ? new Date(item.created_at).toLocaleString()
                : "Date not available"}
            </small>
          </article>
        ))}
      </section>
    </main>
  );
}

export default History;
