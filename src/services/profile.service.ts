import { getAuthenticatedUserId, getToken } from "./authStorage";
import { Platform } from "react-native";

import { API_BASE_URL } from "../constants/api";

export type UserProfile = {
  id: string;
  fullName: string;
  email: string;
  age: number | null;
  language: string;
  caregiverName: string | null;
  caregiverAccess: boolean;
  gpsSharing: boolean;
  textSize: string;

  phone: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  city: string | null;
  bloodGroup: string | null;
  medicalNotes: string | null;
  profileImageUrl: string | null;

  createdAt: string;
  updatedAt: string;
};

export type UpdateProfileData = Partial<
  Pick<
    UserProfile,
    | "fullName"
    | "age"
    | "language"
    | "caregiverName"
    | "caregiverAccess"
    | "gpsSharing"
    | "textSize"
    | "phone"
    | "dateOfBirth"
    | "gender"
    | "address"
    | "city"
    | "bloodGroup"
    | "medicalNotes"
    | "profileImageUrl"
  >
>;

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
  user?: T;
};

async function authenticatedRequest(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  const token = await getToken();

  if (!token) {
    throw new Error("You are not logged in.");
  }

  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${token}`);

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(url, {
    ...options,
    headers,
  });
}

import { getLocalProfile, saveLocalProfile, saveServerProfile, updateProfileLocally } from "../database/repositories/profileRepository";
import { networkMonitor } from "./networkMonitor";
import { syncManager } from "./syncManager";
import { uploadProfileImageWithRecovery } from "./profileImageUploadRecovery";

async function authenticatedRequestWithToken(
  url: string,
  token: string,
  options: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);

  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(url, { ...options, headers });
}

export async function getMyProfile(userId?: string): Promise<UserProfile> {
  const targetUserId = userId || await getAuthenticatedUserId();
  // If offline or no network, load from local SQLite first
  if (!networkMonitor.getIsOnline() && targetUserId) {
    const local = await getLocalProfile(targetUserId);
    if (local) {
      return {
        ...local,
        createdAt: local.updatedAt,
      } as unknown as UserProfile;
    }
  }

  try {
    const response = await authenticatedRequest(
      `${API_BASE_URL}/api/auth/me`,
    );

    const result: ApiResponse<UserProfile> =
      await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Failed to load profile.",
      );
    }

    const user = result.data ?? result.user;

    if (!user) {
      throw new Error(
        "Profile data was not returned by the server.",
      );
    }

    // Cache locally
    await saveServerProfile({
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      age: user.age,
      phone: user.phone,
      dateOfBirth: user.dateOfBirth,
      gender: user.gender,
      address: user.address,
      city: user.city,
      bloodGroup: user.bloodGroup,
      medicalNotes: user.medicalNotes,
      profileImageUrl: user.profileImageUrl,
      language: user.language,
      caregiverName: user.caregiverName,
      caregiverAccess: user.caregiverAccess,
      gpsSharing: user.gpsSharing,
      textSize: user.textSize,
      syncStatus: 'SYNCED',
    });

    return user;
  } catch (error) {
    if (targetUserId) {
      const local = await getLocalProfile(targetUserId);
      if (local) {
        return {
          ...local,
          createdAt: local.updatedAt,
        } as unknown as UserProfile;
      }
    }
    throw error;
  }
}

export async function updateMyProfile(
  updates: UpdateProfileData,
  userId?: string
): Promise<UserProfile> {
  const targetUserId = userId || await getAuthenticatedUserId() || "patient_local";

  if (!networkMonitor.getIsOnline()) {
    await updateProfileLocally(targetUserId, updates);
    const local = await getLocalProfile(targetUserId);
    return {
      ...(local || {}),
      ...updates,
      id: targetUserId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as UserProfile;
  }

  try {
    const response = await authenticatedRequest(
      `${API_BASE_URL}/api/auth/me`,
      {
        method: "PUT",
        body: JSON.stringify(updates),
      },
    );

    const result: ApiResponse<UserProfile> =
      await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Failed to update profile.",
      );
    }

    const user = result.data ?? result.user;

    if (!user) {
      throw new Error(
        "Updated profile data was not returned by the server.",
      );
    }

    await saveLocalProfile({
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      age: user.age,
      phone: user.phone,
      dateOfBirth: user.dateOfBirth,
      gender: user.gender,
      address: user.address,
      city: user.city,
      bloodGroup: user.bloodGroup,
      medicalNotes: user.medicalNotes,
      profileImageUrl: user.profileImageUrl,
      language: user.language,
      caregiverName: user.caregiverName,
      caregiverAccess: user.caregiverAccess,
      gpsSharing: user.gpsSharing,
      textSize: user.textSize,
      syncStatus: 'SYNCED',
    });

    return user;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const isConnectivityFailure = !networkMonitor.getIsOnline() ||
      error instanceof TypeError ||
      /network request failed|failed to fetch|network error|timed out|timeout/i.test(message);
    if (!isConnectivityFailure) {
      throw error;
    }

    // Save locally and enqueue sync on failure
    await updateProfileLocally(targetUserId, updates);
    syncManager.triggerSync().catch(() => {});
    const local = await getLocalProfile(targetUserId);
    return {
      ...(local || {}),
      ...updates,
      id: targetUserId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as UserProfile;
  }
}

export async function uploadProfileImage(
  asset: { uri: string; type?: string; fileName?: string; fileSize?: number },
  profileUserId?: string | null,
): Promise<string> {
  const token = await getToken();

  if (!token) {
    throw new Error("You are not logged in.");
  }

  const uri = asset.uri.trim();
  if (!uri) throw new Error("The selected image is unavailable. Please choose it again.");
  if (typeof asset.fileSize === "number" && asset.fileSize > 5 * 1024 * 1024) {
    throw new Error("The selected image is larger than 5 MB. Choose a smaller photo.");
  }

  const extensionFromUri = uri.split(/[?#]/, 1)[0].split("/").pop()?.split(".").pop()?.toLowerCase();
  const extensionFromName = asset.fileName?.split(/[?#]/, 1)[0].split(".").pop()?.toLowerCase();
  const inferredMimeType = extensionFromName === "png" || extensionFromUri === "png"
    ? "image/png"
    : extensionFromName === "webp" || extensionFromUri === "webp"
      ? "image/webp"
      : extensionFromName === "jpg" || extensionFromName === "jpeg" || extensionFromUri === "jpg" || extensionFromUri === "jpeg"
        ? "image/jpeg"
        : null;
  const detectedMimeType = (asset.type || inferredMimeType || "").toLowerCase();
  const mimeType = detectedMimeType === "image/jpg" ? "image/jpeg" : detectedMimeType;
  if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(mimeType)) {
    throw new Error("Choose a JPG, PNG, or WEBP image for your profile photo.");
  }

  const mimeExtension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const suppliedName = asset.fileName?.split(/[\\/]/).pop()?.trim();
  const filename = suppliedName && /\.(jpe?g|png|webp)$/i.test(suppliedName)
    ? suppliedName.replace(/[^A-Za-z0-9._-]/g, "_")
    : "profile-" + Date.now() + "." + mimeExtension;
  const formData = new FormData();

  if (Platform.OS === "web") {
    const imageResponse = await fetch(uri);
    if (!imageResponse.ok) {
      throw new Error("Unable to read the selected image.");
    }
    const blob = await imageResponse.blob();
    formData.append("image", new File([blob], filename, { type: mimeType }));
  } else {
    // React Native FormData requires the picker URI descriptor. Do not set
    // Content-Type here: fetch adds the multipart boundary for this request.
    formData.append("image", { uri, name: filename, type: mimeType } as any);
  }

  const expectedUserId = profileUserId || await getAuthenticatedUserId();
  const uploadTimeoutMs = 60_000;

  return uploadProfileImageWithRecovery(
    async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), uploadTimeoutMs);
      try {
        return await fetch(API_BASE_URL + "/api/auth/profile-image", {
          method: "POST",
          headers: { Authorization: "Bearer " + token },
          body: formData,
          signal: controller.signal,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          throw new Error("The image upload timed out. Check your connection and try again.");
        }
        throw new Error("A network error interrupted the image upload. Check your connection and API availability, then try again.");
      } finally {
        clearTimeout(timeout);
      }
    },
    async (sessionToken) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        return await authenticatedRequestWithToken(
          API_BASE_URL + "/api/auth/me",
          sessionToken,
          { method: "GET", signal: controller.signal },
        );
      } finally {
        clearTimeout(timeout);
      }
    },
    token,
    expectedUserId,
  );
}
