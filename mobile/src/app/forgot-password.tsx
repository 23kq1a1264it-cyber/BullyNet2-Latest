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
import { useRouter } from "expo-router";
import { apiFetch } from "@/config/api";

const GREEN = "#20D985";
const BACKGROUND = "#080D0B";
const CARD = "#111F17";

type ScreenMode = "request" | "reset";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getResponseMessage(value: unknown, fallback: string) {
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

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<ScreenMode>("request");
  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [resetComplete, setResetComplete] = useState(false);

  const requestReset = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setError("Enter a valid email address.");
      setSuccess("");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch("/auth/forgot-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          getResponseMessage(payload, "Unable to request a password reset.")
        );
      }

      setSuccess(
        getResponseMessage(
          payload,
          "If an eligible account exists, a reset link will be sent to its registered email."
        )
      );
    } catch (requestError) {
      console.error("Password reset request failed.");
      setError(
        getErrorText(requestError, "Unable to request a password reset.")
      );
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!resetToken.trim() || !newPassword || !confirmPassword) {
      setError("Enter the reset token and complete both password fields.");
      setSuccess("");
      return;
    }

    if (newPassword.length < 8) {
      setError("New password must contain at least 8 characters.");
      setSuccess("");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      setSuccess("");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch("/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token: resetToken.trim(),
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });

      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          getResponseMessage(payload, "Unable to reset your password.")
        );
      }

      setSuccess(
        getResponseMessage(payload, "Password reset successfully. Please log in.")
      );
      setResetToken("");
      setNewPassword("");
      setConfirmPassword("");
      setResetComplete(true);
    } catch (resetError) {
      console.error("Password reset submission failed.");
      setError(getErrorText(resetError, "Unable to reset your password."));
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode: ScreenMode) => {
    setResetToken("");
    setNewPassword("");
    setConfirmPassword("");
    setMode(nextMode);
    setError("");
    setSuccess("");
    setResetComplete(false);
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
            onPress={() => router.replace("/login")}
          >
            <Text style={styles.back}>← Sign in</Text>
          </TouchableOpacity>
          <Text style={styles.brand}>
            BullyNet <Text style={styles.green}>2.0</Text>
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>
            {mode === "request" ? "Forgot password?" : "Reset password"}
          </Text>
          <Text style={styles.subtitle}>
            {mode === "request"
              ? "Enter your registered email and we’ll send password reset instructions."
              : "Enter the token from the reset link and choose a new password."}
          </Text>

          {mode === "request" ? (
            <>
              <Text style={styles.fieldLabel}>Email address</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor="#819087"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                maxLength={150}
                editable={!loading}
              />
              {success !== "" && (
                <View style={styles.successCard}>
                  <Text style={styles.successText}>{success}</Text>
                </View>
              )}
              {error !== "" && (
                <View style={styles.errorCard}>
                  <Text style={styles.errorText}>{error}</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={loading}
                    onPress={() => void requestReset()}
                    style={styles.retryButton}
                  >
                    <Text style={styles.retryText}>Try again</Text>
                  </TouchableOpacity>
                </View>
              )}
              <TouchableOpacity
                accessibilityRole="button"
                disabled={loading}
                onPress={() => void requestReset()}
                style={[styles.primaryButton, loading && styles.disabledButton]}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={BACKGROUND} />
                ) : (
                  <Text style={styles.primaryButtonText}>Send reset link</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={loading}
                onPress={() => switchMode("reset")}
                style={styles.modeButton}
              >
                <Text style={styles.modeText}>I already have a reset token</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.fieldLabel}>Reset token</Text>
              <TextInput
                style={styles.input}
                value={resetToken}
                onChangeText={setResetToken}
                placeholder="Paste the token from your reset link"
                placeholderTextColor="#819087"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                editable={!loading && !resetComplete}
              />

              <Text style={styles.fieldLabel}>New password</Text>
              <TextInput
                style={styles.input}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="At least 8 characters"
                placeholderTextColor="#819087"
                secureTextEntry
                autoCapitalize="none"
                editable={!loading && !resetComplete}
              />

              <Text style={styles.fieldLabel}>Confirm new password</Text>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Re-enter new password"
                placeholderTextColor="#819087"
                secureTextEntry
                autoCapitalize="none"
                editable={!loading && !resetComplete}
              />

              {success !== "" && (
                <View style={styles.successCard}>
                  <Text style={styles.successText}>{success}</Text>
                  {resetComplete && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => router.replace("/login")}
                      style={styles.retryButton}
                    >
                      <Text style={styles.retryText}>Go to sign in</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
              {error !== "" && (
                <View style={styles.errorCard}>
                  <Text style={styles.errorText}>{error}</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={loading}
                    onPress={() => void resetPassword()}
                    style={styles.retryButton}
                  >
                    <Text style={styles.retryText}>Try again</Text>
                  </TouchableOpacity>
                </View>
              )}
              {!resetComplete && (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={loading}
                  onPress={() => void resetPassword()}
                  style={[styles.primaryButton, loading && styles.disabledButton]}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={BACKGROUND} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Reset password</Text>
                  )}
                </TouchableOpacity>
              )}
              <TouchableOpacity
                accessibilityRole="button"
                disabled={loading}
                onPress={() => switchMode("request")}
                style={styles.modeButton}
              >
                <Text style={styles.modeText}>Request a new reset link</Text>
              </TouchableOpacity>
            </>
          )}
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
    flexGrow: 1,
    justifyContent: "center",
    padding: 22,
    paddingBottom: 45,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  header: {
    marginBottom: 30,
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
  card: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: "#24392C",
    borderRadius: 17,
    padding: 22,
  },
  heading: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "900",
  },
  subtitle: {
    color: "#A8B5AC",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 9,
    marginBottom: 22,
  },
  fieldLabel: {
    color: "#89968D",
    fontSize: 12,
    marginBottom: 7,
  },
  input: {
    minHeight: 46,
    color: "#FFFFFF",
    backgroundColor: "#0B1510",
    borderWidth: 1,
    borderColor: "#294333",
    borderRadius: 9,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  primaryButton: {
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
  primaryButtonText: {
    color: BACKGROUND,
    fontSize: 13,
    fontWeight: "900",
  },
  modeButton: {
    alignItems: "center",
    paddingVertical: 14,
    marginTop: 3,
  },
  modeText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: "700",
  },
  errorCard: {
    backgroundColor: "#32191C",
    borderRadius: 11,
    padding: 13,
    marginBottom: 8,
  },
  errorText: {
    color: "#FF727B",
    fontSize: 13,
    lineHeight: 19,
  },
  successCard: {
    backgroundColor: "#10251A",
    borderWidth: 1,
    borderColor: "#245C3D",
    borderRadius: 11,
    padding: 13,
    marginBottom: 8,
  },
  successText: {
    color: GREEN,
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
  footer: {
    color: "#66736A",
    textAlign: "center",
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 30,
  },
});