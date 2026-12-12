import { API_BASE_URL } from "../constants/api";
import {
    clearAuthSession,
    getToken as getStoredToken,
    removeAuthenticatedUserId,
    saveAuthenticatedUserId,
    saveToken as saveStoredToken,
} from "./authStorage";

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

async function request(
    endpoint: string,
    options: RequestInit = {},
) {
    if (!API_BASE_URL) {
        throw new Error("Production API base URL is not configured.");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
        response = await fetch(
            `${API_BASE_URL}${endpoint}`,
            {
                ...options,
                signal: options.signal ?? controller.signal,
                headers: {
                    "Content-Type": "application/json",
                    ...(options.headers || {}),
                },
            },
        );
    } catch (error: any) {
        if (error?.name === "AbortError") {
            throw new Error("Request timed out. Please check your internet connection.");
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }

    let data: any = null;

    try {
        data = await response.json();
    } catch {
        data = null;
    }

    if (!response.ok) {
        throw new Error(
            data?.message ||
                data?.error ||
                `Request failed with status ${response.status}`,
        );
    }

    return data;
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
