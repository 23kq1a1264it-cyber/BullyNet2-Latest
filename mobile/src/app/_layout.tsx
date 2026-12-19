
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Stack, usePathname, useRouter } from "expo-router";

function SessionGate({ pathname }: { pathname: string }) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let active = true;

    const verifySession = async () => {
      try {
        const token =
          Platform.OS === "web"
            ? await AsyncStorage.getItem("bullynet_token")
            : await SecureStore.getItemAsync("bullynet_token");

        if (!active) return;

        if (!token?.trim()) {
          router.replace("/login");
          return;
        }

        setAuthorized(true);
      } catch (error) {
        console.error("Session verification failed:", error);
        if (active) {
          router.replace("/login");
        }
      }
    };

    void verifySession();

    return () => {
      active = false;
    };
  }, [pathname, router]);

  if (authorized) return null;

  return (
    <View style={styles.loadingOverlay}>
      <ActivityIndicator size="large" color="#27E879" />
    </View>
  );
}

export default function RootLayout() {
  const pathname = usePathname();
  const isPublicRoute = ["/", "/login", "/register", "/forgot-password"].includes(
    pathname
  );

  return (
    <View style={styles.container}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: {
            backgroundColor: "#080D0B",
          },
        }}
      />
      {!isPublicRoute && <SessionGate key={pathname} pathname={pathname} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#080D0B",
  },
});
