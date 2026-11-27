import * as Geolocation from "react-native-geolocation-service";
import { PermissionsAndroid, Platform } from "react-native";

export type LocationObject = Geolocation.GeoPosition;
export type LocationSubscription = { remove: () => void };

export const Accuracy = { Balanced: 3 };

export async function requestForegroundPermissionsAsync(): Promise<{ granted: boolean }> {
  if (Platform.OS === "android") {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
    );
    return { granted: result === PermissionsAndroid.RESULTS.GRANTED };
  }
  const result = await Geolocation.requestAuthorization("whenInUse");
  return { granted: result === "granted" };
}

export function getCurrentPositionAsync(_options?: any): Promise<LocationObject> {
  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 10000,
    });
  });
}

export async function watchPositionAsync(
  options: any,
  callback: (location: LocationObject) => void
): Promise<LocationSubscription> {
  const id = Geolocation.watchPosition(callback, console.warn, {
    enableHighAccuracy: false,
    distanceFilter: options.distanceInterval ?? 50,
    interval: options.timeInterval ?? 60000,
    fastestInterval: options.timeInterval ?? 60000,
  });
  return { remove: () => Geolocation.clearWatch(id) };
}
