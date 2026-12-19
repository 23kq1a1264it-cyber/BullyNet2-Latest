
function Dashboard({ user, stats }) {
  return (
    <main className="main-content" id="dashboard">
      <header className="topbar">
        <div>
          <h1>Dashboard</h1>
          <p>
            Welcome, {user?.full_name || "User"}
          </p>
        </div>

        <div className="profile">
          {user?.full_name?.charAt(0).toUpperCase() || "U"}
        </div>
      </header>

      <section className="welcome">
        <div>
          <h2>AI-Powered Cyberbullying Detection</h2>
          <p>
            Protect your digital space with intelligent AI analysis.
          </p>
        </div>
        <span>ACCOUNT ACTIVE</span>
      </section>

      <section className="stats">
        <div className="stat-card">
          <p>Total Messages</p>
          <h2>{stats?.total || 0}</h2>
        </div>

        <div className="stat-card">
          <p>High Risk</p>
          <h2 className="danger">{stats?.high || 0}</h2>
        </div>

        <div className="stat-card">
          <p>Medium Risk</p>
          <h2 className="warning">{stats?.medium || 0}</h2>
        </div>

        <div className="stat-card">
          <p>Low Risk</p>
          <h2 className="success">{stats?.low || 0}</h2>
        </div>
      </section>
    </main>
  );
}

export default Dashboard;
