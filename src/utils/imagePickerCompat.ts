import {
  launchCamera,
  launchImageLibrary,
  type CameraOptions,
  type ImageLibraryOptions,
  type ImagePickerResponse,
} from "react-native-image-picker";
import { PermissionsAndroid, Platform } from "react-native";

export type PickedImageAsset = {
  uri: string;
  type?: string;
  fileName?: string;
  fileSize?: number;
};

export const MediaTypeOptions = { Images: "photo" };

type PickerOptions = {
  quality?: number;
  maxWidth?: number;
  maxHeight?: number;
};

type NativePickerOptions = {
  mediaType: "photo";
  restrictMimeTypes: string[];
  selectionLimit: number;
  includeBase64: boolean;
  includeExtra: boolean;
  videoQuality: "high";
  assetRepresentationMode: "auto";
  cameraType: "back";
  quality: number;
  maxWidth: number;
  maxHeight: number;
  saveToPhotos: boolean;
  durationLimit: number;
};

export type PickerResult = {
  canceled: boolean;
  assets: PickedImageAsset[];
};

const DEFAULT_MAX_IMAGE_DIMENSION = 2048;

class PickerCompatError extends Error {}

function createNativePickerOptions(options: PickerOptions = {}): NativePickerOptions {
  return {
    mediaType: "photo",
    // react-native-image-picker 8.3.0's Android Options constructor reads
    // these entries unconditionally although several are optional in its TS types.
    restrictMimeTypes: [],
    selectionLimit: 1,
    includeBase64: false,
    includeExtra: false,
    videoQuality: "high",
    assetRepresentationMode: "auto",
    cameraType: "back",
    quality: Number.isFinite(options.quality)
      ? Math.min(1, Math.max(0, options.quality!))
      : 0.8,
    maxWidth: options.maxWidth ?? DEFAULT_MAX_IMAGE_DIMENSION,
    maxHeight: options.maxHeight ?? DEFAULT_MAX_IMAGE_DIMENSION,
    saveToPhotos: false,
    durationLimit: 0,
  };
}

function getPickerErrorMessage(
  errorCode: ImagePickerResponse["errorCode"],
  action: "gallery" | "camera",
): string {
  if (errorCode === "permission") {
    return action === "camera"
      ? "Camera permission was not granted. Allow camera access in Settings and try again."
      : "Photo access was not available. Choose a photo again to grant access.";
  }

  if (errorCode === "camera_unavailable") {
    return "No camera is available on this device.";
  }

  return action === "camera"
    ? "The camera could not be opened. Please try again."
    : "The photo picker could not be opened. Please try again.";
}

function mapPickerResponse(
  result: ImagePickerResponse,
  action: "gallery" | "camera",
): PickerResult {
  if (result.didCancel) {
    return { canceled: true, assets: [] };
  }

  if (result.errorCode) {
    throw new PickerCompatError(getPickerErrorMessage(result.errorCode, action));
  }

  const assets = result.assets?.flatMap(asset => asset.uri ? [{
    uri: asset.uri,
    type: asset.type,
    fileName: asset.fileName,
    fileSize: asset.fileSize,
  }] : []) ?? [];

  if (assets.length === 0) {
    throw new PickerCompatError("No image was returned. Please choose or capture a photo again.");
  }

  return { canceled: false, assets };
}

async function launchPickerSafely(
  action: "gallery" | "camera",
  launch: () => Promise<ImagePickerResponse>,
): Promise<PickerResult> {
  try {
    return mapPickerResponse(await launch(), action);
  } catch (error) {
    if (error instanceof PickerCompatError) {
      throw error;
    }
    throw new Error(action === "camera"
      ? "The camera could not be opened. Please try again."
      : "The photo picker could not be opened. Please try again.");
  }
}

export async function requestMediaLibraryPermissionsAsync() {
  // The native picker grants access to the selected item and does not need
  // broad photo-library permission on Android or iOS.
  return { granted: true };
}

export async function requestCameraPermissionsAsync() {
  if (Platform.OS !== "android") {
    // iOS presents its camera permission prompt when the native picker opens.
    return { granted: true };
  }

  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.CAMERA,
  );
  return { granted: result === PermissionsAndroid.RESULTS.GRANTED };
}

export async function launchImageLibraryAsync(options: PickerOptions = {}): Promise<PickerResult> {
  const nativeOptions = createNativePickerOptions(options);
  return launchPickerSafely("gallery", () =>
    launchImageLibrary(nativeOptions as unknown as ImageLibraryOptions & CameraOptions),
  );
}

export async function launchCameraAsync(options: PickerOptions = {}): Promise<PickerResult> {
  const nativeOptions = createNativePickerOptions(options);
  return launchPickerSafely("camera", () =>
    launchCamera(nativeOptions as unknown as ImageLibraryOptions & CameraOptions),
  );
}
