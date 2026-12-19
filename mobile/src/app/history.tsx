import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { useRouter } from "expo-router";
import { apiFetch } from "@/config/api";

type HistoryEntry = {
  id: number;
  message: string;
  category: string | null;
  risk_level: string | null;
  risk_score: number | null;
  confidence_score: number | null;
  explanation: string | null;
  created_at: string;
};

type HistoryResponse = {
  history: HistoryEntry[];
};

const GREEN = "#20D985";
const BACKGROUND = "#080D0B";
const CARD = "#111F17";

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "number" &&
    typeof value.message === "string" &&
    (typeof value.category === "string" || value.category === null) &&
    (typeof value.risk_level === "string" || value.risk_level === null) &&
    (typeof value.risk_score === "number" || value.risk_score === null) &&
    (typeof value.confidence_score === "number" ||
      value.confidence_score === null) &&
    (typeof value.explanation === "string" || value.explanation === null) &&
    typeof value.created_at === "string"
  );
}

function isHistoryResponse(value: unknown): value is HistoryResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.history) &&
    value.history.every(isHistoryEntry)
  );
}

function getErrorMessage(value: unknown, fallback: string) {
  if (!isRecord(value)) return fallback;
  if (typeof value.error === "string") return value.error;
  if (typeof value.message === "string") return value.message;
  return fallback;
}

function getErrorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Unable to load analysis history.";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatScore(value: number | null) {
  if (value === null) return "Not available";
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function getRiskColor(riskLevel: string | null) {
  const risk = riskLevel?.toLowerCase() ?? "";
  if (risk.includes("high") || risk.includes("severe")) return "#FF6978";
  if (risk.includes("medium")) return "#FFB547";
  if (risk.includes("low") || risk.includes("safe")) return GREEN;
  return "#A8B5AC";
}

export default function HistoryScreen() {
  const router = useRouter();
  const activeRef = useRef(true);
  const requestId = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async (isRefresh = false) => {
    if (!activeRef.current) return;

    const currentRequest = ++requestId.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;

    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError("");

    try {
      const token = (await getStoredToken())?.trim();

      if (currentRequest !== requestId.current || controller.signal.aborted) {
        return;
      }

      if (!token) {
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await apiFetch("/history/", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });

      if (currentRequest !== requestId.current || controller.signal.aborted) {
        return;
      }

      if (response.status === 401) {
        try {
          await clearStoredSession();
        } catch (clearError) {
          console.error("Unable to clear expired history session:", clearError);
        }
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, "Unable to load analysis history.")
        );
      }

      if (!isHistoryResponse(payload)) {
        throw new Error("The analysis history response was invalid.");
      }

      if (activeRef.current && currentRequest === requestId.current) {
        setHistory(payload.history);
      }
    } catch (loadError) {
      if (
        activeRef.current &&
        currentRequest === requestId.current &&
        !controller.signal.aborted
      ) {
        console.error("Unable to load analysis history:", loadError);
        setError(getErrorText(loadError));
      }
    } finally {
      if (
        activeRef.current &&
        currentRequest === requestId.current &&
        !controller.signal.aborted
      ) {
        setLoading(false);
        setRefreshing(false);
      }
      if (activeRequest.current === controller) {
        activeRequest.current = null;
      }
    }
  }, [router]);

  useEffect(() => {
    activeRef.current = true;
    void Promise.resolve().then(() => loadHistory());

    return () => {
      activeRef.current = false;
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [loadHistory]);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadHistory(true)}
            tintColor={GREEN}
            colors={[GREEN]}
            progressBackgroundColor={CARD}
          />
        }
      >
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => router.replace("/dashboard")}
          >
            <Text style={styles.back}>← Dashboard</Text>
          </TouchableOpacity>
          <Text style={styles.brand}>
            BullyNet <Text style={styles.green}>2.0</Text>
          </Text>
        </View>

        <View style={styles.titleSection}>
          <Text style={styles.heading}>Analysis History</Text>
          <Text style={styles.subtitle}>
            Review your previous message analyses.
          </Text>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color={GREEN} />
            <Text style={styles.stateText}>Loading analysis history...</Text>
          </View>
        ) : (
          <>
            {error !== "" && (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => void loadHistory()}
                  style={styles.retryButton}
                >
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}

            {history.length === 0 && error === "" ? (
              <View style={styles.stateCard}>
                <Text style={styles.emptyIcon}>📊</Text>
                <Text style={styles.emptyTitle}>No analyses yet</Text>
                <Text style={styles.stateText}>
                  Completed analyses will appear here.
                </Text>
              </View>
            ) : (
              history.map((entry) => (
                <View key={entry.id} style={styles.historyCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.category}>
                      {entry.category || "Category unavailable"}
                    </Text>
                    <View
                      style={[
                        styles.riskBadge,
                        { borderColor: getRiskColor(entry.risk_level) },
                      ]}
                    >
                      <Text
                        style={[
                          styles.riskLevel,
                          { color: getRiskColor(entry.risk_level) },
                        ]}
                      >
                        {entry.risk_level || "Risk unavailable"}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.message}>{entry.message}</Text>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Risk score</Text>
                    <Text style={styles.detailValue}>
                      {entry.risk_score === null
                        ? "Not available"
                        : `${formatScore(entry.risk_score)}%`}
                    </Text>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Confidence</Text>
                    <Text style={styles.detailValue}>
                      {entry.confidence_score === null
                        ? "Not available"
                        : `${formatScore(entry.confidence_score)}%`}
                    </Text>
                  </View>

                  <Text style={styles.date}>{formatDate(entry.created_at)}</Text>

                  {entry.explanation ? (
                    <Text style={styles.explanation}>{entry.explanation}</Text>
                  ) : null}
                </View>
              ))
            )}
          </>
        )}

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
    backgroundColor: BACKGROUND,
  },
  content: {
    padding: 22,
    paddingBottom: 50,
    width: "100%",
    maxWidth: 1100,
    alignSelf: "center",
    flexGrow: 1,
  },
  header: {
    marginTop: 28,
    marginBottom: 32,
  },
  back: {
    color: GREEN,
    fontSize: 13,
    marginBottom: 18,
  },
  brand: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
  },
  green: {
    color: GREEN,
  },
  titleSection: {
    marginBottom: 24,
  },
  heading: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "900",
  },
  subtitle: {
    color: "#A8B5AC",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 9,
  },
  stateCard: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 16,
    minHeight: 190,
    padding: 24,
    marginBottom: 16,
  },
  stateText: {
    color: "#A8B5AC",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
    marginTop: 12,
  },
  emptyIcon: {
    fontSize: 34,
    marginBottom: 10,
  },
  emptyTitle: {
    color: GREEN,
    fontSize: 17,
    fontWeight: "800",
  },
  historyCard: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 15,
    padding: 18,
    marginBottom: 13,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  category: {
    color: "#FFFFFF",
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
  },
  riskBadge: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  riskLevel: {
    fontSize: 10,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  message: {
    color: "#C1CCC4",
    fontSize: 14,
    lineHeight: 22,
    marginTop: 15,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#24392C",
    paddingTop: 12,
    marginTop: 15,
  },
  detailLabel: {
    color: "#89968D",
    fontSize: 12,
  },
  detailValue: {
    color: GREEN,
    fontSize: 13,
    fontWeight: "800",
  },
  date: {
    color: "#819087",
    fontSize: 11,
    marginTop: 12,
  },
  explanation: {
    color: "#A8B5AC",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 13,
  },
  errorCard: {
    backgroundColor: "#32191C",
    borderRadius: 13,
    padding: 17,
    marginBottom: 14,
  },
  errorText: {
    color: "#FF727B",
    fontSize: 13,
    lineHeight: 19,
  },
  retryButton: {
    alignSelf: "flex-start",
    marginTop: 12,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: "#74343A",
    borderRadius: 8,
  },
  retryText: {
    color: "#FF9AA1",
    fontSize: 12,
    fontWeight: "800",
  },
  footer: {
    color: "#66736A",
    textAlign: "center",
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 30,
  },
});