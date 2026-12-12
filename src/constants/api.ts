import { Platform } from "react-native";

const DEVELOPMENT_API_BASE_URL = Platform.OS === "android"
  ? "http://10.0.2.2:5000"
  : "http://localhost:5000";

const DEFAULT_PRODUCTION_API_BASE_URL = "https://smriticare-api.duckdns.org";

function getProductionApiBaseUrl(): string {
  const configured =
    process.env.SMRITICARE_API_BASE_URL?.trim() ||
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
    DEFAULT_PRODUCTION_API_BASE_URL;

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new Error("API base URL must be a valid HTTPS origin.");
  }

  if (url.protocol !== "https:" || url.username || url.password || (url.pathname !== "/" && url.pathname !== "") || url.search || url.hash) {
    throw new Error("API base URL must be an HTTPS origin without credentials, path, query, or fragment.");
  }

  return url.origin;
}

export const API_BASE_URL = __DEV__
  ? DEVELOPMENT_API_BASE_URL
  : getProductionApiBaseUrl();
