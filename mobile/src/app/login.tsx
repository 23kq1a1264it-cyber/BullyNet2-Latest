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

const TOKEN_KEY = "bullynet_token";
const USER_KEY = "bullynet_user";

type AuthenticatedUser = {
  id: number;
  full_name: string;
  email: string;
  username: string;
  is_admin: boolean;
};

type LoginResponse = {
  access_token?: unknown;
  user?: unknown;
  error?: unknown;
};

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const user = value as Record<string, unknown>;

  return (
    typeof user.id === "number" &&
    typeof user.full_name === "string" &&
    typeof user.email === "string" &&
    typeof user.username === "string" &&
    typeof user.is_admin === "boolean"
  );
}

async function saveLoginSession(token: string, user: AuthenticatedUser) {
  if (Platform.OS === "web") {
    await AsyncStorage.multiSet([
      [TOKEN_KEY, token],
      [USER_KEY, JSON.stringify(user)],
    ]);
    return;
  }

  await SecureStore.setItemAsync(TOKEN_KEY, token);

  try {
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (error) {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    throw error;
  }
}

export default function LoginScreen() {
  const router = useRouter();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    const cleanIdentifier = identifier.trim();

    if (!cleanIdentifier || !password) {
      setError("Enter your email or username and password.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await apiFetch("/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          identifier: cleanIdentifier,
          password,
        }),
      });

      let payload: LoginResponse;

      try {
        const body: unknown = await response.json();

        if (typeof body !== "object" || body === null) {
          throw new Error("Invalid response");
        }

        payload = body as LoginResponse;
      } catch {
        throw new Error("The server returned an unreadable response. Please try again.");
      }

      if (!response.ok) {
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : "Login failed. Please check your credentials and try again."
        );
      }

      if (
        typeof payload.access_token !== "string" ||
        !payload.access_token ||
        !isAuthenticatedUser(payload.user)
      ) {
        throw new Error("The server returned incomplete login information.");
      }

      await saveLoginSession(payload.access_token, payload.user);
      router.replace("/dashboard");
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Login failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle="light-content" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.logoBox}>
            <Text style={styles.logo}>🛡️</Text>
          </View>

          <Text style={styles.brand}>
            BullyNet <Text style={styles.green}>2.0</Text>
          </Text>

          <Text style={styles.eyebrow}>AI-POWERED CYBER SAFETY</Text>
          <Text style={styles.heading}>Welcome back</Text>
          <Text style={styles.subtitle}>
            Sign in to continue to your safety dashboard.
          </Text>

          <Text style={styles.label}>Email or username</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your email or username"
            placeholderTextColor="#819087"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            editable={!loading}
            accessibilityLabel="Email or username"
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Enter your password"
              placeholderTextColor="#819087"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={handleLogin}
              editable={!loading}
              accessibilityLabel="Password"
            />
            <TouchableOpacity
              onPress={() => setShowPassword((visible) => !visible)}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            >
              <Text style={styles.passwordToggle}>
                {showPassword ? "HIDE" : "SHOW"}
              </Text>
            </TouchableOpacity>
          </View>

          {error !== "" && (
            <View style={styles.errorCard} accessibilityRole="alert">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            {loading ? (
              <View style={styles.loadingContent}>
                <ActivityIndicator color="#07120B" />
                <Text style={styles.buttonText}>Signing in...</Text>
              </View>
            ) : (
              <Text style={styles.buttonText}>Sign In →</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.forgotPasswordButton}
            onPress={() => router.push("/forgot-password")}
            disabled={loading}
            accessibilityRole="button"
          >
            <Text style={styles.forgotPasswordLink}>Forgot password?</Text>
          </TouchableOpacity>

          <View style={styles.registerRow}>
            <Text style={styles.registerText}>New to BullyNet? </Text>
            <TouchableOpacity
              onPress={() => router.push("/register")}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.registerLink}>Create an account</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>
            YOUR PRIVACY AND SAFETY MATTER
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080D0B",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingVertical: 36,
  },
  card: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    backgroundColor: "#0F1913",
    borderWidth: 1,
    borderColor: "#294333",
    borderRadius: 22,
    padding: 24,
  },
  logoBox: {
    width: 66,
    height: 66,
    borderRadius: 20,
    backgroundColor: "#12271B",
    borderWidth: 1,
    borderColor: "#27E879",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  logo: {
    fontSize: 34,
  },
  brand: {
    color: "#FFFFFF",
    fontSize: 29,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 13,
  },
  green: {
    color: "#27E879",
  },
  eyebrow: {
    color: "#81968A",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 2,
    textAlign: "center",
    marginTop: 9,
  },
  heading: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "900",
    marginTop: 32,
  },
  subtitle: {
    color: "#A8B5AC",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 24,
  },
  label: {
    color: "#DCE9E0",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 9,
  },
  input: {
    backgroundColor: "#142019",
    borderWidth: 1,
    borderColor: "#294333",
    color: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 15,
    marginBottom: 20,
    fontSize: 14,
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#142019",
    borderWidth: 1,
    borderColor: "#294333",
    borderRadius: 12,
    paddingHorizontal: 15,
    marginBottom: 4,
  },
  passwordInput: {
    flex: 1,
    color: "#FFFFFF",
    paddingVertical: 15,
    fontSize: 14,
  },
  passwordToggle: {
    color: "#27E879",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
    paddingLeft: 12,
    paddingVertical: 12,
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
  button: {
    backgroundColor: "#27E879",
    paddingVertical: 17,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  loadingContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  buttonText: {
    color: "#07120B",
    fontSize: 15,
    fontWeight: "900",
  },
  forgotPasswordButton: {
    alignSelf: "flex-end",
    marginTop: 14,
    paddingVertical: 4,
  },
  forgotPasswordLink: {
    color: "#27E879",
    fontSize: 12,
    fontWeight: "700",
  },
  registerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 22,
  },
  registerText: {
    color: "#A8B5AC",
    fontSize: 12,
  },
  registerLink: {
    color: "#27E879",
    fontSize: 12,
    fontWeight: "800",
  },
  footer: {
    color: "#63766A",
    textAlign: "center",
    fontSize: 9,
    letterSpacing: 1.4,
    marginTop: 30,
  },
});
