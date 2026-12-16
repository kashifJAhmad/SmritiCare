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

  it("returns gallery cancellation safely with no assets", async () => {
    mockLaunchImageLibrary.mockResolvedValue({ didCancel: true });
    await expect(launchImageLibraryAsync({})).resolves.toEqual({ canceled: true, assets: undefined });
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
    await expect(launchCameraAsync({})).resolves.toEqual({ canceled: true, assets: undefined });
  });
});
