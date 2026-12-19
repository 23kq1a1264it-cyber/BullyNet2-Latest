import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { useRouter } from "expo-router";
import { apiFetch } from "@/config/api";

type ProfileUser = {
  id: number;
  full_name: string;
  email: string;
  username: string;
};

type ProfileResponse = {
  user: ProfileUser;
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

function isProfileUser(value: unknown): value is ProfileUser {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "number" &&
    typeof value.full_name === "string" &&
    typeof value.email === "string" &&
    typeof value.username === "string"
  );
}

function isProfileResponse(value: unknown): value is ProfileResponse {
  return isRecord(value) && isProfileUser(value.user);
}

function getErrorMessage(value: unknown, fallback: string) {
  if (!isRecord(value)) return fallback;
  if (typeof value.error === "string") return value.error;
  if (typeof value.message === "string") return value.message;
  return fallback;
}

function getErrorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default function ProfileScreen() {
  const router = useRouter();
  const activeRef = useRef(true);
  const requestId = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);

  const [user, setUser] = useState<ProfileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [saveCanRetry, setSaveCanRetry] = useState(false);

  const loadProfile = useCallback(async (isRefresh = false) => {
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

      const response = await apiFetch("/user/profile", {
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
          console.error("Unable to clear expired profile session:", clearError);
        }
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(payload, "Unable to load your profile."));
      }

      if (!isProfileResponse(payload)) {
        throw new Error("The profile response was invalid.");
      }

      if (activeRef.current && currentRequest === requestId.current) {
        setUser(payload.user);
      }
    } catch (loadError) {
      if (
        activeRef.current &&
        currentRequest === requestId.current &&
        !controller.signal.aborted
      ) {
        console.error("Unable to load profile:", loadError);
        setError(getErrorText(loadError, "Unable to load your profile."));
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
    void Promise.resolve().then(() => loadProfile());

    return () => {
      activeRef.current = false;
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [loadProfile]);

  const startEditing = () => {
    if (!user) return;
    setFullName(user.full_name);
    setEmail(user.email);
    setFormError("");
    setSuccess("");
    setSaveCanRetry(false);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setFormError("");
    setSaveCanRetry(false);
  };

  const saveProfile = async () => {
    const cleanFullName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanFullName || !cleanEmail) {
      setFormError("Full name and email are required.");
      setSuccess("");
      setSaveCanRetry(false);
      return;
    }

    if (!isValidEmail(cleanEmail)) {
      setFormError("Enter a valid email address.");
      setSuccess("");
      setSaveCanRetry(false);
      return;
    }

    setSaving(true);
    setFormError("");
    setSuccess("");
    setSaveCanRetry(false);

    try {
      const token = (await getStoredToken())?.trim();

      if (!token) {
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await apiFetch("/user/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          full_name: cleanFullName,
          email: cleanEmail,
        }),
      });

      if (response.status === 401) {
        try {
          await clearStoredSession();
        } catch (clearError) {
          console.error("Unable to clear expired profile session:", clearError);
        }
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, "Unable to save profile changes.")
        );
      }

      if (!isProfileResponse(payload)) {
        throw new Error("The updated profile response was invalid.");
      }

      if (activeRef.current) {
        setUser(payload.user);
        setSuccess(
          getErrorMessage(payload, "Profile updated successfully.")
        );
        setEditing(false);
      }
    } catch (saveError) {
      console.error("Unable to save profile:", saveError);
      if (activeRef.current) {
        setFormError(
          getErrorText(saveError, "Unable to save profile changes.")
        );
        setSaveCanRetry(true);
      }
    } finally {
      if (activeRef.current) {
        setSaving(false);
      }
    }
  };

  const avatarLetter = (user?.full_name || user?.username || "?")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadProfile(true)}
            enabled={!editing && !saving}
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
          <Text style={styles.heading}>My Profile</Text>
          <Text style={styles.subtitle}>
            View and manage your account details.
          </Text>
        </View>

        {loading && !user ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color={GREEN} />
            <Text style={styles.stateText}>Loading your profile...</Text>
          </View>
        ) : error !== "" && !user ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => void loadProfile()}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : user ? (
          <>
            {success !== "" && (
              <View style={styles.successCard}>
                <Text style={styles.successText}>{success}</Text>
              </View>
            )}

            {error !== "" && (
              <View style={styles.inlineError}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => void loadProfile()}
                  style={styles.retryButton}
                >
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.identityCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarLetter}>{avatarLetter}</Text>
              </View>
              <Text style={styles.identityName}>
                {user.full_name || user.username}
              </Text>
              <Text style={styles.identityUsername}>@{user.username}</Text>
            </View>

            <View style={styles.detailsCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Account details</Text>
                {!editing && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={startEditing}
                    style={styles.editButton}
                  >
                    <Text style={styles.editText}>Edit</Text>
                  </TouchableOpacity>
                )}
              </View>

              {editing ? (
                <>
                  <Text style={styles.fieldLabel}>Full name</Text>
                  <TextInput
                    style={styles.input}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Full name"
                    placeholderTextColor="#819087"
                    autoCapitalize="words"
                    maxLength={120}
                    editable={!saving}
                  />

                  <Text style={styles.fieldLabel}>Email</Text>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="Email address"
                    placeholderTextColor="#819087"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    maxLength={150}
                    editable={!saving}
                  />

                  <Text style={styles.fieldLabel}>Username</Text>
                  <View style={styles.readOnlyField}>
                    <Text style={styles.readOnlyText}>{user.username}</Text>
                  </View>
                  <Text style={styles.helperText}>
                    Username cannot be changed here.
                  </Text>

                  {formError !== "" && (
                    <View style={styles.inlineError}>
                      <Text style={styles.errorText}>{formError}</Text>
                      {saveCanRetry && (
                        <TouchableOpacity
                          accessibilityRole="button"
                          disabled={saving}
                          onPress={() => void saveProfile()}
                          style={styles.retryButton}
                        >
                          <Text style={styles.retryText}>Try again</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  <View style={styles.formActions}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      disabled={saving}
                      onPress={cancelEditing}
                      style={styles.cancelButton}
                    >
                      <Text style={styles.cancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      disabled={saving}
                      onPress={() => void saveProfile()}
                      style={[
                        styles.saveButton,
                        saving && styles.disabledButton,
                      ]}
                    >
                      {saving ? (
                        <ActivityIndicator size="small" color={BACKGROUND} />
                      ) : (
                        <Text style={styles.saveText}>Save changes</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <ProfileField label="Full name" value={user.full_name} />
                  <ProfileField label="Username" value={`@${user.username}`} />
                  <ProfileField label="Email" value={user.email} />
                  <ProfileField label="Account ID" value={String(user.id)} />
                </>
              )}
            </View>
          </>
        ) : (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>No profile information is available.</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => void loadProfile()}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.footer}>
          BULLYNET 2.0 • AI-POWERED CYBERBULLYING PROTECTION
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.profileField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value || "Not provided"}</Text>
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
    maxWidth: 900,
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
  identityCard: {
    alignItems: "center",
    backgroundColor: "#10251A",
    borderWidth: 1,
    borderColor: "#245C3D",
    borderRadius: 17,
    padding: 24,
    marginBottom: 16,
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#203A29",
    borderWidth: 1,
    borderColor: "#28613F",
  },
  avatarLetter: {
    color: GREEN,
    fontSize: 30,
    fontWeight: "900",
  },
  identityName: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 14,
  },
  identityUsername: {
    color: "#A8B5AC",
    fontSize: 13,
    marginTop: 5,
  },
  detailsCard: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 15,
    padding: 18,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 7,
  },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "900",
  },
  editButton: {
    borderWidth: 1,
    borderColor: "#28613F",
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  editText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: "800",
  },
  profileField: {
    borderBottomWidth: 1,
    borderBottomColor: "#24392C",
    paddingVertical: 14,
  },
  fieldLabel: {
    color: "#89968D",
    fontSize: 12,
    marginBottom: 7,
  },
  fieldValue: {
    color: "#E7EEE9",
    fontSize: 14,
    fontWeight: "600",
  },
  input: {
    minHeight: 46,
    color: "#FFFFFF",
    backgroundColor: "#0B1510",
    borderWidth: 1,
    borderColor: "#294333",
    borderRadius: 9,
    paddingHorizontal: 12,
    marginBottom: 15,
  },
  readOnlyField: {
    minHeight: 46,
    justifyContent: "center",
    backgroundColor: "#17221B",
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 9,
    paddingHorizontal: 12,
  },
  readOnlyText: {
    color: "#89968D",
    fontSize: 14,
  },
  helperText: {
    color: "#819087",
    fontSize: 11,
    marginTop: 6,
    marginBottom: 12,
  },
  formActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 14,
  },
  cancelButton: {
    minHeight: 42,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#3A4B40",
    borderRadius: 9,
    paddingHorizontal: 15,
  },
  cancelText: {
    color: "#A8B5AC",
    fontSize: 12,
    fontWeight: "800",
  },
  saveButton: {
    minWidth: 125,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: GREEN,
    borderRadius: 9,
    paddingHorizontal: 15,
  },
  disabledButton: {
    opacity: 0.6,
  },
  saveText: {
    color: BACKGROUND,
    fontSize: 12,
    fontWeight: "900",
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
  },
  stateText: {
    color: "#A8B5AC",
    fontSize: 13,
    textAlign: "center",
    marginTop: 12,
  },
  errorCard: {
    backgroundColor: "#32191C",
    borderRadius: 13,
    padding: 17,
  },
  inlineError: {
    backgroundColor: "#32191C",
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  successCard: {
    backgroundColor: "#10251A",
    borderWidth: 1,
    borderColor: "#245C3D",
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  successText: {
    color: GREEN,
    fontSize: 13,
    lineHeight: 19,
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