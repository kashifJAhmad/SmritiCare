import {
  launchCamera,
  launchImageLibrary,
  type ImagePickerResponse,
} from "react-native-image-picker";

export const MediaTypeOptions = { Images: "photo" };

export async function requestMediaLibraryPermissionsAsync() {
  return { granted: true };
}

export async function requestCameraPermissionsAsync() {
  return { granted: true };
}

export async function launchImageLibraryAsync(options: any) {
  const result: ImagePickerResponse = await launchImageLibrary({
    mediaType: "photo",
    quality: options.quality ?? 0.85,
    selectionLimit: 1,
  });

  return {
    canceled: result.didCancel ?? false,
    assets: result.assets?.map(asset => ({ uri: asset.uri })),
  };
}

export async function launchCameraAsync(options: any) {
  const result: ImagePickerResponse = await launchCamera({
    mediaType: "photo",
    quality: options.quality ?? 0.85,
    saveToPhotos: false,
  });

  return {
    canceled: result.didCancel ?? false,
    assets: result.assets?.map(asset => ({ uri: asset.uri })),
  };
}
