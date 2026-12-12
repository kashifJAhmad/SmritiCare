import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  clearAuthSession,
  getAuthRole,
  getAuthenticatedUserId,
  getToken,
  saveAuthSession,
  saveAuthenticatedUserId,
  saveToken,
} from "../authStorage";

jest.mock("@react-native-async-storage/async-storage", () => {
  let store: Record<string, string> = {};
  return {
    setItem: jest.fn(async (key: string, value: string) => {
      store[key] = value;
    }),
    getItem: jest.fn(async (key: string) => store[key] ?? null),
    removeItem: jest.fn(async (key: string) => {
      delete store[key];
    }),
    clear: jest.fn(async () => {
      store = {};
    }),
  };
});

describe("authStorage", () => {
  beforeEach(async () => {
    await (AsyncStorage as any).clear();
    jest.clearAllMocks();
  });

  it("saves and retrieves JWT token", async () => {
    await saveToken("test-jwt-token");
    expect(await getToken()).toBe("test-jwt-token");
  });

  it("saves and clears auth session including role and userId", async () => {
    await saveAuthSession("jwt-123", "patient");
    await saveAuthenticatedUserId("user-456");

    expect(await getToken()).toBe("jwt-123");
    expect(await getAuthRole()).toBe("patient");
    expect(await getAuthenticatedUserId()).toBe("user-456");

    await clearAuthSession();

    expect(await getToken()).toBeNull();
    expect(await getAuthRole()).toBeNull();
    expect(await getAuthenticatedUserId()).toBeNull();
  });
});
