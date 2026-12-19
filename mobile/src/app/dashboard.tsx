
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Alert,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { apiFetch } from "@/config/api";

const GREEN = "#20D985";
const BG = "#080D0B";
const CARD = "#111F17";

type DashboardStatistics = {
  total_messages: number;
  high_risk: number;
  medium_risk: number;
  low_risk: number;
};

type DashboardResponse = {
  statistics: DashboardStatistics;
};

type DashboardRoute =
  | "/analyzer"
  | "/history"
  | "/notifications"
  | "/profile"
  | "/settings";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDashboardStatistics(value: unknown): value is DashboardStatistics {
  if (!isRecord(value)) return false;

  return (
    Number.isInteger(value.total_messages) &&
    Number.isInteger(value.high_risk) &&
    Number.isInteger(value.medium_risk) &&
    Number.isInteger(value.low_risk) &&
    Number(value.total_messages) >= 0 &&
    Number(value.high_risk) >= 0 &&
    Number(value.medium_risk) >= 0 &&
    Number(value.low_risk) >= 0
  );
}

function isDashboardResponse(value: unknown): value is DashboardResponse {
  return isRecord(value) && isDashboardStatistics(value.statistics);
}

function getResponseError(value: unknown, fallback: string) {
  if (!isRecord(value)) return fallback;
  if (typeof value.error === "string") return value.error;
  if (typeof value.message === "string") return value.message;
  return fallback;
}

async function getStoredToken() {
  return Platform.OS === "web"
    ? AsyncStorage.getItem("bullynet_token")
    : SecureStore.getItemAsync("bullynet_token");
}

async function clearStoredSession() {
  if (Platform.OS === "web") {
    await AsyncStorage.multiRemove(["bullynet_token", "bullynet_user"]);
    return;
  }

  await Promise.all([
    SecureStore.deleteItemAsync("bullynet_token"),
    AsyncStorage.removeItem("bullynet_token"),
    AsyncStorage.removeItem("bullynet_user"),
  ]);
}

export default function Dashboard() {
  const router = useRouter();

  const [userName, setUserName] = useState("User");
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [statistics, setStatistics] = useState<DashboardStatistics | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsRefreshing, setStatsRefreshing] = useState(false);
  const [statsError, setStatsError] = useState("");
  const logoutInProgress = useRef(false);
  const statsRequestId = useRef(0);
  const statsRequest = useRef<AbortController | null>(null);

  const loadStatistics = useCallback(async (
    sessionToken?: string,
    isRefresh = false
  ) => {
    const currentRequest = ++statsRequestId.current;
    statsRequest.current?.abort();
    const controller = new AbortController();
    statsRequest.current = controller;

    if (isRefresh) {
      setStatsRefreshing(true);
    } else {
      setStatsLoading(true);
    }
    setStatsError("");

    try {
      const token = (sessionToken ?? await getStoredToken())?.trim();

      if (!token) {
        setIsAuthenticated(false);
        router.replace("/login");
        return;
      }

      const response = await apiFetch("/dashboard/", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });

      if (currentRequest !== statsRequestId.current || controller.signal.aborted) {
        return;
      }

      if (response.status === 401) {
        try {
          await clearStoredSession();
        } catch (error) {
          console.error("Unable to clear expired dashboard session:", error);
        }

        if (currentRequest === statsRequestId.current) {
          setIsAuthenticated(false);
          router.replace("/login");
        }
        throw new Error("Your session has expired. Please sign in again.");
      }

      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          getResponseError(payload, "Unable to load dashboard statistics.")
        );
      }

      if (!isDashboardResponse(payload)) {
        throw new Error("The dashboard statistics response was invalid.");
      }

      if (currentRequest === statsRequestId.current && !controller.signal.aborted) {
        setStatistics(payload.statistics);
      }
    } catch (error) {
      if (
        currentRequest === statsRequestId.current &&
        !controller.signal.aborted
      ) {
        console.error("Unable to load dashboard statistics:", error);
        setStatsError(
          error instanceof Error
            ? error.message
            : "Unable to load dashboard statistics."
        );
      }
    } finally {
      if (
        currentRequest === statsRequestId.current &&
        !controller.signal.aborted
      ) {
        setStatsLoading(false);
        setStatsRefreshing(false);
      }
      if (statsRequest.current === controller) {
        statsRequest.current = null;
      }
    }
  }, [router]);

  const loadUser = useCallback(async () => {
    try {
      const token = await getStoredToken();

      if (!token?.trim()) {
        router.replace("/login");
        return;
      }

      let savedUser: string | null = null;
      try {
        savedUser = await AsyncStorage.getItem("bullynet_user");
      } catch (error) {
        console.error("Unable to load cached dashboard user:", error);
      }

      if (savedUser) {
        try {
          const user = JSON.parse(savedUser);
          setUserName(
            user.full_name || user.username || user.name || "User"
          );
        } catch (error) {
          console.error("Saved BullyNet user data is invalid:", error);
        }
      }

      setIsAuthenticated(true);
      void loadStatistics(token);
    } catch (error) {
      console.error("Dashboard session verification failed:", error);
      router.replace("/login");
    } finally {
      setLoading(false);
    }
  }, [loadStatistics, router]);

  useEffect(() => {
    void Promise.resolve().then(loadUser);

    return () => {
      statsRequest.current?.abort();
      statsRequest.current = null;
    };
  }, [loadUser]);

  const handleLogout = async () => {
    if (logoutInProgress.current) return;

    logoutInProgress.current = true;
    setLoggingOut(true);

    try {
      await clearStoredSession();

      setIsAuthenticated(false);
      router.replace("/login");
    } catch (error) {
      console.error("Logout failed:", error);
      Alert.alert("Logout Error", "Unable to logout. Please try again.");
      logoutInProgress.current = false;
      setLoggingOut(false);
    }
  };

  const menuItems: {
    title: string;
    description: string;
    icon: string;
    route: DashboardRoute;
  }[] = [
    {
      title: "AI Message Analyzer",
      description: "Detect cyberbullying in messages",
      icon: "🛡️",
      route: "/analyzer",
    },
    {
      title: "Analysis History",
      description: "View previous message analyses",
      icon: "📊",
      route: "/history",
    },
    {
      title: "Notifications",
      description: "View your alerts and updates",
      icon: "🔔",
      route: "/notifications",
    },
    {
      title: "My Profile",
      description: "View your account details",
      icon: "👤",
      route: "/profile",
    },
    {
      title: "Settings",
      description: "Update your password and account security",
      icon: "⚙️",
      route: "/settings",
    },
  ];

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={GREEN} />
        <Text style={styles.loadingText}>Loading BullyNet...</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={GREEN} />
        <Text style={styles.loadingText}>Redirecting to sign in...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={statsRefreshing}
            onRefresh={() => void loadStatistics(undefined, true)}
            tintColor={GREEN}
            colors={[GREEN]}
            progressBackgroundColor={CARD}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>
              BullyNet <Text style={styles.green}>2.0</Text>
            </Text>
            <Text style={styles.subtitle}>
              AI-Powered Cyberbullying Protection
            </Text>
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
            disabled={loggingOut}
          >
            <Text style={styles.logoutText}>
              {loggingOut ? "Logging out..." : "↗ Logout"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Welcome */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeTitle}>Welcome back,</Text>
          <Text style={styles.userName}>{userName} 👋</Text>
          <Text style={styles.welcomeDescription}>
            Your digital safety dashboard is ready.
          </Text>
        </View>

        {/* Protection Status */}
        <View style={styles.protectionCard}>
          <View style={styles.statusRow}>
            <Text style={styles.shield}>🛡️</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.protectionTitle}>
                AI Protection Active
              </Text>
              <Text style={styles.protectionDescription}>
                BullyNet AI is ready to analyze messages.
              </Text>
            </View>
            <View style={styles.activeBadge}>
              <View style={styles.activeDot} />
              <Text style={styles.activeText}>ACTIVE</Text>
            </View>
          </View>
        </View>

        {/* Statistics */}
        <Text style={styles.sectionTitle}>Dashboard Overview</Text>

        {statsLoading && (
          <View style={styles.statsStatus}>
            <ActivityIndicator size="small" color={GREEN} />
            <Text style={styles.statsStatusText}>
              Loading your analysis statistics...
            </Text>
          </View>
        )}

        {statsError !== "" && (
          <View style={styles.statsError}>
            <Text style={styles.statsErrorText}>{statsError}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => void loadStatistics(undefined, true)}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statIcon}>📩</Text>
            <Text style={styles.statNumber}>
              {statistics?.total_messages ?? (statsLoading ? "..." : "N/A")}
            </Text>
            <Text style={styles.statLabel}>Total Analyses</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statIcon}>🚨</Text>
            <Text style={styles.statNumber}>
              {statistics?.high_risk ?? (statsLoading ? "..." : "N/A")}
            </Text>
            <Text style={styles.statLabel}>High Risk</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statIcon}>⚠️</Text>
            <Text style={styles.statNumber}>
              {statistics?.medium_risk ?? (statsLoading ? "..." : "N/A")}
            </Text>
            <Text style={styles.statLabel}>Medium Risk</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statIcon}>✅</Text>
            <Text style={styles.statNumber}>
              {statistics?.low_risk ?? (statsLoading ? "..." : "N/A")}
            </Text>
            <Text style={styles.statLabel}>Low Risk</Text>
          </View>
        </View>

        {!statsLoading && !statsError && statistics?.total_messages === 0 && (
          <Text style={styles.emptyStats}>
            No analyses yet. Your risk counts will appear here after your first analysis.
          </Text>
        )}

        {/* Features */}
        <Text style={styles.sectionTitle}>Explore Features</Text>

        {menuItems.map((item) => (
          <TouchableOpacity
            key={item.route}
            style={styles.menuCard}
            onPress={() => router.push(item.route)}
            activeOpacity={0.8}
          >
            <Text style={styles.menuIcon}>{item.icon}</Text>

            <View style={styles.menuTextContainer}>
              <Text style={styles.menuTitle}>{item.title}</Text>
              <Text style={styles.menuDescription}>
                {item.description}
              </Text>
            </View>

            <Text style={styles.arrow}>›</Text>
          </TouchableOpacity>
        ))}

        {/* Footer */}
        <Text style={styles.footer}>
          BULLYNET 2.0 • AI-POWERED CYBERBULLYING PROTECTION
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  scrollContent: {
    padding: 22,
    paddingBottom: 50,
    width: "100%",
    maxWidth: 1100,
    alignSelf: "center",
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: BG,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    color: GREEN,
    marginTop: 15,
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 38,
    flexWrap: "wrap",
    gap: 15,
  },
  brand: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
  },
  green: {
    color: GREEN,
  },
  subtitle: {
    color: "#89968D",
    fontSize: 12,
    marginTop: 5,
  },
  logoutButton: {
    backgroundColor: "#251719",
    borderWidth: 1,
    borderColor: "#74343A",
    paddingVertical: 11,
    paddingHorizontal: 19,
    borderRadius: 10,
  },
  logoutText: {
    color: "#FF727B",
    fontSize: 13,
    fontWeight: "800",
  },
  welcomeSection: {
    marginBottom: 28,
  },
  welcomeTitle: {
    color: "#AAB5AD",
    fontSize: 17,
  },
  userName: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "900",
    marginTop: 5,
  },
  welcomeDescription: {
    color: "#849188",
    fontSize: 14,
    marginTop: 8,
  },
  protectionCard: {
    backgroundColor: "#10251A",
    borderWidth: 1,
    borderColor: "#245C3D",
    borderRadius: 17,
    padding: 22,
    marginBottom: 35,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  shield: {
    fontSize: 34,
  },
  protectionTitle: {
    color: GREEN,
    fontSize: 18,
    fontWeight: "900",
  },
  protectionDescription: {
    color: "#A8B8AD",
    fontSize: 12,
    marginTop: 6,
  },
  activeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: GREEN,
  },
  activeText: {
    color: GREEN,
    fontSize: 10,
    fontWeight: "900",
  },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    marginBottom: 17,
  },
  statsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 35,
  },
  statsStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: CARD,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  statsStatusText: {
    color: "#A8B5AC",
    fontSize: 12,
  },
  statsError: {
    backgroundColor: "#32191C",
    borderRadius: 11,
    padding: 14,
    marginBottom: 12,
  },
  statsErrorText: {
    color: "#FF727B",
    fontSize: 12,
    lineHeight: 18,
  },
  retryButton: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "#74343A",
    borderRadius: 8,
  },
  retryText: {
    color: "#FF9AA1",
    fontSize: 12,
    fontWeight: "800",
  },
  emptyStats: {
    color: "#89968D",
    fontSize: 12,
    lineHeight: 19,
    marginTop: -20,
    marginBottom: 30,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: 150,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 14,
    padding: 18,
  },
  statIcon: {
    fontSize: 22,
  },
  statNumber: {
    color: GREEN,
    fontSize: 28,
    fontWeight: "900",
    marginTop: 12,
  },
  statLabel: {
    color: "#A3AEA6",
    fontSize: 12,
    marginTop: 5,
  },
  menuCard: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 13,
    padding: 17,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  menuIcon: {
    fontSize: 25,
  },
  menuTextContainer: {
    flex: 1,
  },
  menuTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  menuDescription: {
    color: "#89968D",
    fontSize: 12,
    marginTop: 5,
  },
  arrow: {
    color: GREEN,
    fontSize: 27,
  },
  footer: {
    color: "#66736A",
    textAlign: "center",
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 35,
  },
});
