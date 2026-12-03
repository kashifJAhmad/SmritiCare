import type {
  AlertItem,
  AuthResponse,
  CaregiverConnection,
  EmergencyContact,
  MemoryInput,
  MemoryItem,
  TaskInput,
  TaskItem,
  UpdateProfileInput,
  UserProfile,
  UserRole,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly code: "CONFIG" | "NETWORK" | "HTTP" = "HTTP",
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getApiOrigin(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  const value = configured || (import.meta.env.DEV ? "http://localhost:5000" : "");

  if (!value) {
    throw new ApiError(
      "The SmritiCare API address is not configured. Set VITE_API_BASE_URL to your HTTPS backend origin in Vercel.",
      0,
      "CONFIG",
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ApiError("VITE_API_BASE_URL must be a valid URL origin.", 0, "CONFIG");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ApiError("VITE_API_BASE_URL must use HTTP or HTTPS.", 0, "CONFIG");
  }

  if (url.username || url.password || (url.pathname !== "/" && url.pathname !== "")) {
    throw new ApiError("VITE_API_BASE_URL must be an origin only, without credentials or a path.", 0, "CONFIG");
  }

  if (import.meta.env.PROD && url.protocol !== "https:") {
    throw new ApiError(
      "Production API requests require HTTPS. Add a TLS-enabled API hostname to VITE_API_BASE_URL.",
      0,
      "CONFIG",
    );
  }

  return url.origin;
}

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${getApiOrigin()}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      "Could not reach the SmritiCare API. Check that the backend is running and its HTTPS address is configured.",
      0,
      "NETWORK",
    );
  }

  const body = await response.json().catch(() => null) as ({ message?: string } & Record<string, unknown>) | null;
  if (!response.ok) {
    throw new ApiError(body?.message || `The API request failed (${response.status}).`, response.status, "HTTP");
  }

  if (body === null) {
    throw new ApiError("The API returned an unreadable response.", response.status, "HTTP");
  }

  return body as T;
}

const jsonBody = (body: unknown): string => JSON.stringify(body);
const itemPath = (base: string, id: string): string => `${base}/${encodeURIComponent(id)}`;

export const api = {
  health: () => request<{ success: boolean; message: string }>("/api/health"),

  login: (input: { email: string; password: string; role: UserRole }) =>
    request<AuthResponse>("/api/auth/login", undefined, { method: "POST", body: jsonBody(input) }),

  signup: (input: { fullName: string; email: string; password: string; role: UserRole; language: string }) =>
    request<AuthResponse>("/api/auth/signup", undefined, { method: "POST", body: jsonBody(input) }),

  me: (token: string) => request<{ success: boolean; user: UserProfile }>("/api/auth/me", token),

  updateMe: (token: string, input: UpdateProfileInput) =>
    request<{ success: boolean; user: UserProfile }>("/api/auth/me", token, { method: "PUT", body: jsonBody(input) }),

  tasks: (token: string) => request<{ success: boolean; tasks: TaskItem[] }>("/api/tasks", token),

  patientTasks: (token: string, patientId: string) =>
    request<{ success: boolean; tasks: TaskItem[] }>(`/api/tasks/patient/${encodeURIComponent(patientId)}`, token),

  createTask: (token: string, input: TaskInput, patientId?: string) =>
    request<{ success: boolean; task: TaskItem }>(
      patientId ? `/api/tasks/patient/${encodeURIComponent(patientId)}` : "/api/tasks",
      token,
      { method: "POST", body: jsonBody(input) },
    ),

  updateTask: (token: string, taskId: string, input: TaskInput, patientId?: string) =>
    request<{ success: boolean; task: TaskItem }>(
      patientId
        ? `/api/tasks/patient/${encodeURIComponent(patientId)}/${encodeURIComponent(taskId)}`
        : itemPath("/api/tasks", taskId),
      token,
      { method: "PUT", body: jsonBody(input) },
    ),

  completeTask: (token: string, taskId: string, patientId?: string) =>
    request<{ success: boolean; task: TaskItem }>(
      patientId
        ? `/api/tasks/patient/${encodeURIComponent(patientId)}/${encodeURIComponent(taskId)}/complete`
        : `${itemPath("/api/tasks", taskId)}/complete`,
      token,
      { method: "PATCH" },
    ),

  deleteTask: (token: string, taskId: string, patientId?: string) =>
    request<{ success: boolean; message: string }>(
      patientId
        ? `/api/tasks/patient/${encodeURIComponent(patientId)}/${encodeURIComponent(taskId)}`
        : itemPath("/api/tasks", taskId),
      token,
      { method: "DELETE" },
    ),

  memories: (token: string) => request<{ success: boolean; memories: MemoryItem[] }>("/api/memories", token),

  patientMemories: (token: string, patientId: string) =>
    request<{ success: boolean; memories: MemoryItem[] }>(`/api/memories/patient/${encodeURIComponent(patientId)}`, token),

  createMemory: (token: string, input: MemoryInput) =>
    request<{ success: boolean; memory: MemoryItem }>("/api/memories", token, { method: "POST", body: jsonBody(input) }),

  updateMemory: (token: string, memoryId: string, input: MemoryInput) =>
    request<{ success: boolean; memory: MemoryItem }>(itemPath("/api/memories", memoryId), token, { method: "PUT", body: jsonBody(input) }),

  deleteMemory: (token: string, memoryId: string) =>
    request<{ success: boolean; message: string }>(itemPath("/api/memories", memoryId), token, { method: "DELETE" }),

  uploadMemory: (token: string, input: { title: string; description: string; category: string; type: "photo" | "voice"; file: File }) => {
    const form = new FormData();
    form.set("title", input.title);
    form.set("description", input.description);
    form.set("category", input.category);
    form.set("type", input.type);
    form.set("file", input.file);
    return request<{ success: boolean; memory: MemoryItem }>("/api/memories/upload", token, { method: "POST", body: form });
  },

  alerts: (token: string) => request<{ success: boolean; alerts: AlertItem[] }>("/api/alerts", token),

  acknowledgeAlert: (token: string, alertId: string) =>
    request<{ success: boolean; alert: AlertItem }>(`${itemPath("/api/alerts", alertId)}/acknowledge`, token, { method: "POST" }),

  resolveAlert: (token: string, alertId: string) =>
    request<{ success: boolean; alert: AlertItem }>(`${itemPath("/api/alerts", alertId)}/resolve`, token, { method: "POST" }),

  contacts: (token: string) => request<{ success: boolean; contacts: EmergencyContact[] }>("/api/emergency-contacts", token),

  createContact: (token: string, input: Pick<EmergencyContact, "name" | "relationship" | "phone">) =>
    request<{ success: boolean; contact: EmergencyContact }>("/api/emergency-contacts", token, { method: "POST", body: jsonBody(input) }),

  patients: (token: string) => request<{ success: boolean; patients: CaregiverConnection[] }>("/api/caregiver-connections/patients", token),

  caregiver: (token: string) => request<{ success: boolean; caregiver: CaregiverConnection | null }>("/api/caregiver-connections/caregiver", token),

  patientCode: (token: string) => request<{ success: boolean; patientCode: string }>("/api/caregiver-connections/patient-code", token),

  connectPatient: (token: string, patientCode: string) =>
    request<{ success: boolean; connection: CaregiverConnection }>("/api/caregiver-connections/connect-patient", token, { method: "POST", body: jsonBody({ patientCode }) }),

  connectCaregiver: (token: string, code: string) =>
    request<{ success: boolean; connection: CaregiverConnection }>("/api/caregiver-connections/connect", token, { method: "POST", body: jsonBody({ code }) }),
};
