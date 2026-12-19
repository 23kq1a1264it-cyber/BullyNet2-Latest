
function RiskDistribution({ stats }) {
  const high = Number(stats?.high || 0);
  const medium = Number(stats?.medium || 0);
  const low = Number(stats?.low || 0);

  const total = high + medium + low;

  const highPercent = total ? (high / total) * 100 : 0;
  const mediumPercent = total ? (medium / total) * 100 : 0;
  const lowPercent = total ? (low / total) * 100 : 0;
  return (
    <main className="main-content">
      <header className="topbar">
        <div>
          <h1>Risk Distribution</h1>
          <p>Cyberbullying risk analysis overview</p>
        </div>
      </header>

      <section className="analyzer chart-section">
        <h2>Risk Overview</h2>

        {total > 0 ? (
          <div
            style={{
              width: "240px",
              height: "240px",
              borderRadius: "50%",
              margin: "35px auto",
              background: `conic-gradient(
                #ff5b6e 0% ${highPercent}%,
                #ffbd4a ${highPercent}% ${highPercent + mediumPercent}%,
                #31d6a0 ${highPercent + mediumPercent}% 100%
              )`,
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "145px",
                height: "145px",
                borderRadius: "50%",
                background: "#171717",
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                textAlign: "center",
                padding: 0,
                boxSizing: "border-box",
              }}
            >
              <h1
                style={{
                  margin: "0 0 6px",
                  padding: 0,
                  color: "#ffffff",
                  fontSize: "36px",
                  lineHeight: 1,
                }}
              >
                {total}
              </h1>

              <span
                style={{
                  color: "#ffffff",
                  fontSize: "12px",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                }}
              >
                Total Messages
              </span>
            </div>
          </div>
        ) : (
          <p>No analysis data available yet.</p>
        )}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            marginTop: "20px",
          }}
        >
          <p style={{ color: "#ff5b6e", margin: 0 }}>
            ● High Risk: {high}
          </p>

          <p style={{ color: "#ffbd4a", margin: 0 }}>
            ● Medium Risk: {medium}
          </p>

          <p style={{ color: "#31d6a0", margin: 0 }}>
            ● Low Risk: {low}
          </p>
        </div>
      </section>
    </main>
  );
}

export default RiskDistribution;
