import { API_BASE_URL } from "../constants/api";
import {
    clearAuthSession,
    getToken as getStoredToken,
    saveAuthenticatedUserId,
    saveToken as saveStoredToken,
} from "./authStorage";
import type { MedicalDocument, DoctorAppointment, MedicalAccessGrant, MedicalPermissionUpdate } from "../../web/src/api/types";

export interface MobileMedicalDocumentUpload {
    patientId?: string;
    file: { uri: string; name: string; type: string };
    title: string;
    documentType: string;
    doctorName?: string;
    hospitalName?: string;
    documentDate?: string;
    notes?: string;
}

export type MobileAppointmentInput = {
    patientId?: string;
    doctorName?: string;
    appointmentDate?: string;
    hospitalName?: string | null;
    specialty?: string | null;
    address?: string | null;
    contactNumber?: string | null;
    notes?: string | null;
    status?: "UPCOMING" | "COMPLETED" | "CANCELLED";
};

export type UserRole = "PATIENT" | "CAREGIVER";

export type AuthUser = {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;

    age: number | null;

    phone: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    address: string | null;
    city: string | null;

    bloodGroup: string | null;
    medicalNotes: string | null;

    profileImageUrl: string | null;

    language: string;
    caregiverName: string | null;
    caregiverAccess: boolean;
    gpsSharing: boolean;
    textSize: string;

    createdAt: string;
    updatedAt: string;
};

type AuthResponse = {
    token: string;
    user: AuthUser;
};

const REQUEST_TIMEOUT_MS = 15000;

export type AuthRequestErrorCode =
    | "CONFIG"
    | "TIMEOUT"
    | "NETWORK"
    | "INVALID_CREDENTIALS"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "PAYLOAD_TOO_LARGE"
    | "UNSUPPORTED_MEDIA_TYPE"
    | "SERVER"
    | "HTTP"
    | "RESPONSE";

export type AuthRequestDiagnostics = {
    method: string;
    endpoint: string;
    responseContentType?: string;
    responseSource?: string;
    responseBody?: string;
};

export class AuthRequestError extends Error {
    constructor(
        message: string,
        readonly code: AuthRequestErrorCode,
        readonly status = 0,
        readonly diagnostics?: AuthRequestDiagnostics,
    ) {
        super(message);
        this.name = "AuthRequestError";
    }
}

async function request(
    endpoint: string,
    options: RequestInit = {},
) {
    if (!API_BASE_URL) {
        throw new AuthRequestError("SmritiCare API is not configured for this build.", "CONFIG");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    const method = (options.method || "GET").toUpperCase();
    const requestEndpoint = endpointPath(endpoint);
    const isMultipart = typeof FormData !== "undefined" && options.body instanceof FormData;
    const suppliedHeaders = normalizeHeaders(options.headers);
    if (isMultipart) {
        for (const key of Object.keys(suppliedHeaders)) {
            if (key.toLowerCase() === "content-type" || key.toLowerCase() === "content-length") delete suppliedHeaders[key];
        }
    }
    let response: Response;
    try {
        response = await fetch(
            `${API_BASE_URL}${endpoint}`,
            {
                ...options,
                signal: options.signal ?? controller.signal,
                headers: {
                    ...(!isMultipart ? { "Content-Type": "application/json" } : {}),
                    ...suppliedHeaders,
                },
            },
        );
    } catch (error: any) {
        if (error?.name === "AbortError") {
            throw new AuthRequestError(
                `The ${isLoginEndpoint(endpoint) ? "sign-in" : "request"} timed out after ${REQUEST_TIMEOUT_MS / 1000} seconds. Please retry when your connection is stable.`,
                "TIMEOUT",
                0,
                { method, endpoint: requestEndpoint },
            );
        }
        throw new AuthRequestError(
            "Could not reach the SmritiCare server. Check your internet connection and try again.",
            "NETWORK",
            0,
            { method, endpoint: requestEndpoint },
        );
    } finally {
        clearTimeout(timeoutId);
    }

    const contentType = response.headers?.get?.("content-type") || undefined;
    const responseSource = response.headers?.get?.("server") || response.headers?.get?.("via") || response.headers?.get?.("x-powered-by") || undefined;
    let responseText = "";
    let data: any = null;
    try {
        if (typeof response.text === "function") {
            responseText = await response.text();
            try { data = responseText ? JSON.parse(responseText) : null; } catch { data = null; }
        } else if (typeof response.json === "function") {
            data = await response.json();
            responseText = JSON.stringify(data);
        }
    } catch { data = null; }
    const diagnostics: AuthRequestDiagnostics = {
        method,
        endpoint: requestEndpoint,
        responseContentType: contentType,
        responseSource,
        responseBody: safeResponseExcerpt(data, responseText),
    };

    if (!response.ok) {
        if (response.status === 401) {
            throw new AuthRequestError(
                isLoginEndpoint(requestEndpoint) ? safeServerMessage(data?.message, "Email, password, or selected account type is incorrect.") : "Your session is no longer valid. Please sign in again.",
                isLoginEndpoint(requestEndpoint) ? "INVALID_CREDENTIALS" : "UNAUTHORIZED",
                response.status,
                diagnostics,
            );
        }

        if (response.status >= 500) {
            throw new AuthRequestError(
                "The SmritiCare server could not complete this request. Please try again shortly.",
                "SERVER",
                response.status,
                diagnostics,
            );
        }

        const httpErrors: Partial<Record<number, { code: AuthRequestErrorCode; message: string }>> = {
            403: { code: "FORBIDDEN", message: "You do not have permission to complete this action." },
            404: { code: "NOT_FOUND", message: "The server could not find this API route or record (404). If this continues, contact SmritiCare support." },
            413: { code: "PAYLOAD_TOO_LARGE", message: "This document upload exceeds the server's allowed request size. Choose a smaller file or contact support." },
            415: { code: "UNSUPPORTED_MEDIA_TYPE", message: "This file type is not supported. Choose a PDF, JPEG, or PNG file." },
        };
        const knownError = httpErrors[response.status];
        if (knownError) throw new AuthRequestError(knownError.message, knownError.code, response.status, diagnostics);

        throw new AuthRequestError(
            `The request was rejected (${response.status}). Please try again or contact support.`,
            "HTTP",
            response.status,
            diagnostics,
        );
    }

    if (data === null || typeof data !== "object") {
        throw new AuthRequestError(
            "The server returned an unreadable response. Please try again.",
            "RESPONSE",
            response.status,
            diagnostics,
        );
    }

    return data;
}

function endpointPath(value: string): string {
    try { return new URL(value, API_BASE_URL || "https://local.invalid").pathname; }
    catch { return value.split("?")[0]; }
}

function normalizeHeaders(headers: HeadersInit | undefined): Record<string, string> {
    if (!headers) return {};
    if (Array.isArray(headers)) return Object.fromEntries(headers);
    const result: Record<string, string> = {};
    const candidate = headers as Headers;
    if (typeof candidate.forEach === "function") {
        candidate.forEach((value, key) => { result[key] = value; });
        return result;
    }
    return { ...(headers as Record<string, string>) };
}

function isLoginEndpoint(path: string): boolean { return path === "/api/auth/login"; }

function safeResponseExcerpt(data: any, raw: string): string | undefined {
    if (!raw) return undefined;
    if (data && typeof data === "object") {
        const safe: Record<string, unknown> = {};
        if (typeof data.success === "boolean") safe.success = data.success;
        if (typeof data.code === "string") safe.code = data.code.slice(0, 80);
        if (Object.keys(safe).length) return JSON.stringify(safe);
    }
    return "[non-JSON response body omitted]";
}

function safeServerMessage(value: unknown, fallback: string): string {
    if (typeof value !== "string") return fallback;
    const message = value.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[redacted]").slice(0, 240);
    return message || fallback;
}

export async function saveToken(token: string) {
    await saveStoredToken(token);
}

export async function getToken() {
    return getStoredToken();
}

export async function clearToken() {
    await clearAuthSession();
}

export async function loginUser(
    email: string,
    password: string,
    role: UserRole,
): Promise<AuthResponse> {
    const data = await request(
        "/api/auth/login",
        {
            method: "POST",
            body: JSON.stringify({
                email,
                password,
                role,
            }),
        },
    );

    if (!data?.token || !data?.user) {
        throw new Error(
            "Invalid response from server",
        );
    }

    await saveToken(data.token);
    await saveAuthenticatedUserId(data.user.id);

    return data;
}

export async function signupUser(
    fullName: string,
    email: string,
    password: string,
    role: UserRole,
    age?: number,
    language?: string,
): Promise<AuthResponse> {
    const data = await request(
        "/api/auth/signup",
        {
            method: "POST",
            body: JSON.stringify({
                fullName,
                email,
                password,
                role,
                age,
                language,
            }),
        },
    );

    if (!data?.token || !data?.user) {
        throw new Error(
            "Invalid response from server",
        );
    }

    await saveToken(data.token);
    await saveAuthenticatedUserId(data.user.id);

    return data;
}

export async function patientLogin(
    email: string,
    password: string,
): Promise<AuthResponse> {
    return loginUser(
        email,
        password,
        "PATIENT",
    );
}

export async function caregiverLogin(
    email: string,
    password: string,
): Promise<AuthResponse> {
    return loginUser(
        email,
        password,
        "CAREGIVER",
    );
}

export async function patientSignup(
    fullName: string,
    email: string,
    password: string,
    age?: number,
    language?: string,
): Promise<AuthResponse> {
    return signupUser(
        fullName,
        email,
        password,
        "PATIENT",
        age,
        language,
    );
}

export async function caregiverSignup(
    fullName: string,
    email: string,
    password: string,
): Promise<AuthResponse> {
    return signupUser(
        fullName,
        email,
        password,
        "CAREGIVER",
    );
}

export async function getCurrentUser(
    token?: string,
): Promise<AuthUser> {
    const authToken =
        token || (await getToken());

    if (!authToken) {
        throw new Error(
            "No authentication token found",
        );
    }

    const data = await request(
        "/api/auth/me",
        {
            method: "GET",
            headers: {
                Authorization: `Bearer ${authToken}`,
            },
        },
    );

    if (!data?.user) {
        throw new Error(
            "Invalid response from server",
        );
    }

    return data.user;
}

export async function getCurrentPatient(
    token?: string,
): Promise<AuthUser> {
    const user = await getCurrentUser(token);

    if (user.role !== "PATIENT") {
        throw new Error(
            "This account is not a patient account",
        );
    }

    return user;
}

export async function getCurrentCaregiver(
    token?: string,
): Promise<AuthUser> {
    const user = await getCurrentUser(token);

    if (user.role !== "CAREGIVER") {
        throw new Error(
            "This account is not a caregiver account",
        );
    }

    return user;
}

const medicalJson = (body: unknown) => JSON.stringify(body);
const medicalPath = (id: string) => encodeURIComponent(id);
async function medicalRequest<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
    if (!token?.trim()) throw new AuthRequestError("Please sign in to continue.", "UNAUTHORIZED", 401, { method: (init.method || "GET").toUpperCase(), endpoint: endpointPath(path) });
    const response = await request(path, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
    if (!response || typeof response !== "object") throw new AuthRequestError("The server returned an unreadable medical response.", "RESPONSE");
    return response as T;
}

export const medicalApi = {
    listDocuments: (token: string, patientId?: string) => medicalRequest<{ success: boolean; documents: MedicalDocument[] }>(`/api/medical/documents${patientId ? `?patientId=${encodeURIComponent(patientId)}` : ""}`, token),
    getDocument: (token: string, id: string) => medicalRequest<{ success: boolean; document: MedicalDocument }>(`/api/medical/documents/${medicalPath(id)}`, token),
    uploadDocument: (token: string, input: MobileMedicalDocumentUpload) => {
        const form = new FormData();
        if (input.patientId) form.append("patientId", input.patientId);
        form.append("title", input.title); form.append("documentType", input.documentType);
        if (input.doctorName) form.append("doctorName", input.doctorName);
        if (input.hospitalName) form.append("hospitalName", input.hospitalName);
        if (input.documentDate) form.append("documentDate", input.documentDate);
        if (input.notes) form.append("notes", input.notes);
        form.append("file", { uri: input.file.uri, name: input.file.name, type: input.file.type } as unknown as Blob);
        return medicalRequest<{ success: boolean; document: MedicalDocument }>("/api/medical/documents/upload", token, { method: "POST", body: form });
    },
    getDocumentDownloadUrl: (token: string, id: string) => medicalRequest<{ success: boolean; document: MedicalDocument; url: string }>(`/api/medical/documents/${medicalPath(id)}/download`, token),
    updateDocument: (token: string, id: string, input: Partial<Pick<MedicalDocument, "title" | "documentType" | "doctorName" | "hospitalName" | "documentDate" | "notes">>) => medicalRequest<{ success: boolean; document: MedicalDocument }>(`/api/medical/documents/${medicalPath(id)}`, token, { method: "PUT", body: medicalJson(input) }),
    deleteDocument: (token: string, id: string) => medicalRequest<{ success: boolean; document: MedicalDocument }>(`/api/medical/documents/${medicalPath(id)}`, token, { method: "DELETE" }),
    createAppointment: (token: string, input: MobileAppointmentInput) => medicalRequest<{ success: boolean; appointment: DoctorAppointment }>("/api/medical/appointments", token, { method: "POST", body: medicalJson(input) }),
    listAppointments: (token: string, patientId?: string) => medicalRequest<{ success: boolean; appointments: DoctorAppointment[] }>(`/api/medical/appointments${patientId ? `?patientId=${encodeURIComponent(patientId)}` : ""}`, token),
    getAppointment: (token: string, id: string) => medicalRequest<{ success: boolean; appointment: DoctorAppointment }>(`/api/medical/appointments/${medicalPath(id)}`, token),
    updateAppointment: (token: string, id: string, input: MobileAppointmentInput) => medicalRequest<{ success: boolean; appointment: DoctorAppointment }>(`/api/medical/appointments/${medicalPath(id)}`, token, { method: "PUT", body: medicalJson(input) }),
    archiveAppointment: (token: string, id: string) => medicalRequest<{ success: boolean; appointment: DoctorAppointment }>(`/api/medical/appointments/${medicalPath(id)}`, token, { method: "DELETE" }),
    getMedicalAccess: (token: string) => medicalRequest<{ success: boolean; caregivers: MedicalAccessGrant[] }>("/api/medical/access", token),
    getPatientMedicalPermissions: (token: string, patientId: string) => medicalRequest<{ success: boolean; active: boolean; permissions: MedicalPermissionUpdate; grantedAt: string | null }>(`/api/medical/patients/${medicalPath(patientId)}/access`, token),
    grantMedicalAccess: (token: string, caregiverId: string, permissions: MedicalPermissionUpdate) => medicalRequest<{ success: boolean; grant: MedicalAccessGrant }>(`/api/medical/access/${medicalPath(caregiverId)}`, token, { method: "POST", body: medicalJson(permissions) }),
    updateMedicalAccess: (token: string, caregiverId: string, permissions: MedicalPermissionUpdate) => medicalRequest<{ success: boolean; grant: MedicalAccessGrant }>(`/api/medical/access/${medicalPath(caregiverId)}`, token, { method: "PUT", body: medicalJson(permissions) }),
    revokeMedicalAccess: (token: string, caregiverId: string) => medicalRequest<{ success: boolean; result: { revoked: boolean; alreadyRevoked?: boolean } }>(`/api/medical/access/${medicalPath(caregiverId)}`, token, { method: "DELETE" }),
};
