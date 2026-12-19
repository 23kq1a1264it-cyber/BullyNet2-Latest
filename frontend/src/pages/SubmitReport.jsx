
import { useState } from "react";
import { apiRequest } from "../api";

function SubmitReport() {
  const [form, setForm] = useState({
    reported_text: "",
    reason: "",
    description: "",
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const data = await apiRequest("/reports/", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setMessage(data.message || "Report submitted successfully!");

      setForm({
        reported_text: "",
        reason: "",
        description: "",
      });
    } catch (err) {
      setError(err.message || "Unable to submit report.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page-content">
      <div className="page-header">
        <h1>Report Cyberbullying</h1>
        <p>Report harmful or abusive messages to our safety team.</p>
      </div>

      <section className="panel">
        <form onSubmit={handleSubmit}>
          <label>Reported Message</label>
          <textarea
            name="reported_text"
            value={form.reported_text}
            onChange={handleChange}
            placeholder="Paste the harmful message here..."
            rows={5}
            maxLength={5000}
            required
          />

          <label>Reason for Reporting</label>
          <select
            name="reason"
            value={form.reason}
            onChange={handleChange}
            required
          >
            <option value="">Select a reason</option>
            <option value="Harassment">Harassment</option>
            <option value="Bullying">Bullying</option>
            <option value="Threats">Threats</option>
            <option value="Hate Speech">Hate Speech</option>
            <option value="Abusive Language">Abusive Language</option>
            <option value="Other">Other</option>
          </select>

          <label>Additional Details (Optional)</label>
          <textarea
            name="description"
            value={form.description}
            onChange={handleChange}
            placeholder="Provide additional information..."
            rows={3}
            maxLength={5000}
          />

          {error && <p className="auth-error">{error}</p>}

          {message && (
            <p style={{ color: "green" }}>{message}</p>
          )}

          <button type="submit" disabled={loading}>
            {loading ? "Submitting..." : "Submit Report"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default SubmitReport;
