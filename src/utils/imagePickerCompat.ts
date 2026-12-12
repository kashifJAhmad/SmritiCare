import {
  launchCamera,
  launchImageLibrary,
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

export async function launchImageLibraryAsync(options: any) {
  const result: ImagePickerResponse = await launchImageLibrary({
    mediaType: "photo",
    quality: options.quality ?? 0.85,
    maxWidth: options.maxWidth,
    maxHeight: options.maxHeight,
    selectionLimit: 1,
  });

  return {
    canceled: result.didCancel ?? false,
    assets: result.assets?.flatMap(asset => asset.uri ? [{
      uri: asset.uri,
      type: asset.type,
      fileName: asset.fileName,
      fileSize: asset.fileSize,
    }] : []),
  };
}

export async function launchCameraAsync(options: any) {
  const result: ImagePickerResponse = await launchCamera({
    mediaType: "photo",
    quality: options.quality ?? 0.85,
    maxWidth: options.maxWidth,
    maxHeight: options.maxHeight,
    saveToPhotos: false,
  });

  return {
    canceled: result.didCancel ?? false,
    assets: result.assets?.flatMap(asset => asset.uri ? [{
      uri: asset.uri,
      type: asset.type,
      fileName: asset.fileName,
      fileSize: asset.fileSize,
    }] : []),
  };
}
