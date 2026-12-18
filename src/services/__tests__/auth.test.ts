const mockSaveToken = jest.fn(async (_token?: string) => undefined);
const mockSaveUserId = jest.fn(async (_userId?: string) => undefined);
const mockClearSession = jest.fn(async () => undefined);
const mockGetToken = jest.fn<Promise<string | null>, []>(async () => null);

jest.mock("../authStorage", () => ({
  clearAuthSession: () => mockClearSession(),
  getToken: () => mockGetToken(),
  saveAuthenticatedUserId: (userId: string) => mockSaveUserId(userId),
  saveToken: (token: string) => mockSaveToken(token),
}));

jest.mock("react-native", () => ({ Platform: { OS: "android" } }));
jest.mock("../../constants/api", () => ({ API_BASE_URL: "https://smriticare-api.duckdns.org" }));

import { AuthRequestError, medicalApi, patientLogin } from "../auth";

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

  it.each([
    [403, "FORBIDDEN", "You do not have permission"],
    [404, "NOT_FOUND", "API route or record (404)"],
    [413, "PAYLOAD_TOO_LARGE", "exceeds the server's allowed request size"],
    [415, "UNSUPPORTED_MEDIA_TYPE", "not supported"],
    [500, "SERVER", "could not complete this request"],
  ])("maps upload HTTP %i to a useful non-authentication error", async (status, code, message) => {
    mockGetToken.mockResolvedValue("session-token");
    mockFetch.mockResolvedValue({ ok: false, status, headers: { get: (name: string) => name === "content-type" ? "text/html" : null }, text: async () => "<html>proxy error</html>" });
    const file = { uri: "file:///private/test.pdf", name: "test.pdf", type: "application/pdf" };
    await expect(medicalApi.uploadDocument("session-token", { file, title: "Test", documentType: "Prescription" }))
      .rejects.toMatchObject({ code, status, message: expect.stringContaining(message), diagnostics: expect.objectContaining({ method: "POST", endpoint: "/api/medical/documents/upload", responseContentType: "text/html", responseBody: "[non-JSON response body omitted]" }) });
  });

  it("rejects a missing medical token before making a network request", async () => {
    const before = mockFetch.mock.calls.length;
    await expect(medicalApi.listDocuments(""))
      .rejects.toMatchObject({ code: "UNAUTHORIZED", status: 401 });
    expect(mockFetch).toHaveBeenCalledTimes(before);
  });

  it("keeps the medical upload route and bearer token while leaving multipart headers to fetch", async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 201, json: async () => ({ success: true, document: { id: "doc-1" } }) });
    await medicalApi.uploadDocument("session-token", {
      file: { uri: "file:///private/test.pdf", name: "test.pdf", type: "application/pdf" },
      title: "Test", documentType: "Prescription",
    });
    const [url, options] = mockFetch.mock.calls.at(-1) as [string, RequestInit];
    expect(url).toMatch(/\/api\/medical\/documents\/upload$/);
    expect(options.method).toBe("POST");
    expect(Object.entries(options.headers as Record<string, string>).find(([key]) => key.toLowerCase() === "authorization")?.[1]).toBe("Bearer session-token");
    expect(Object.keys(options.headers as object).some((key) => key.toLowerCase() === "content-type" || key.toLowerCase() === "content-length")).toBe(false);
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
