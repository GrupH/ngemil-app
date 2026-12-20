import { JABODETABEK_TRANSIT_STATIONS } from "@/data/transitStations";
import {
  NearbyTransitStation,
  TransitStation,
  TransitType,
} from "@/types/types";

export const DEFAULT_TRANSIT_RADIUS_M = 2000;
export const WALKING_DETOUR_FACTOR = 1.25;
export const WALKING_SPEED_M_PER_MIN = 80; // ~4.8 km/h

/**
 * Geographic bounding box covering Jabodetabek (Jakarta, Bogor, Depok, Tangerang, Bekasi).
 * Transit proximity features are intentionally disabled outside this region.
 */
export const JABODETABEK_BOUNDS = {
  minLat: -6.72,
  maxLat: -6.05,
  minLng: 106.42,
  maxLng: 107.25,
} as const;

export const TRANSIT_TYPES: TransitType[] = ["KRL", "TJ", "MRT", "LRT"];

export const TRANSIT_META: Record<
  TransitType,
  {
    label: string;
    fullName: string;
    color: string;
    bgLight: string;
    bgDark: string;
  }
> = {
  KRL: {
    label: "KRL",
    fullName: "KRL Commuter Line",
    color: "#D93B3B",
    bgLight: "#FDECEC",
    bgDark: "#3B2022",
  },
  TJ: {
    label: "TJ",
    fullName: "TransJakarta",
    color: "#1D6FD6",
    bgLight: "#E8F1FC",
    bgDark: "#1C2A3D",
  },
  MRT: {
    label: "MRT",
    fullName: "MRT Jakarta",
    color: "#168B66",
    bgLight: "#E6F6F0",
    bgDark: "#193028",
  },
  LRT: {
    label: "LRT",
    fullName: "LRT Jabodebek / Jakarta",
    color: "#7C4DFF",
    bgLight: "#F0EBFE",
    bgDark: "#2B2240",
  },
};

function haversineDistanceM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function isValidCoordinate(
  latitude?: number | null,
  longitude?: number | null,
): boolean {
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return false;
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  // Treat (0, 0) as missing coordinates (default placeholder in existing models)
  if (Math.abs(latitude) < 0.0001 && Math.abs(longitude) < 0.0001) {
    return false;
  }
  return true;
}

export function isInsideJabodetabek(
  latitude?: number | null,
  longitude?: number | null,
): boolean {
  if (!isValidCoordinate(latitude, longitude)) return false;
  return (
    latitude! >= JABODETABEK_BOUNDS.minLat &&
    latitude! <= JABODETABEK_BOUNDS.maxLat &&
    longitude! >= JABODETABEK_BOUNDS.minLng &&
    longitude! <= JABODETABEK_BOUNDS.maxLng
  );
}

export function formatDistanceM(distanceM: number): string {
  if (distanceM < 1000) {
    const rounded = Math.max(50, Math.round(distanceM / 10) * 10);
    return `${rounded} m`;
  }
  return `${(distanceM / 1000).toFixed(1)} km`;
}

export function estimateWalkMinutes(distanceM: number): number {
  return Math.max(
    1,
    Math.round((distanceM * WALKING_DETOUR_FACTOR) / WALKING_SPEED_M_PER_MIN),
  );
}

function toNearbyStation(
  station: TransitStation,
  distanceM: number,
): NearbyTransitStation {
  return {
    ...station,
    distance_m: Math.round(distanceM),
    distanceLabel: formatDistanceM(distanceM),
    walkMinutes: estimateWalkMinutes(distanceM),
  };
}

export type NearbyTransitOptions = {
  types?: TransitType[];
  maxDistanceM?: number;
  limit?: number;
};

/**
 * Returns nearby Jabodetabek public transit stations sorted by proximity.
 */
export function getNearbyTransitStations(
  latitude?: number | null,
  longitude?: number | null,
  options: NearbyTransitOptions = {},
): NearbyTransitStation[] {
  if (!isInsideJabodetabek(latitude, longitude)) return [];

  const { types, maxDistanceM = DEFAULT_TRANSIT_RADIUS_M, limit = 6 } = options;

  const typeSet = types && types.length > 0 ? new Set(types) : null;

  const matches: NearbyTransitStation[] = [];
  for (const station of JABODETABEK_TRANSIT_STATIONS) {
    if (typeSet && !typeSet.has(station.type)) continue;
    const distanceM = haversineDistanceM(
      latitude!,
      longitude!,
      station.latitude,
      station.longitude,
    );
    if (distanceM <= maxDistanceM) {
      matches.push(toNearbyStation(station, distanceM));
    }
  }

  matches.sort((a, b) => a.distance_m - b.distance_m);
  return limit > 0 ? matches.slice(0, limit) : matches;
}

/**
 * Returns the closest transit station within maxDistanceM, or null if none found.
 */
export function getNearestTransitStation(
  latitude?: number | null,
  longitude?: number | null,
  options: Omit<NearbyTransitOptions, "limit"> = {},
): NearbyTransitStation | null {
  const results = getNearbyTransitStations(latitude, longitude, {
    ...options,
    limit: 1,
  });
  return results[0] ?? null;
}

/**
 * Returns GeoJSON FeatureCollection for all Jabodetabek transit stations,
 * optionally filtered by transit types.
 */
export function getTransitStationsGeoJSON(
  types?: TransitType[],
): GeoJSON.FeatureCollection {
  const typeSet = types && types.length > 0 ? new Set(types) : null;
  const filtered = typeSet
    ? JABODETABEK_TRANSIT_STATIONS.filter((s) => typeSet.has(s.type))
    : JABODETABEK_TRANSIT_STATIONS;

  return {
    type: "FeatureCollection",
    features: filtered.map((station) => ({
      type: "Feature",
      id: station.id,
      properties: {
        id: station.id,
        name: station.name,
        type: station.type,
        line: station.line,
        color: TRANSIT_META[station.type].color,
      },
      geometry: {
        type: "Point",
        coordinates: [station.longitude, station.latitude],
      },
    })),
  };
}
