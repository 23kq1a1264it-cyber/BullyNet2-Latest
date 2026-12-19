
import { useState, useEffect } from "react";
import { apiRequest } from "../api";

function Analyzer({ onAnalysisComplete }) {
  const [message, setMessage] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [autoStatus, setAutoStatus] = useState("Waiting for text...");
  const [error, setError] = useState("");

  // CREATE AUTOMATIC NOTIFICATION
  const createAutomaticNotification = (result, scannedMessage) => {
    const category = result.category || "Unknown";
    const riskLevel = (result.risk_level || "low").toLowerCase();

    if (category.toLowerCase() === "safe" || riskLevel === "low") {
      return;
    }

    try {
      const existing = JSON.parse(
        localStorage.getItem("bullynet_notifications") || "[]"
      );

      const notifications = Array.isArray(existing) ? existing : [];

      const alreadyExists = notifications.some(
        (item) =>
          item.source === "automatic" &&
          item.scanned_message === scannedMessage &&
          item.category === category
      );

      if (alreadyExists) return;

      const notification = {
        id: Date.now(),
        title:
          riskLevel === "high"
            ? "🚨 Automatic High Risk Alert"
            : "⚠️ Automatic Medium Risk Warning",
        message: `BullyNet AI detected ${category} content during automatic scanning. Please review it.`,
        category,
        risk_level: riskLevel,
        source: "automatic",
        scanned_message: scannedMessage,
        read: false,
        created_at: new Date().toISOString(),
      };

      localStorage.setItem(
        "bullynet_notifications",
        JSON.stringify([notification, ...notifications])
      );
    } catch (err) {
      console.error("Automatic notification error:", err);
    }
  };

  // AUTOMATIC TEXT DETECTION
  useEffect(() => {
    if (!message.trim()) {
      setAnalysis(null);
      setError("");
      setAutoStatus("Waiting for text...");
      return;
    }

    if (message.trim().length < 3) {
      setAnalysis(null);
      setAutoStatus("Enter at least 3 characters...");
      return;
    }

    setAnalysis(null);
    setError("");
    setAutoStatus("Typing detected. Waiting...");

    let cancelled = false;
    const scannedMessage = message.trim();

    const timer = setTimeout(async () => {
      if (cancelled) return;

      setAutoStatus("Automatically scanning message...");

      try {
        const data = await apiRequest("/analyzer/preview", {
          method: "POST",
          body: JSON.stringify({
            message: scannedMessage,
          }),
        });

        if (cancelled) return;

        if (!data.result) {
          throw new Error("Automatic detection result not received.");
        }

        setAnalysis(data.result);

        createAutomaticNotification(data.result, scannedMessage);

        setAutoStatus("Automatic detection completed");
      } catch (err) {
        if (cancelled) return;

        setError(err.message || "Automatic detection failed.");
        setAutoStatus("Detection failed");
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [message]);

  // MANUAL ANALYSIS - SAVES TO DATABASE
  const handleAnalyze = async (e) => {
    e.preventDefault();

    if (!message.trim()) return;

    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/analyzer/analyze", {
        method: "POST",
        body: JSON.stringify({
          message: message.trim(),
        }),
      });

      if (!data.result) {
        throw new Error("Analysis result not received.");
      }

      setAnalysis(data.result);
      setAutoStatus("Manual analysis completed and saved");

      const riskLevel = (data.result.risk_level || "low").toLowerCase();

      let title = "Safe Message Detected";
      let notificationMessage =
        "AI analysis completed. The message was classified as low risk.";

      if (riskLevel === "high") {
        title = "🚨 High Risk Alert";
        notificationMessage =
          "High-risk content detected. Please review the analyzed message carefully.";
      } else if (riskLevel === "medium") {
        title = "⚠️ Medium Risk Warning";
        notificationMessage =
          "Potentially harmful content detected. Please review the message.";
      }

      // Add repeated harassment information to notification
      if (data.result.repeated_harassment) {
        title = "🚨 Repeated Harassment Alert";

        notificationMessage =
          `${data.result.repeated_harassment_count} harmful analyses detected within 24 hours. Please review.`;
      }

      const notification = {
        id: Date.now(),
        title,
        message: notificationMessage,
        category: data.result.category || "Unknown",
        risk_level: riskLevel,
        source: "manual",
        read: false,
        created_at: new Date().toISOString(),
      };

      try {
        const existing = JSON.parse(
          localStorage.getItem("bullynet_notifications") || "[]"
        );

        const safeNotifications = Array.isArray(existing) ? existing : [];

        localStorage.setItem(
          "bullynet_notifications",
          JSON.stringify([notification, ...safeNotifications])
        );
      } catch (notificationError) {
        console.error("Notification error:", notificationError);
      }

      if (onAnalysisComplete) {
        await onAnalysisComplete();
      }
    } catch (err) {
      setError(err.message || "Analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const risk = (analysis?.risk_level || "").toLowerCase();

  const riskClass =
    risk === "high"
      ? "risk-high"
      : risk === "medium"
      ? "risk-medium"
      : "risk-low";

  const severity = (analysis?.severity_label || "").toLowerCase();

  const severityClass =
    severity === "critical" || severity === "high"
      ? "risk-high"
      : severity === "moderate"
      ? "risk-medium"
      : "risk-low";

  return (
    <main className="main-content">
      <header className="topbar">
        <div>
          <h1>AI Message Analyzer</h1>
          <p>Intelligent cyberbullying detection system</p>
        </div>
      </header>

      <section className="analyzer">
        <h2>Automatic Cyberbullying Detection</h2>

        <p>
          Type or paste a social media message.
          BullyNet AI will automatically scan it.
        </p>

        <form onSubmit={handleAnalyze}>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Start typing your social media message..."
            rows={6}
            maxLength={5000}
            required
          />

          <p className="character-count">
            {message.length}/5000 characters
          </p>

          <p className="auto-status">
            <strong>Live Detection:</strong> {autoStatus}
          </p>

          <button type="submit" disabled={loading || !message.trim()}>
            {loading ? "Saving Analysis..." : "Analyze & Save Report"}
          </button>
        </form>

        {error && (
          <div className="analysis-result">
            <h3>Analysis Error</h3>
            <p className="auth-error">{error}</p>
          </div>
        )}

        {loading && (
          <div className="analysis-result">
            <h3>Saving Analysis</h3>
            <p>Please wait...</p>
          </div>
        )}

        {analysis && (
          <div className="analysis-result">
            <h3>AI Detection Report</h3>

            {/* BASIC DETECTION RESULTS */}

            <div className="result-item">
              <span>Detection Category</span>
              <strong>{analysis.category || "Unknown"}</strong>
            </div>

            <div className="result-item">
              <span>Risk Level</span>
              <strong className={riskClass}>
                {analysis.risk_level || "Unknown"}
              </strong>
            </div>

            <div className="result-item">
              <span>Risk Score</span>
              <strong>
                {analysis.risk_score ?? "N/A"}
                {analysis.risk_score != null ? "%" : ""}
              </strong>
            </div>

            <div className="result-item">
              <span>Model Score</span>
              <strong>
                {analysis.confidence ?? "N/A"}
                {analysis.confidence != null ? "%" : ""}
              </strong>
            </div>

            {/* SEVERITY ANALYSIS */}

            <div className="result-explanation">
              <h4>⚠️ Severity Analysis</h4>

              <div className="result-item">
                <span>Severity Level</span>
                <strong className={severityClass}>
                  {analysis.severity_label || "Not Available"}
                </strong>
              </div>

              <div className="result-item">
                <span>Severity Score</span>
                <strong>
                  {analysis.severity_score ?? "N/A"}
                  {analysis.severity_score != null ? "%" : ""}
                </strong>
              </div>

              <h4>Detection Reasons</h4>

              {Array.isArray(analysis.severity_reasons) &&
              analysis.severity_reasons.length > 0 ? (
                <ul>
                  {analysis.severity_reasons.map((reason, index) => (
                    <li key={index}>{reason}</li>
                  ))}
                </ul>
              ) : (
                <p>No severity reasons available.</p>
              )}
            </div>

            {/* REPEATED HARASSMENT ALERT */}

            {analysis.repeated_harassment && (
              <div className="result-explanation">
                <h4>🚨 Repeated Harassment Detected</h4>

                <div className="result-item">
                  <span>Detection Status</span>
                  <strong className="risk-high">
                    Repeated Pattern Found
                  </strong>
                </div>

                <div className="result-item">
                  <span>Harmful Analyses</span>
                  <strong>
                    {analysis.repeated_harassment_count ?? 0}
                  </strong>
                </div>

                <div className="result-item">
                  <span>Detection Period</span>
                  <strong>
                    Last {analysis.repeated_harassment_window_hours ?? 24} Hours
                  </strong>
                </div>

                <p>
                  Repeated harmful content was found in this account's
                  analysis history. Human review is recommended.
                </p>
              </div>
            )}

            {/* AI EXPLANATION */}

            <div className="result-explanation">
              <h4>AI Explanation</h4>
              <p>
                {analysis.explanation || "No explanation available."}
              </p>
            </div>

            {/* SAFETY RECOMMENDATION */}

            <div className="result-explanation">
              <h4>🛡️ Safety Recommendation</h4>
              <p>
                {analysis.recommendation ||
                  "Review this message carefully and seek help if needed."}
              </p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

export default Analyzer;
