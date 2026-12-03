import { Platform } from "react-native";

const DEVELOPMENT_API_BASE_URL = Platform.OS === "android"
  ? "http://10.0.2.2:5000"
  : "http://localhost:5000";

function getProductionApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (!configured) {
    throw new Error("Set EXPO_PUBLIC_API_BASE_URL to the HTTPS SmritiCare API origin before a production mobile build.");
  }

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must be a valid HTTPS origin.");
  }

  if (url.protocol !== "https:" || url.username || url.password || (url.pathname !== "/" && url.pathname !== "") || url.search || url.hash) {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must be an HTTPS origin without credentials, path, query, or fragment.");
  }

  return url.origin;
}

export const API_BASE_URL = __DEV__
  ? DEVELOPMENT_API_BASE_URL
  : getProductionApiBaseUrl();
