
import { useEffect, useState } from "react";

const STORAGE_KEY = "bullynet_notifications";

function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState("All");

  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("Newest");

  const loadNotifications = () => {
    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "[]"
      );

      setNotifications(Array.isArray(saved) ? saved : []);
    } catch {
      setNotifications([]);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    loadNotifications();

    const handleStorageChange = (event) => {
      if (event.key === STORAGE_KEY) {
        loadNotifications();
      }
    };

    window.addEventListener("storage", handleStorageChange);

    const syncTimer = setInterval(() => {
      try {
        const saved = JSON.parse(
          localStorage.getItem(STORAGE_KEY) || "[]"
        );

        if (Array.isArray(saved)) {
          setNotifications((previous) =>
            JSON.stringify(previous) !== JSON.stringify(saved)
              ? saved
              : previous
          );
        }
      } catch (error) {
        console.error("Notification sync error:", error);
      }
    }, 1000);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      clearInterval(syncTimer);
    };
  }, []);

  useEffect(() => {
    if (loaded) {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(notifications)
      );
    }
  }, [notifications, loaded]);

  const unreadCount = notifications.filter(
    (item) => !item.read
  ).length;

  const markAllRead = () => {
    setNotifications((previous) =>
      previous.map((item) => ({ ...item, read: true }))
    );
  };

  const clearAll = () => {
    if (window.confirm("Clear all notifications?")) {
      setNotifications([]);
    }
  };

  const markRead = (id) => {
    setNotifications((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, read: true } : item
      )
    );
  };

  const getRiskClass = (item) => {
    const category = (item.category || "").toLowerCase();
    const risk = (item.risk_level || "").toLowerCase();

    if (category.includes("severe")) return "risk-high";
    if (category.includes("cyberbullying")) return "risk-high";
    if (category.includes("offensive")) return "risk-medium";

    if (risk === "high") return "risk-high";
    if (risk === "medium") return "risk-medium";

    return "risk-low";
  };

  // ADVANCED SEARCH AND FILTERS
  const filteredNotifications = notifications
    .filter((item) => {
      if (filter === "Unread" && item.read) return false;
      if (filter === "Read" && !item.read) return false;

      const searchText = search.trim().toLowerCase();

      const matchesSearch =
        !searchText ||
        (item.title || "").toLowerCase().includes(searchText) ||
        (item.message || "").toLowerCase().includes(searchText) ||
        (item.category || "").toLowerCase().includes(searchText) ||
        (item.risk_level || "").toLowerCase().includes(searchText);

      if (!matchesSearch) return false;

      const risk = (item.risk_level || "").toLowerCase();

      if (
        riskFilter !== "All" &&
        risk !== riskFilter.toLowerCase()
      ) {
        return false;
      }

      if (
        categoryFilter !== "All" &&
        (item.category || "").toLowerCase() !==
          categoryFilter.toLowerCase()
      ) {
        return false;
      }

      return true;
    })
    .sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();

      return sortOrder === "Newest"
        ? dateB - dateA
        : dateA - dateB;
    });

  const resetFilters = () => {
    setSearch("");
    setFilter("All");
    setRiskFilter("All");
    setCategoryFilter("All");
    setSortOrder("Newest");
  };

  return (
    <main className="main-content">
      <header className="topbar">
        <div>
          <h1>Notifications</h1>
          <p>AI-powered cyber safety alerts and updates.</p>
        </div>
      </header>

      <section className="stats">
        <div className="stat-card">
          <p>Total Notifications</p>
          <h2>{notifications.length}</h2>
        </div>

        <div className="stat-card">
          <p>Unread Notifications</p>
          <h2 className="risk-high">{unreadCount}</h2>
        </div>
      </section>

      <section className="analyzer notification-section">
        <div className="notification-heading">
          <h2>Cyber Safety Alert Center</h2>

          <div className="notification-actions">
            <button
              onClick={markAllRead}
              disabled={unreadCount === 0}
            >
              Mark All Read
            </button>

            <button
              onClick={clearAll}
              disabled={notifications.length === 0}
            >
              Clear All
            </button>
          </div>
        </div>

        <h3>Search & Advanced Filters</h3>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search title, message, category or risk..."
        />

        <div className="notification-actions">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="All">All Notifications</option>
            <option value="Unread">Unread Only</option>
            <option value="Read">Read Only</option>
          </select>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
          >
            <option value="All">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="All">All Categories</option>
            <option value="Safe">Safe</option>
            <option value="Offensive">Offensive</option>
            <option value="Cyberbullying">Cyberbullying</option>
            <option value="Severe Cyberbullying">
              Severe Cyberbullying
            </option>
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          >
            <option value="Newest">Newest First</option>
            <option value="Oldest">Oldest First</option>
          </select>

          <button onClick={resetFilters}>
            Reset Filters
          </button>
        </div>

        <p>
          Showing {filteredNotifications.length} of{" "}
          {notifications.length} notifications
        </p>

        {!loaded && <p>Loading notifications...</p>}

        {loaded && filteredNotifications.length === 0 && (
          <div className="analysis-result">
            <h3>No Matching Notifications</h3>
            <p>Try changing your search or filters.</p>
          </div>
        )}

        {loaded && filteredNotifications.map((item) => (
          <article
            className={`analysis-result notification-card ${
              item.read
                ? "notification-read"
                : "notification-unread"
            }`}
            key={item.id}
          >
            <div className="notification-heading">
              <h3>{item.title}</h3>

              {!item.read && (
                <span className="unread-badge">NEW</span>
              )}
            </div>

            <p>{item.message}</p>

            {item.category && (
              <p>
                <strong>Detection Category:</strong>{" "}
                {item.category}
              </p>
            )}

            {item.risk_level && (
              <p>
                <strong>Risk Level:</strong>{" "}
                <span className={getRiskClass(item)}>
                  {item.risk_level}
                </span>
              </p>
            )}

            <small>
              {item.created_at
                ? new Date(item.created_at).toLocaleString()
                : "Date unavailable"}
            </small>

            {!item.read && (
              <button onClick={() => markRead(item.id)}>
                Mark as Read
              </button>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}

export default Notifications;
