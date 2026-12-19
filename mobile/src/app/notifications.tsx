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

type NotificationItem = {
  id: number;
  message_id: number | null;
  type: string | null;
  content: string | null;
  status: string | null;
  created_at: string;
};

type NotificationResponse = {
  notifications: NotificationItem[];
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

function isNotificationItem(value: unknown): value is NotificationItem {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "number" &&
    (typeof value.message_id === "number" || value.message_id === null) &&
    (typeof value.type === "string" || value.type === null) &&
    (typeof value.content === "string" || value.content === null) &&
    (typeof value.status === "string" || value.status === null) &&
    typeof value.created_at === "string"
  );
}

function isNotificationResponse(
  value: unknown
): value is NotificationResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.notifications) &&
    value.notifications.every(isNotificationItem)
  );
}

function getErrorMessage(value: unknown, fallback: string) {
  if (!isRecord(value)) return fallback;

  if (typeof value.error === "string") return value.error;
  if (typeof value.message === "string") return value.message;
  return fallback;
}

function formatTitle(type: string | null) {
  const title = type?.replace(/[_-]+/g, " ").trim();
  if (!title) return "Notification";

  return title.replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function errorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const activeRef = useRef(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const loadNotifications = useCallback(async (isRefresh = false) => {
    if (!activeRef.current) return;

    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError("");

    try {
      const token = (await getStoredToken())?.trim();

      if (!token) {
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await apiFetch("/notifications/", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        try {
          await clearStoredSession();
        } catch (clearError) {
          console.error("Unable to clear expired notifications session:", clearError);
        }
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, "Unable to load notifications.")
        );
      }

      if (!isNotificationResponse(payload)) {
        throw new Error("The notifications response was invalid.");
      }

      if (activeRef.current) {
        setNotifications(payload.notifications);
        setActionError("");
      }
    } catch (loadError) {
      console.error("Unable to load notifications:", loadError);
      if (activeRef.current) {
        setError(errorText(loadError, "Unable to load notifications."));
      }
    } finally {
      if (activeRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [router]);

  useEffect(() => {
    activeRef.current = true;
    void Promise.resolve().then(() => loadNotifications());

    return () => {
      activeRef.current = false;
    };
  }, [loadNotifications]);

  const markAsRead = useCallback(async (notification: NotificationItem) => {
    if (
      notification.status?.toLowerCase() !== "unread" ||
      markingId !== null
    ) {
      return;
    }

    setMarkingId(notification.id);
    setActionError("");

    try {
      const token = (await getStoredToken())?.trim();

      if (!token) {
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await apiFetch(
        `/notifications/${notification.id}/read`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.status === 401) {
        try {
          await clearStoredSession();
        } catch (clearError) {
          console.error("Unable to clear expired notifications session:", clearError);
        }
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      if (!response.ok) {
        const payload: unknown = await response.json();
        throw new Error(
          getErrorMessage(payload, "Unable to mark this notification as read.")
        );
      }

      if (activeRef.current) {
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id ? { ...item, status: "read" } : item
          )
        );
      }
    } catch (markError) {
      console.error("Unable to mark notification as read:", markError);
      if (activeRef.current) {
        setActionError(
          errorText(markError, "Unable to mark this notification as read.")
        );
      }
    } finally {
      if (activeRef.current) {
        setMarkingId(null);
      }
    }
  }, [markingId, router]);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadNotifications(true)}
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
          <Text style={styles.heading}>Notifications</Text>
          <Text style={styles.subtitle}>
            Alerts and updates for your BullyNet account.
          </Text>
        </View>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color={GREEN} />
            <Text style={styles.stateText}>Loading notifications...</Text>
          </View>
        ) : (
          <>
            {error !== "" && (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => void loadNotifications()}
                  style={styles.retryButton}
                >
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}

            {actionError !== "" && (
              <View style={styles.actionErrorCard}>
                <Text style={styles.errorText}>{actionError}</Text>
              </View>
            )}

            {notifications.length === 0 && error === "" ? (
              <View style={styles.stateCard}>
                <Text style={styles.emptyIcon}>🔔</Text>
                <Text style={styles.emptyTitle}>You’re all caught up</Text>
                <Text style={styles.stateText}>
                  New notifications will appear here.
                </Text>
              </View>
            ) : (
              notifications.map((notification) => {
                const unread =
                  notification.status?.toLowerCase() === "unread";
                const isMarking = markingId === notification.id;

                return (
                  <View key={notification.id} style={styles.notificationCard}>
                    <View style={styles.cardHeader}>
                      <Text style={styles.notificationTitle}>
                        {formatTitle(notification.type)}
                      </Text>
                      <View
                        style={[
                          styles.statusBadge,
                          unread ? styles.unreadBadge : styles.readBadge,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            unread ? styles.unreadText : styles.readText,
                          ]}
                        >
                          {notification.status
                            ? notification.status.charAt(0).toUpperCase() +
                              notification.status.slice(1)
                            : "Status unavailable"}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.message}>
                      {notification.content || "No message details available."}
                    </Text>
                    <Text style={styles.date}>
                      {formatDate(notification.created_at)}
                    </Text>

                    {unread && (
                      <TouchableOpacity
                        accessibilityRole="button"
                        disabled={markingId !== null}
                        onPress={() => void markAsRead(notification)}
                        style={[
                          styles.markButton,
                          markingId !== null && styles.disabledButton,
                        ]}
                      >
                        {isMarking ? (
                          <ActivityIndicator size="small" color={GREEN} />
                        ) : (
                          <Text style={styles.markText}>Mark as read</Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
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
  notificationCard: {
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
  notificationTitle: {
    color: "#FFFFFF",
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
  },
  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  unreadBadge: {
    backgroundColor: "#203A29",
  },
  readBadge: {
    backgroundColor: "#1A2920",
  },
  statusText: {
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  unreadText: {
    color: GREEN,
  },
  readText: {
    color: "#A8B5AC",
  },
  message: {
    color: "#C1CCC4",
    fontSize: 14,
    lineHeight: 22,
    marginTop: 14,
  },
  date: {
    color: "#819087",
    fontSize: 11,
    marginTop: 13,
  },
  markButton: {
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 36,
    borderWidth: 1,
    borderColor: "#28613F",
    borderRadius: 9,
    paddingHorizontal: 12,
    marginTop: 15,
  },
  disabledButton: {
    opacity: 0.6,
  },
  markText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: "800",
  },
  errorCard: {
    backgroundColor: "#32191C",
    borderRadius: 13,
    padding: 17,
    marginBottom: 14,
  },
  actionErrorCard: {
    backgroundColor: "#32191C",
    borderRadius: 13,
    padding: 13,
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