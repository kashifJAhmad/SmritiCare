import { NativeModules, Platform } from "react-native";

export type BackgroundLocationStatus = {
  enabled: boolean;
  running: boolean;
  lastUploadedAt: string | null;
  pendingCount: number;
  status: string;
};

type NativeLocationModule = {
  startTracking(token: string, userId: string, apiBaseUrl: string): Promise<boolean>;
  stopTracking(): Promise<boolean>;
  getTrackingStatus(): Promise<BackgroundLocationStatus>;
  openBatterySettings(): Promise<boolean>;
};

function getModule(): NativeLocationModule {
  const nativeModule = NativeModules.SmritiCareLocation as NativeLocationModule | undefined;
  if (Platform.OS !== "android" || !nativeModule) {
    throw new Error("Background location sharing requires the installed Android app.");
  }
  return nativeModule;
}

export const backgroundLocation = {
  start: (token: string, userId: string, apiBaseUrl: string) => getModule().startTracking(token, userId, apiBaseUrl),
  stop: () => getModule().stopTracking(),
  status: () => getModule().getTrackingStatus(),
  openBatterySettings: () => getModule().openBatterySettings(),
};
