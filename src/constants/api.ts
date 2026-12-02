import { Platform } from "react-native";

const DEVELOPMENT_API_BASE_URL = Platform.OS === "android"
  ? "http://10.0.2.2:5000"
  : "http://localhost:5000";

// The EC2 reverse proxy currently serves the API over public HTTP on port 80.
// Replace this with the owned HTTPS API hostname when TLS is provisioned.
const PRODUCTION_API_BASE_URL = "http://43.204.221.160";

export const API_BASE_URL = __DEV__
  ? DEVELOPMENT_API_BASE_URL
  : PRODUCTION_API_BASE_URL;
