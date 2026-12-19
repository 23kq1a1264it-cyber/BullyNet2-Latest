
import React, { useState, useEffect, useRef } from "react";

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  Platform,
} from "react-native";

import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { apiFetch } from "@/config/api";

type AnalysisResult = {
  risk_level: string;
  category: string;
  risk_score: number;
  confidence: number;
  explanation?: string;
  recommendation?: string;
};

type AnalysisResponse = {
  result: AnalysisResult;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!isRecord(value)) return false;

  return (
    typeof value.risk_level === "string" &&
    typeof value.category === "string" &&
    typeof value.risk_score === "number" &&
    typeof value.confidence === "number" &&
    (value.explanation === undefined || typeof value.explanation === "string") &&
    (value.recommendation === undefined ||
      typeof value.recommendation === "string")
  );
}

function isAnalysisResponse(value: unknown): value is AnalysisResponse {
  return isRecord(value) && isAnalysisResult(value.result);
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

export default function AnalyzerScreen() {
  const router = useRouter();

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const requestId = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);

  const handleMessageChange = (nextMessage: string) => {
    requestId.current++;
    activeRequest.current?.abort();
    activeRequest.current = null;
    setMessage(nextMessage);
    setResult(null);
    setError("");
    setLoading(false);
  };

  const retryAnalysis = () => {
    requestId.current++;
    activeRequest.current?.abort();
    activeRequest.current = null;
    setResult(null);
    setError("");
    setLoading(false);
    setRetryCount((current) => current + 1);
  };

  // AUTOMATIC AI MESSAGE ANALYSIS
  useEffect(() => {
    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      return;
    }

    const currentRequest = requestId.current;
    const controller = new AbortController();
    activeRequest.current = controller;

    const timer = setTimeout(async () => {
      if (currentRequest !== requestId.current || controller.signal.aborted) {
        return;
      }

      setLoading(true);

      try {
        const token =
          Platform.OS === "web"
            ? await AsyncStorage.getItem("bullynet_token")
            : await SecureStore.getItemAsync("bullynet_token");

        if (currentRequest !== requestId.current || controller.signal.aborted) {
          return;
        }

        if (!token?.trim()) {
          router.replace("/login");
          throw new Error("Your session has expired. Please sign in again.");
        }

        const response = await apiFetch("/analyzer/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmedMessage,
          }),
        });

        if (currentRequest !== requestId.current || controller.signal.aborted) {
          return;
        }

        if (response.status === 401) {
          try {
            await clearStoredSession();
          } catch (clearError) {
            console.error("Unable to clear expired analyzer session:", clearError);
          }
          router.replace("/login");
          throw new Error("Your session has expired. Please sign in again.");
        }

        const payload: unknown = await response.json();

        if (!response.ok) {
          throw new Error(
            (isRecord(payload) &&
              (typeof payload.message === "string"
                ? payload.message
                : typeof payload.error === "string"
                  ? payload.error
                  : undefined)) ||
            "AI analysis failed"
          );
        }

        if (!isAnalysisResponse(payload)) {
          throw new Error("The analyzer response was invalid.");
        }

        if (currentRequest === requestId.current && !controller.signal.aborted) {
          setResult(payload.result);
        }
      } catch (err: unknown) {
        if (
          currentRequest === requestId.current &&
          !controller.signal.aborted
        ) {
          setResult(null);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to connect to AI server."
          );
        }
      } finally {
        if (
          currentRequest === requestId.current &&
          !controller.signal.aborted
        ) {
          setLoading(false);
        }
        if (activeRequest.current === controller) {
          activeRequest.current = null;
        }
      }
    }, 1000);

    return () => {
      clearTimeout(timer);
      controller.abort();
      if (activeRequest.current === controller) {
        activeRequest.current = null;
      }
    };

  }, [message, retryCount, router]);

  const getRisk = () => {
    return String(
      result?.risk_level ||
      result?.category ||
      "Unknown"
    );
  };

  const risk = getRisk();

  const getRiskColor = () => {
    const value = risk.toLowerCase();

    if (
      value.includes("severe") ||
      value.includes("high")
    ) {
      return "#FF5364";
    }

    if (
      value.includes("cyberbullying") ||
      value.includes("offensive") ||
      value.includes("medium")
    ) {
      return "#FFB547";
    }

    if (value.includes("safe") || value.includes("low")) {
      return "#27E879";
    }

    return "#FFFFFF";
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        {/* HEADER */}

        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.replace("/dashboard")}
          >
            <Text style={styles.back}>← Dashboard</Text>
          </TouchableOpacity>

          <Text style={styles.brand}>
            BullyNet <Text style={styles.green}>2.0</Text>
          </Text>
        </View>

        {/* TITLE */}

        <Text style={styles.heading}>
          AI Message Analyzer
        </Text>

        <Text style={styles.subtitle}>
          Automatic AI-powered cyberbullying detection.
          Type or paste a message to analyze.
        </Text>

        {/* INPUT */}

        <View style={styles.inputCard}>
          <View style={styles.inputHeader}>
            <Text style={styles.label}>
              Message Input
            </Text>

            <Text style={styles.live}>
              ● LIVE AI
            </Text>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Type or paste your message here..."
            placeholderTextColor="#819087"
            multiline
            textAlignVertical="top"
            maxLength={5000}
            autoCapitalize="sentences"
            value={message}
            onChangeText={handleMessageChange}
          />

          <Text style={styles.counter}>
            {message.length}/5000 characters
          </Text>
        </View>

        {/* ANALYSIS STATUS */}

        {loading && (
          <View style={styles.loadingCard}>
            <ActivityIndicator
              size="small"
              color="#27E879"
            />

            <Text style={styles.loadingText}>
              AI is analyzing your message...
            </Text>
          </View>
        )}

        {error !== "" && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              ⚠️ {error}
            </Text>
            <Text style={styles.errorHint}>
              Check whether your Flask backend is running
              and the analyzer endpoint is available.
            </Text>
            {message.trim().length > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={retryAnalysis}
                style={styles.retryButton}
              >
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* RESULT */}

        {result && !loading && (
          <View style={styles.resultCard}>

            <Text style={styles.resultHeading}>
              AI Analysis Result
            </Text>

            <View style={styles.riskBox}>
              <Text style={styles.resultLabel}>
                Risk Classification
              </Text>

              <Text
                style={[
                  styles.riskText,
                  { color: getRiskColor() },
                ]}
              >
                {risk}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Risk Score
              </Text>

              <Text style={styles.detailValue}>
                {result.risk_score}%
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Confidence Score
              </Text>

              <Text style={styles.detailValue}>
                {result.confidence}%
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Detection Category
              </Text>

              <Text style={styles.detailValue}>
                {result.category}
              </Text>
            </View>

            <Text style={styles.explanationTitle}>
              AI Explanation
            </Text>

            <Text style={styles.explanation}>
              {result.explanation ||
                "No explanation available."}
            </Text>

            {result.recommendation && (
              <>
                <Text style={styles.explanationTitle}>Recommendation</Text>
                <Text style={styles.explanation}>
                  {result.recommendation}
                </Text>
              </>
            )}

            <View style={styles.statusBox}>
              <Text style={styles.statusText}>
                ✓ AI Analysis Completed
              </Text>
            </View>

          </View>
        )}

        {/* EMPTY STATE */}

        {!result && !loading && !error && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>🛡️</Text>

            <Text style={styles.emptyTitle}>
              AI Protection Active
            </Text>

            <Text style={styles.emptyText}>
              Enter a message above. BullyNet AI will
              automatically analyze it.
            </Text>
          </View>
        )}

        {/* CLEAR BUTTON */}

        {message.length > 0 && (
          <TouchableOpacity
            style={styles.clearButton}
            onPress={() => handleMessageChange("")}
          >
            <Text style={styles.clearText}>
              Clear Message
            </Text>
          </TouchableOpacity>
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
    backgroundColor: "#080D0B",
    paddingHorizontal: 20,
  },

  header: {
    marginTop: 50,
    marginBottom: 30,
  },

  back: {
    color: "#27E879",
    fontSize: 13,
    marginBottom: 20,
  },

  brand: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
  },

  green: {
    color: "#27E879",
  },

  heading: {
    color: "#FFFFFF",
    fontSize: 26,
    fontWeight: "900",
  },

  subtitle: {
    color: "#A8B5AC",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 25,
  },

  inputCard: {
    backgroundColor: "#142019",
    borderWidth: 1,
    borderColor: "#294333",
    borderRadius: 16,
    padding: 17,
  },

  inputHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },

  label: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },

  live: {
    color: "#27E879",
    fontSize: 10,
    fontWeight: "900",
  },

  input: {
    minHeight: 160,
    color: "#FFFFFF",
    fontSize: 15,
    lineHeight: 23,
  },

  counter: {
    color: "#81968A",
    fontSize: 11,
    textAlign: "right",
    marginTop: 10,
  },

  loadingCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#142019",
    padding: 17,
    borderRadius: 13,
    marginTop: 20,
  },

  loadingText: {
    color: "#27E879",
    marginLeft: 12,
    fontSize: 13,
    fontWeight: "700",
  },

  errorCard: {
    backgroundColor: "#32191C",
    padding: 17,
    borderRadius: 13,
    marginTop: 20,
  },

  errorText: {
    color: "#FF6978",
    fontWeight: "800",
  },

  errorHint: {
    color: "#D8B5B8",
    marginTop: 8,
    fontSize: 12,
    lineHeight: 18,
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

  resultCard: {
    backgroundColor: "#142019",
    borderWidth: 1,
    borderColor: "#294333",
    borderRadius: 16,
    padding: 18,
    marginTop: 22,
  },

  resultHeading: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    marginBottom: 20,
  },

  riskBox: {
    backgroundColor: "#203A29",
    padding: 17,
    borderRadius: 12,
    marginBottom: 15,
  },

  resultLabel: {
    color: "#A8B5AC",
    fontSize: 12,
  },

  riskText: {
    fontSize: 23,
    fontWeight: "900",
    marginTop: 10,
  },

  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#294333",
  },

  detailLabel: {
    color: "#A8B5AC",
    fontSize: 12,
  },

  detailValue: {
    color: "#27E879",
    fontSize: 13,
    fontWeight: "800",
  },

  explanationTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    marginTop: 22,
  },

  explanation: {
    color: "#A8B5AC",
    fontSize: 13,
    lineHeight: 22,
    marginTop: 10,
  },

  statusBox: {
    backgroundColor: "#203A29",
    padding: 13,
    borderRadius: 10,
    marginTop: 20,
  },

  statusText: {
    color: "#27E879",
    fontWeight: "800",
    textAlign: "center",
  },

  emptyCard: {
    backgroundColor: "#12271B",
    borderWidth: 1,
    borderColor: "#245536",
    borderRadius: 15,
    padding: 25,
    alignItems: "center",
    marginTop: 22,
  },

  emptyIcon: {
    fontSize: 40,
  },

  emptyTitle: {
    color: "#27E879",
    fontSize: 17,
    fontWeight: "900",
    marginTop: 15,
  },

  emptyText: {
    color: "#A8B5AC",
    fontSize: 12,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 10,
  },

  clearButton: {
    backgroundColor: "#203A29",
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 20,
  },

  clearText: {
    color: "#27E879",
    fontWeight: "800",
  },

  footer: {
    color: "#63766A",
    textAlign: "center",
    fontSize: 9,
    letterSpacing: 1,
    marginTop: 35,
    marginBottom: 30,
  },
});
