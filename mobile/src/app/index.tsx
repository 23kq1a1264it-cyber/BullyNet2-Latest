
import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";

export default function Index() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* LOGO */}
        <View style={styles.logoSection}>
          <View style={styles.logoBox}>
            <Text style={styles.logo}>🛡️</Text>
          </View>

          <Text style={styles.brand}>
            BullyNet <Text style={styles.green}>2.0</Text>
          </Text>

          <Text style={styles.tagline}>
            AI-POWERED CYBERBULLYING DETECTION
          </Text>
        </View>

        {/* MAIN CONTENT */}
        <View style={styles.content}>
          <Text style={styles.heading}>
            Make Social Media
          </Text>

          <Text style={styles.headingGreen}>
            Safer for Everyone.
          </Text>

          <Text style={styles.description}>
            Detect harmful messages, prevent cyberbullying
            and build a safer digital community with
            Artificial Intelligence.
          </Text>

          {/* FEATURES */}
          <View style={styles.features}>
            <Text style={styles.feature}>
              ✓  AI-Powered Detection
            </Text>

            <Text style={styles.feature}>
              ✓  Smart Risk Classification
            </Text>

            <Text style={styles.feature}>
              ✓  Real-Time Analysis
            </Text>
          </View>

          {/* GET STARTED */}
          <TouchableOpacity
            style={styles.button}
            activeOpacity={0.8}
            onPress={() => router.push("/login" as any)}
          >
            <Text style={styles.buttonText}>
              Get Started →
            </Text>
          </TouchableOpacity>

          <Text style={styles.footer}>
            PROTECTING DIGITAL COMMUNITIES
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080D0B",
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: "space-around",
    paddingHorizontal: 28,
    paddingTop: 45,
    paddingBottom: 35,
  },

  logoSection: {
    alignItems: "center",
    marginBottom: 50,
  },

  logoBox: {
    width: 105,
    height: 105,
    borderRadius: 30,
    backgroundColor: "#12271B",
    borderWidth: 2,
    borderColor: "#27E879",
    justifyContent: "center",
    alignItems: "center",
  },

  logo: {
    fontSize: 55,
  },

  brand: {
    color: "#FFFFFF",
    fontSize: 36,
    fontWeight: "900",
    marginTop: 22,
  },

  green: {
    color: "#27E879",
  },

  tagline: {
    color: "#81968A",
    fontSize: 10,
    letterSpacing: 2,
    marginTop: 10,
    textAlign: "center",
  },

  content: {
    marginBottom: 20,
  },

  heading: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
  },

  headingGreen: {
    color: "#27E879",
    fontSize: 30,
    fontWeight: "800",
    marginTop: 5,
  },

  description: {
    color: "#A8B5AC",
    fontSize: 14,
    lineHeight: 24,
    marginTop: 20,
  },

  features: {
    marginTop: 25,
    gap: 15,
  },

  feature: {
    color: "#DCE9E0",
    fontSize: 14,
    fontWeight: "600",
  },

  button: {
    backgroundColor: "#27E879",
    paddingVertical: 18,
    borderRadius: 15,
    alignItems: "center",
    marginTop: 35,
  },

  buttonText: {
    color: "#07120B",
    fontSize: 17,
    fontWeight: "900",
  },

  footer: {
    color: "#63766A",
    fontSize: 10,
    letterSpacing: 2,
    textAlign: "center",
    marginTop: 25,
  },
});
