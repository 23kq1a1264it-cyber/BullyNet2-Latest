import * as Device from "expo-device";
import { Platform } from "react-native";

const API_URL = process.env.EXPO_PUBLIC_API_URL?.trim();
const WEB_API_URL = process.env.EXPO_PUBLIC_API_URL_WEB?.trim();
const ANDROID_EMULATOR_API_URL =
  process.env.EXPO_PUBLIC_API_URL_ANDROID_EMULATOR?.trim();
const IOS_SIMULATOR_API_URL =
  process.env.EXPO_PUBLIC_API_URL_IOS_SIMULATOR?.trim();
const DEVICE_API_URL = process.env.EXPO_PUBLIC_API_URL_DEVICE?.trim();

export function getApiBaseUrl(): string {
  const platformApiUrl =
    Platform.OS === "web"
      ? WEB_API_URL
      : Platform.OS === "android"
        ? Device.isDevice
          ? DEVICE_API_URL
          : ANDROID_EMULATOR_API_URL
        : Platform.OS === "ios"
          ? Device.isDevice
            ? DEVICE_API_URL
            : IOS_SIMULATOR_API_URL
          : undefined;

  const baseUrl = API_URL || platformApiUrl;

  if (!baseUrl) {
    const requiredVariable =
      Platform.OS === "android" && !Device.isDevice
        ? "EXPO_PUBLIC_API_URL_ANDROID_EMULATOR"
        : Platform.OS === "ios" && !Device.isDevice
          ? "EXPO_PUBLIC_API_URL_IOS_SIMULATOR"
          : Platform.OS === "web"
            ? "EXPO_PUBLIC_API_URL_WEB"
            : "EXPO_PUBLIC_API_URL_DEVICE";

    throw new Error(
      `API URL is not configured. Set ${requiredVariable} in mobile/.env.local.`
    );
  }

  return baseUrl.replace(/\/+$/, "");
}

export async function apiFetch(
  path: string,
  options?: RequestInit
): Promise<Response> {
  const baseUrl = getApiBaseUrl();

  try {
    return await fetch(`${baseUrl}${path}`, options);
  } catch (error) {
    if (options?.signal?.aborted) {
      throw error;
    }

    throw new Error(
      `Cannot reach the BullyNet API at ${baseUrl}. Check that Flask is running, the device can reach this address, and both devices are on the same network.`
    );
  }
}
