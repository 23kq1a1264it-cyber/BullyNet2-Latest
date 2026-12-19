import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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

function getResponseMessage(value: unknown, fallback: string) {
  if (!isRecord(value)) return fallback;
  if (typeof value.error === "string") return value.error;
  if (typeof value.message === "string") return value.message;
  return fallback;
}

function getErrorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Unable to change your password.";
}

export default function SettingsScreen() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const changePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("Enter your current password and complete both new password fields.");
      setSuccess("");
      return;
    }

    if (newPassword.length < 8) {
      setError("New password must contain at least 8 characters.");
      setSuccess("");
      return;
    }

    if (newPassword === currentPassword) {
      setError("New password must be different from current password.");
      setSuccess("");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      setSuccess("");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const token = (await getStoredToken())?.trim();
      if (!token) {
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await apiFetch("/user/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });

      if (response.status === 401) {
        try {
          await clearStoredSession();
        } catch (clearError) {
          console.error("Unable to clear expired settings session:", clearError);
        }
        router.replace("/login");
        throw new Error("Your session has expired. Please sign in again.");
      }

      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          getResponseMessage(payload, "Unable to change your password.")
        );
      }

      setSuccess(
        getResponseMessage(payload, "Password changed successfully.")
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    } catch (changeError) {
      console.error("Unable to change password:", changeError);
      setError(getErrorText(changeError));
    } finally {
      setSaving(false);
    }
  };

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
          <Text style={styles.heading}>Settings</Text>
          <Text style={styles.subtitle}>
            Manage the security of your BullyNet account.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Change password</Text>
          <Text style={styles.description}>
            Update your password using your current credentials.
          </Text>

          <Text style={styles.fieldLabel}>Current password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Enter current password"
              placeholderTextColor="#819087"
              secureTextEntry={!showCurrentPassword}
              autoCapitalize="none"
              editable={!saving}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                showCurrentPassword ? "Hide current password" : "Show current password"
              }
              disabled={saving}
              onPress={() => setShowCurrentPassword((visible) => !visible)}
              style={styles.visibilityButton}
            >
              <Text style={styles.visibilityText}>
                {showCurrentPassword ? "Hide" : "Show"}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>New password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="At least 8 characters"
              placeholderTextColor="#819087"
              secureTextEntry={!showNewPassword}
              autoCapitalize="none"
              editable={!saving}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                showNewPassword ? "Hide new password" : "Show new password"
              }
              disabled={saving}
              onPress={() => setShowNewPassword((visible) => !visible)}
              style={styles.visibilityButton}
            >
              <Text style={styles.visibilityText}>
                {showNewPassword ? "Hide" : "Show"}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Confirm new password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter new password"
              placeholderTextColor="#819087"
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              editable={!saving}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                showConfirmPassword
                  ? "Hide confirmation password"
                  : "Show confirmation password"
              }
              disabled={saving}
              onPress={() => setShowConfirmPassword((visible) => !visible)}
              style={styles.visibilityButton}
            >
              <Text style={styles.visibilityText}>
                {showConfirmPassword ? "Hide" : "Show"}
              </Text>
            </TouchableOpacity>
          </View>

          {error !== "" && (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void changePassword()}
                style={styles.retryButton}
              >
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          )}

          {success !== "" && (
            <View style={styles.successCard}>
              <Text style={styles.successText}>{success}</Text>
            </View>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void changePassword()}
            style={[styles.submitButton, saving && styles.disabledButton]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={BACKGROUND} />
            ) : (
              <Text style={styles.submitText}>Update password</Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>
          BULLYNET 2.0 • AI-POWERED CYBERBULLYING PROTECTION
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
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
  card: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 16,
    padding: 19,
  },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
  },
  description: {
    color: "#A8B5AC",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 7,
    marginBottom: 21,
  },
  fieldLabel: {
    color: "#89968D",
    fontSize: 12,
    marginBottom: 7,
  },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 46,
    backgroundColor: "#0B1510",
    borderWidth: 1,
    borderColor: "#294333",
    borderRadius: 9,
    marginBottom: 16,
  },
  passwordInput: {
    flex: 1,
    minHeight: 46,
    color: "#FFFFFF",
    paddingHorizontal: 12,
  },
  visibilityButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  visibilityText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: "800",
  },
  submitButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: GREEN,
    borderRadius: 9,
    marginTop: 8,
  },
  disabledButton: {
    opacity: 0.6,
  },
  submitText: {
    color: BACKGROUND,
    fontSize: 13,
    fontWeight: "900",
  },
  errorCard: {
    backgroundColor: "#32191C",
    borderRadius: 11,
    padding: 13,
    marginTop: 2,
  },
  errorText: {
    color: "#FF727B",
    fontSize: 13,
    lineHeight: 19,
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
  successCard: {
    backgroundColor: "#10251A",
    borderWidth: 1,
    borderColor: "#245C3D",
    borderRadius: 11,
    padding: 13,
    marginTop: 2,
  },
  successText: {
    color: GREEN,
    fontSize: 13,
    lineHeight: 19,
  },
  footer: {
    color: "#66736A",
    textAlign: "center",
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 30,
  },
});