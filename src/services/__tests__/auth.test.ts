const mockSaveToken = jest.fn(async (_token?: string) => undefined);
const mockSaveUserId = jest.fn(async (_userId?: string) => undefined);
const mockClearSession = jest.fn(async () => undefined);
const mockGetToken = jest.fn(async () => null);

jest.mock("../authStorage", () => ({
  clearAuthSession: () => mockClearSession(),
  getToken: () => mockGetToken(),
  saveAuthenticatedUserId: (userId: string) => mockSaveUserId(userId),
  saveToken: (token: string) => mockSaveToken(token),
}));

jest.mock("react-native", () => ({ Platform: { OS: "android" } }));
jest.mock("../../constants/api", () => ({ API_BASE_URL: "https://smriticare-api.duckdns.org" }));

import { AuthRequestError, patientLogin } from "../auth";

const mockFetch = jest.fn();
const originalFetch = global.fetch;

describe("mobile authentication requests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = mockFetch as typeof fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it("sends the existing patient login contract over the configured API", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ token: "test-token", user: { id: "patient-id" } }),
    });

    await patientLogin("patient@example.test", "test-password");

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/auth\/login$/),
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "patient@example.test", password: "test-password", role: "PATIENT" }),
        signal: expect.any(AbortSignal),
      }),
    );
    expect(mockSaveToken).toHaveBeenCalledWith("test-token");
    expect(mockSaveUserId).toHaveBeenCalledWith("patient-id");
  });

  it("distinguishes invalid credentials from network failures", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ success: false, message: "Invalid email or password" }),
    });

    await expect(patientLogin("patient@example.test", "wrong-password"))
      .rejects.toMatchObject({ code: "INVALID_CREDENTIALS", status: 401, message: "Invalid email or password" });
  });

  it("reports server failures separately", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 503, json: async () => ({ message: "private server detail" }) });

    await expect(patientLogin("patient@example.test", "test-password"))
      .rejects.toMatchObject({ code: "SERVER", status: 503 });
  });

  it("reports fetch/network failures separately", async () => {
    mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(patientLogin("patient@example.test", "test-password"))
      .rejects.toMatchObject({ code: "NETWORK", status: 0 });
  });

  it("identifies the configured 15-second request timeout", async () => {
    jest.useFakeTimers();
    mockFetch.mockImplementation((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener("abort", () => reject(Object.assign(new Error("Aborted"), { name: "AbortError" })));
    }));

    const login = patientLogin("patient@example.test", "test-password");
    const timeoutAssertion = expect(login).rejects.toMatchObject({
      code: "TIMEOUT",
      message: expect.stringContaining("timed out after 15 seconds"),
    } satisfies Partial<AuthRequestError>);
    await jest.advanceTimersByTimeAsync(15000);

    await timeoutAssertion;
  });
});
