import { NearbyLocations, PlaceData } from "@/types/types";
import { supabase } from "./supabase";
import { getNearestTransitStation, isValidCoordinate } from "./transit";

export const MAX_SEARCH_DISTANCE_KM = 50;

export function buildSearchBoundingBox(
  latitude: number,
  longitude: number,
  radiusKm: number = MAX_SEARCH_DISTANCE_KM,
): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
  const latDelta = radiusKm / 111.32;
  const lngDelta =
    radiusKm / (111.32 * Math.max(0.1, Math.cos((latitude * Math.PI) / 180)));

  return {
    minLat: Math.max(-90, latitude - latDelta),
    maxLat: Math.min(90, latitude + latDelta),
    minLng: Math.max(-180, longitude - lngDelta),
    maxLng: Math.min(180, longitude + lngDelta),
  };
}

export function isWithinSearchRadius(
  userCoords: { latitude: number; longitude: number },
  targetCoords: { latitude: number; longitude: number },
  maxDistanceKm: number = MAX_SEARCH_DISTANCE_KM,
): boolean {
  if (
    !isValidCoordinate(targetCoords.latitude, targetCoords.longitude) ||
    !isValidCoordinate(userCoords.latitude, userCoords.longitude)
  ) {
    return false;
  }
  return (
    calculateDistanceKm(
      userCoords.latitude,
      userCoords.longitude,
      targetCoords.latitude,
      targetCoords.longitude,
    ) <= maxDistanceKm
  );
}

export async function getAllLocations() {
  return supabase.from("locations").select(`
      id,
      name,
      address,
      description,
      submitted_by,
      coordinates,
      location_images(storage_path, is_cover),
      location_ratings(rating, comment, user_id, created_at),
      location_rating_summary(avg_rating, rating_count)
    `);
}

export async function getLocationById(id: string) {
  return supabase
    .from("locations")
    .select(
      `
      id,
      name,
      address,
      description,
      submitted_by,
      coordinates,
      location_images(storage_path, is_cover),
      location_ratings(id, rating, comment, user_id, profiles(username, avatar_url), created_at),
      location_rating_summary(avg_rating, rating_count),
      location_tag_vote_summary(vote_count, tags(tag))
    `,
    )
    .eq("id", id)
    .single();
}

export async function getNearbyLocations(
  lat: number,
  lng: number,
  radius_m: number,
) {
  return supabase.rpc("locations_nearby", { lat, lng, radius_m });
}

function normalizeLocationName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ");
}

export async function findDuplicateLocations(
  name: string,
  lat: number,
  lng: number,
  radiusM: number = 100,
): Promise<{ matches: NearbyLocations[]; error: any }> {
  const normalizedTarget = normalizeLocationName(name);
  if (!lat || !lng) {
    return { matches: [], error: null };
  }

  const targetCoordKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;

  try {
    const { data, error } = await getNearbyLocations(lat, lng, radiusM);
    if (error) return { matches: [], error };

    const matches = ((data ?? []) as NearbyLocations[]).filter((loc) => {
      // Exact same location (regardless of name)
      const locCoordKey = `${Number(loc.latitude).toFixed(5)},${Number(loc.longitude).toFixed(5)}`;
      if (locCoordKey === targetCoordKey) return true;
      if (loc.distance_m != null && loc.distance_m <= 5) return true;

      // Similar or identical name within radiusM
      const normalizedExisting = normalizeLocationName(loc.name ?? "");
      if (!normalizedTarget || !normalizedExisting) return false;

      if (normalizedExisting === normalizedTarget) return true;

      if (
        normalizedTarget.length >= 4 &&
        normalizedExisting.length >= 4 &&
        (normalizedExisting.includes(normalizedTarget) ||
          normalizedTarget.includes(normalizedExisting))
      ) {
        return true;
      }

      return false;
    });

    return { matches, error: null };
  } catch (err) {
    return { matches: [], error: err };
  }
}

export async function submitLocation(
  name: string,
  address: string,
  description: string,
  lat: number,
  lng: number,
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return supabase
    .from("locations")
    .insert({
      name,
      address,
      description,
      submitted_by: user?.id,
      coordinates: `POINT(${lng} ${lat})`,
    })
    .select()
    .single();
}

export function parseWKBHex(
  hex: string,
): { latitude: number; longitude: number } | null {
  try {
    const cleanHex = hex.trim();
    if (cleanHex.length < 42) return null;

    const bytes = new Uint8Array(cleanHex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(cleanHex.substr(i * 2, 2), 16);
    }

    const view = new DataView(bytes.buffer);
    const isLittle = bytes[0] === 1;

    const geomType = view.getUint32(1, isLittle);
    const hasSRID = !!(geomType & 0x20000000);
    const offset = hasSRID ? 9 : 5;

    if (offset + 16 > bytes.length) return null;

    const lng = view.getFloat64(offset, isLittle);
    const lat = view.getFloat64(offset + 8, isLittle);

    if (isNaN(lat) || isNaN(lng)) return null;
    return { latitude: lat, longitude: lng };
  } catch {
    return null;
  }
}

export function parseCoordinates(
  coords: any,
): { latitude: number; longitude: number } | null {
  if (!coords) return null;

  if (
    typeof coords === "object" &&
    typeof coords.latitude === "number" &&
    typeof coords.longitude === "number"
  ) {
    return { latitude: coords.latitude, longitude: coords.longitude };
  }

  if (typeof coords === "object" && Array.isArray(coords.coordinates)) {
    const [lng, lat] = coords.coordinates;
    if (typeof lat === "number" && typeof lng === "number") {
      return { latitude: lat, longitude: lng };
    }
  }

  if (typeof coords === "string") {
    const trimmed = coords.trim();

    // 1. PostGIS WKB Hex string (e.g. 0101000020e6100000...)
    if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length >= 42) {
      const decoded = parseWKBHex(trimmed);
      if (decoded) return decoded;
    }

    // 2. WKT format: POINT(lng lat)
    if (trimmed.includes("POINT")) {
      const match = trimmed.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
      if (match) {
        const lng = parseFloat(match[1]);
        const lat = parseFloat(match[2]);
        if (!isNaN(lat) && !isNaN(lng)) {
          return { latitude: lat, longitude: lng };
        }
      }
    }
  }

  return null;
}

export type LocationSortOption =
  | "nearest"
  | "highest_rated"
  | "name_asc"
  | "nearest_transit";

export function parseDistanceKm(distance?: string): number {
  if (!distance || distance === "N/A" || distance === "err") return Infinity;
  const match = distance.match(/([\d.]+)\s*(km|m)?/i);
  if (!match) return Infinity;
  const value = parseFloat(match[1]);
  if (isNaN(value)) return Infinity;
  const unit = match[2]?.toLowerCase();
  return unit === "m" ? value / 1000 : value;
}

export function sortLocations(
  locations: PlaceData[],
  sortBy: LocationSortOption,
): PlaceData[] {
  const list = [...locations];

  switch (sortBy) {
    case "nearest":
      return list.sort((a, b) => {
        const diff = parseDistanceKm(a.distance) - parseDistanceKm(b.distance);
        return diff !== 0 ? diff : a.title.localeCompare(b.title);
      });
    case "highest_rated":
      return list.sort((a, b) => {
        const ratingA = a.rating > -1 ? a.rating : -Infinity;
        const ratingB = b.rating > -1 ? b.rating : -Infinity;
        if (ratingB !== ratingA) return ratingB - ratingA;
        return parseDistanceKm(a.distance) - parseDistanceKm(b.distance);
      });
    case "name_asc":
      return list.sort((a, b) => a.title.localeCompare(b.title));
    case "nearest_transit":
      return list.sort((a, b) => {
        const distA = a.nearestTransit?.distance_m ?? Infinity;
        const distB = b.nearestTransit?.distance_m ?? Infinity;
        if (distA !== distB) return distA - distB;
        return parseDistanceKm(a.distance) - parseDistanceKm(b.distance);
      });
    default:
      return list;
  }
}

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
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

export async function searchLocations(searchTerm: string) {
  const cleanTerm = searchTerm.trim();
  if (!cleanTerm) return { data: [], error: null };

  try {
    // 1. Check if any tags match the search query
    const { data: matchedTags } = await supabase
      .from("tags")
      .select("id")
      .ilike("tag", `%${cleanTerm}%`);

    let locationIdsFromTags: string[] = [];
    if (matchedTags && matchedTags.length > 0) {
      const tagIds = matchedTags.map((t) => t.id);
      const { data: locTagVotes } = await supabase
        .from("location_tag_vote_summary")
        .select("location_id")
        .in("tag_id", tagIds);

      if (locTagVotes && locTagVotes.length > 0) {
        locationIdsFromTags = locTagVotes
          .map((v: any) => v.location_id)
          .filter(Boolean);
      }
    }

    // 2. Query locations matching text or associated tags
    let query = supabase.from("locations").select(`
      id,
      name,
      address,
      description,
      coordinates,
      location_images(storage_path, is_cover),
      location_rating_summary(avg_rating, rating_count),
      location_tag_vote_summary(vote_count, tags(tag))
    `);

    if (locationIdsFromTags.length > 0) {
      const idList = locationIdsFromTags.slice(0, 50).join(",");
      query = query.or(
        `name.ilike.%${cleanTerm}%,description.ilike.%${cleanTerm}%,address.ilike.%${cleanTerm}%,id.in.(${idList})`,
      );
    } else {
      query = query.or(
        `name.ilike.%${cleanTerm}%,description.ilike.%${cleanTerm}%,address.ilike.%${cleanTerm}%`,
      );
    }

    const { data, error } = await query.limit(30);
    return { data: data ?? [], error };
  } catch (err: any) {
    return { data: [], error: err };
  }
}

export function parseLocationSearchResult(
  loc: any,
  userCoords?: { latitude: number; longitude: number } | null,
  knownNearby?: { id: string; distance: string }[],
): PlaceData {
  const images = loc.location_images ?? [];
  const coverImage =
    images.find((i: any) => i.is_cover)?.storage_path ||
    images[0]?.storage_path ||
    "";
  const photos = images.map((i: any) => i.storage_path);

  const tags = (loc.location_tag_vote_summary ?? [])
    .map((t: any) => ({
      name: t.tags?.tag || "",
      count: t.vote_count ?? 0,
    }))
    .filter((t: any) => t.name !== "");

  const parsedCoords = parseCoordinates(loc.coordinates);

  const nearbyMatch = knownNearby?.find((n) => n.id === loc.id);
  let distanceStr =
    nearbyMatch?.distance &&
    nearbyMatch.distance !== "N/A" &&
    nearbyMatch.distance !== "err"
      ? nearbyMatch.distance
      : "";

  if (!distanceStr && userCoords && parsedCoords) {
    const dist = calculateDistanceKm(
      userCoords.latitude,
      userCoords.longitude,
      parsedCoords.latitude,
      parsedCoords.longitude,
    );
    distanceStr = `${dist.toFixed(1)} km`;
  }

  const rating =
    loc.location_rating_summary?.[0]?.avg_rating ??
    (typeof loc.avg_rating === "number" ? loc.avg_rating : -1);

  const latitude = parsedCoords?.latitude ?? 0;
  const longitude = parsedCoords?.longitude ?? 0;

  return {
    id: loc.id,
    imageUrl: coverImage,
    title: loc.name,
    rating,
    distance: distanceStr || "N/A",
    latitude,
    longitude,
    tags,
    description: loc.description ?? "",
    address: loc.address ?? "",
    photos,
    reviews: [],
    menuItems: [],
    nearestTransit: getNearestTransitStation(latitude, longitude),
  };
}
