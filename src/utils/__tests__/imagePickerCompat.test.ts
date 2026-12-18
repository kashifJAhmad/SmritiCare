const mockLaunchCamera = jest.fn();
const mockLaunchImageLibrary = jest.fn();
const mockCameraPermission = jest.fn();

jest.mock("react-native-image-picker", () => ({
  launchCamera: (...args: unknown[]) => mockLaunchCamera(...args),
  launchImageLibrary: (...args: unknown[]) => mockLaunchImageLibrary(...args),
}));

jest.mock("react-native", () => {
  return {
    Platform: { OS: "android" },
    PermissionsAndroid: {
      PERMISSIONS: { CAMERA: "android.permission.CAMERA" },
      RESULTS: { GRANTED: "granted", DENIED: "denied" },
      request: (...args: unknown[]) => mockCameraPermission(...args),
    },
  };
});

import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync, requestMediaLibraryPermissionsAsync } from "../imagePickerCompat";

describe("imagePickerCompat", () => {
  beforeEach(() => jest.clearAllMocks());

  const expectedNativeOptions = {
    mediaType: "photo",
    restrictMimeTypes: [],
    selectionLimit: 1,
    includeBase64: false,
    includeExtra: false,
    videoQuality: "high",
    assetRepresentationMode: "auto",
    cameraType: "back",
    quality: 0.8,
    maxWidth: 2048,
    maxHeight: 2048,
    saveToPhotos: false,
    durationLimit: 0,
  };

  it("returns gallery cancellation safely with no assets", async () => {
    mockLaunchImageLibrary.mockResolvedValue({ didCancel: true });
    await expect(launchImageLibraryAsync({})).resolves.toEqual({ canceled: true, assets: [] });
  });

  it("sends every Android-required option to the gallery picker", async () => {
    mockLaunchImageLibrary.mockResolvedValue({
      assets: [{ uri: "content://photo/1", type: "image/jpeg", fileName: "photo.jpg" }],
    });

    await expect(launchImageLibraryAsync({ quality: 0.8 })).resolves.toEqual({
      canceled: false,
      assets: [{ uri: "content://photo/1", type: "image/jpeg", fileName: "photo.jpg", fileSize: undefined }],
    });
    expect(mockLaunchImageLibrary).toHaveBeenCalledWith(expectedNativeOptions);
  });

  it("sends every Android-required option to the camera picker", async () => {
    mockLaunchCamera.mockResolvedValue({
      assets: [{ uri: "file:///photo.jpg", type: "image/jpeg", fileName: "photo.jpg" }],
    });

    await expect(launchCameraAsync({ quality: 0.8 })).resolves.toMatchObject({
      canceled: false,
      assets: [{ uri: "file:///photo.jpg", type: "image/jpeg" }],
    });
    expect(mockLaunchCamera).toHaveBeenCalledWith(expectedNativeOptions);
  });

  it("does not request broad media permission for the Android system picker", async () => {
    await expect(requestMediaLibraryPermissionsAsync()).resolves.toEqual({ granted: true });
    expect(mockLaunchImageLibrary).not.toHaveBeenCalled();
  });

  it("reports camera permission denial without launching the camera", async () => {
    mockCameraPermission.mockResolvedValue("denied");
    await expect(requestCameraPermissionsAsync()).resolves.toEqual({ granted: false });
    expect(mockLaunchCamera).not.toHaveBeenCalled();
  });

  it("returns camera cancellation without a URI", async () => {
    mockLaunchCamera.mockResolvedValue({ didCancel: true });
    await expect(launchCameraAsync({})).resolves.toEqual({ canceled: true, assets: [] });
  });

  it("turns gallery native errors into safe errors the screen can display", async () => {
    mockLaunchImageLibrary.mockResolvedValue({ errorCode: "others", errorMessage: "native detail" });
    await expect(launchImageLibraryAsync({})).rejects.toThrow("The photo picker could not be opened.");
  });

  it("turns camera native errors into safe errors the screen can display", async () => {
    mockLaunchCamera.mockResolvedValue({ errorCode: "camera_unavailable" });
    await expect(launchCameraAsync({})).rejects.toThrow("No camera is available on this device.");
  });

  it("rejects missing image URIs as a handled picker error", async () => {
    mockLaunchImageLibrary.mockResolvedValue({ assets: [{ type: "image/jpeg" }] });
    await expect(launchImageLibraryAsync({})).rejects.toThrow("No image was returned.");
  });

  it("allows camera permission to be granted after an earlier denial", async () => {
    mockCameraPermission.mockResolvedValueOnce("denied").mockResolvedValueOnce("granted");
    await expect(requestCameraPermissionsAsync()).resolves.toEqual({ granted: false });
    await expect(requestCameraPermissionsAsync()).resolves.toEqual({ granted: true });
    expect(mockCameraPermission).toHaveBeenCalledTimes(2);
  });
});
