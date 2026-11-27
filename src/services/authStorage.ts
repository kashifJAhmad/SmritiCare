import AsyncStorage from "@react-native-async-storage/async-storage";

const TOKEN_KEY = "@smriticCare_auth_token";
const ROLE_KEY = "@smriticCare_auth_role";
const USER_ID_KEY = "@smriticCare_auth_user_id";

export type AuthRole = "patient" | "caregiver";

export async function saveToken(token: string): Promise<void> {
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

export async function getToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function removeToken(): Promise<void> {
  await Promise.all([AsyncStorage.removeItem(TOKEN_KEY), AsyncStorage.removeItem(USER_ID_KEY)]);
}

export async function saveAuthenticatedUserId(userId: string): Promise<void> {
  await AsyncStorage.setItem(USER_ID_KEY, userId);
}

export async function getAuthenticatedUserId(): Promise<string | null> {
  return AsyncStorage.getItem(USER_ID_KEY);
}

export async function removeAuthenticatedUserId(): Promise<void> {
  await AsyncStorage.removeItem(USER_ID_KEY);
}

export async function saveAuthSession(
  token: string,
  role: AuthRole,
): Promise<void> {
  await Promise.all([AsyncStorage.setItem(TOKEN_KEY, token), AsyncStorage.setItem(ROLE_KEY, role)]);
}

export async function getAuthRole(): Promise<AuthRole | null> {
  const role = await AsyncStorage.getItem(ROLE_KEY);

  if (role === "patient" || role === "caregiver") {
    return role;
  }

  return null;
}

export async function clearAuthSession(): Promise<void> {
  await Promise.all([AsyncStorage.removeItem(TOKEN_KEY), AsyncStorage.removeItem(ROLE_KEY), AsyncStorage.removeItem(USER_ID_KEY)]);
}
