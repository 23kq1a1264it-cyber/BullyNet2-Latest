
import React, { useState } from "react";
import { useRouter } from "expo-router";

import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import { apiFetch } from "@/config/api";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getResponseMessage(value: unknown, fallback: string) {
  if (!isRecord(value)) return fallback;
  if (typeof value.error === "string") return value.error;
  if (typeof value.message === "string") return value.message;
  return fallback;
}

export default function RegisterScreen() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleRegister = async () => {
    const cleanName = name.trim();
    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (
      !cleanName ||
      !cleanUsername ||
      !cleanEmail ||
      !password ||
      !confirmPassword
    ) {
      setError("Please fill all fields.");
      setSuccess("");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email.");
      setSuccess("");
      return;
    }

    if (
      cleanName.length > 120 ||
      cleanUsername.length > 80 ||
      cleanEmail.length > 150
    ) {
      setError("Full name, username, or email is too long.");
      setSuccess("");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      setSuccess("");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setSuccess("");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch("/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: cleanName,
          username: cleanUsername,
          email: cleanEmail,
          password,
        }),
      });

      const payload: unknown = await response.json();

      if (!response.ok) {
        setError(
          getResponseMessage(payload, "Unable to create account.")
        );
        return;
      }

      if (!isRecord(payload) || typeof payload.message !== "string") {
        throw new Error("The server returned an invalid registration response.");
      }

      setSuccess(payload.message);
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to connect to the BullyNet API."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logoBox}>
          <Text style={styles.logo}>🛡️</Text>
        </View>

        <Text style={styles.brand}>
          BullyNet <Text style={styles.green}>2.0</Text>
        </Text>

        <Text style={styles.heading}>Create Account</Text>

        <Text style={styles.subtitle}>
          Join us in building a safer digital world.
        </Text>

        <Text style={styles.label}>Full Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your full name"
          placeholderTextColor="#819087"
          value={name}
          onChangeText={setName}
          maxLength={120}
          editable={!loading && !success}
        />

        <Text style={styles.label}>Username</Text>
        <TextInput
          style={styles.input}
          placeholder="Choose a username"
          placeholderTextColor="#819087"
          autoCapitalize="none"
          value={username}
          onChangeText={setUsername}
          maxLength={80}
          editable={!loading && !success}
        />

        <Text style={styles.label}>Email Address</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter your email"
          placeholderTextColor="#819087"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
          maxLength={150}
          editable={!loading && !success}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Minimum 8 characters"
          placeholderTextColor="#819087"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading && !success}
        />

        <Text style={styles.label}>Confirm Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Re-enter your password"
          placeholderTextColor="#819087"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading && !success}
        />

        {error !== "" && (
          <View style={styles.errorCard} accessibilityRole="alert">
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {success !== "" && (
          <View style={styles.successCard} accessibilityRole="alert">
            <Text style={styles.successText}>{success}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={() => {
            if (success) {
              router.replace("/login");
            } else {
              void handleRegister();
            }
          }}
          disabled={loading}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          {loading ? (
            <ActivityIndicator color="#07120B" />
          ) : (
            <Text style={styles.buttonText}>
              {success ? "Go to Login" : "Create Account →"}
            </Text>
          )}
        </TouchableOpacity>

        <View style={styles.loginRow}>
          <Text style={styles.loginText}>
            Already have an account?{" "}
          </Text>

          <TouchableOpacity
            onPress={() => router.replace("/login")}
            disabled={loading}
            accessibilityRole="button"
          >
            <Text style={styles.loginLink}>Login</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>
          AI-POWERED CYBERBULLYING PROTECTION
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080D0B",
  },
  content: {
    padding: 28,
    paddingTop: 55,
    paddingBottom: 40,
  },
  logoBox: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: "#12271B",
    borderWidth: 1,
    borderColor: "#27E879",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  logo: {
    fontSize: 35,
  },
  brand: {
    color: "#FFFFFF",
    fontSize: 29,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 12,
  },
  green: {
    color: "#27E879",
  },
  heading: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "800",
    marginTop: 35,
  },
  subtitle: {
    color: "#A8B5AC",
    fontSize: 14,
    marginTop: 9,
    marginBottom: 25,
  },
  label: {
    color: "#DCE9E0",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 9,
  },
  input: {
    backgroundColor: "#142019",
    borderWidth: 1,
    borderColor: "#294333",
    color: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 19,
    fontSize: 14,
  },
  button: {
    backgroundColor: "#27E879",
    padding: 18,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
  },
  buttonText: {
    color: "#07120B",
    fontSize: 16,
    fontWeight: "900",
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  errorCard: {
    backgroundColor: "#32191C",
    borderWidth: 1,
    borderColor: "#74343A",
    borderRadius: 10,
    padding: 13,
    marginTop: 16,
  },
  errorText: {
    color: "#FF8993",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "600",
  },
  successCard: {
    backgroundColor: "#10251A",
    borderWidth: 1,
    borderColor: "#245C3D",
    borderRadius: 10,
    padding: 13,
    marginTop: 16,
  },
  successText: {
    color: "#20D985",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "600",
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 25,
  },
  loginText: {
    color: "#A8B5AC",
    fontSize: 13,
  },
  loginLink: {
    color: "#27E879",
    fontWeight: "bold",
    fontSize: 13,
  },
  footer: {
    color: "#718078",
    textAlign: "center",
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 35,
  },
});
