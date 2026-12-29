import { CoordsType } from "@/types/types";
import * as Location from "expo-location";
import { useEffect, useState } from "react";

export interface PlaceInfo {
  name: string;
  fullName: string;
}

export type LocationOffReason = "permission_denied" | "services_disabled" | null;

export interface LocationState extends PlaceInfo {
  coords: CoordsType | null;
  loading: boolean;
  error: string | null;
  locationOffReason: LocationOffReason;
}

const FALLBACK_PLACE: PlaceInfo = {
  name: "Active Location",
  fullName: "Active Location",
};

export function formatPlace(
  addr?: Location.LocationGeocodedAddress,
): PlaceInfo {
  if (!addr) return FALLBACK_PLACE;

  const name =
    addr.district || addr.city || addr.subregion || FALLBACK_PLACE.name;
  const fullName =
    [addr.district || addr.street, addr.city].filter(Boolean).join(", ") ||
    name;

  return { name, fullName };
}

export async function reverseGeocode(
  coords: CoordsType,
): Promise<PlaceInfo | null> {
  try {
    const results = await Location.reverseGeocodeAsync(coords);
    return results.length > 0 ? formatPlace(results[0]) : null;
  } catch (e) {
    console.warn("Failed to reverse geocode location:", e);
    return null;
  }
}

export function useLocation(enabled: boolean = true) {
  const [retryToken, setRetryToken] = useState(0);
  const [state, setState] = useState<LocationState>({
    coords: null,
    name: "Choose location",
    fullName: "Choose Location...",
    loading: true,
    error: null,
    locationOffReason: null,
  });

  const retry = () => {
    setState((prev) => ({
      ...prev,
      loading: true,
      error: null,
      locationOffReason: null,
    }));
    setRetryToken((prev) => prev + 1);
  };

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let resolvedPosition = false;
    let subscription: Location.LocationSubscription | null = null;
    let lastGeocodedCoords: CoordsType | null = null;
    let lastName = "Active Location";
    let lastFullName = "Active Location";

    const timeoutId = setTimeout(() => {
      if (cancelled || resolvedPosition) return;
      setState({
        coords: null,
        name: "Location off",
        fullName: "Location unavailable",
        loading: false,
        error: "Could not get your current location",
        locationOffReason: "services_disabled",
      });
    }, 8000);

    async function applyPosition(userLoc: Location.LocationObject) {
      if (cancelled) return;
      resolvedPosition = true;
      clearTimeout(timeoutId);

      const currentCoords = {
        latitude: userLoc.coords.latitude,
        longitude: userLoc.coords.longitude,
      };

      // Update coords right away so UI doesn't wait on reverse geocoding
      setState((prev) => ({
        ...prev,
        coords: currentCoords,
        loading: false,
        error: null,
        locationOffReason: null,
      }));

      const dist = lastGeocodedCoords
        ? Math.hypot(
            (currentCoords.latitude - lastGeocodedCoords.latitude) * 111000,
            (currentCoords.longitude - lastGeocodedCoords.longitude) * 111000,
          )
        : 999;

      if (!lastGeocodedCoords || dist > 100) {
        const result = await reverseGeocode(currentCoords);
        if (result && !cancelled) {
          lastName = result.name;
          lastFullName = result.fullName;
          lastGeocodedCoords = currentCoords;
          setState((prev) => ({
            ...prev,
            name: lastName,
            fullName: lastFullName,
          }));
        }
      }
    }

    async function startLocationTracking() {
      try {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (cancelled) return;

        if (!servicesEnabled) {
          clearTimeout(timeoutId);
          setState({
            coords: null,
            name: "Location off",
            fullName: "Location is turned off",
            loading: false,
            error: "Location services are turned off",
            locationOffReason: "services_disabled",
          });
          return;
        }

        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;

        if (status !== "granted") {
          clearTimeout(timeoutId);
          setState({
            coords: null,
            name: "Location off",
            fullName: "Location access denied",
            loading: false,
            error: "Permission to access location was denied",
            locationOffReason: "permission_denied",
          });
          return;
        }

        // Return immediately if the OS already has a cached location
        const lastKnown = await Location.getLastKnownPositionAsync();
        if (lastKnown && !cancelled) {
          await applyPosition(lastKnown);
        }

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 50,
          },
          applyPosition,
        );
      } catch (err: any) {
        if (cancelled) return;
        clearTimeout(timeoutId);
        setState({
          coords: null,
          name: "Location off",
          fullName: "Location unavailable",
          loading: false,
          error: err.message || "Failed to start location tracking",
          locationOffReason: "services_disabled",
        });
      }
    }
    startLocationTracking();
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      if (subscription) {
        subscription.remove();
      }
    };
  }, [enabled, retryToken]);

  return { ...state, retry };
}
