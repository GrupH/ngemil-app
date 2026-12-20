import { colours } from "@/constants/style";
import { useLocationContext } from "@/context/LocationContext";
import {
  buildSearchBoundingBox,
  calculateDistanceKm,
  isWithinSearchRadius,
  MAX_SEARCH_DISTANCE_KM,
} from "@/lib/locations";
import { isInsideJabodetabek, JABODETABEK_BOUNDS } from "@/lib/transit";
import { CoordsType } from "@/types/types";
import * as Location from "expo-location";
import { MapPin, Search, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import BackButton from "../BackButton";
import NoResults from "../NoResults";

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN!;

export type LocationResult = {
  id: string;
  name: string;
  context: string;
  longitude: number;
  latitude: number;
};

async function searchLocations(
  query: string,
  signal: AbortSignal,
  userCoords: CoordsType | null,
  countryCode: string | null,
): Promise<LocationResult[]> {
  const useLocalCoords = userCoords !== null;
  const inJabodetabek =
    userCoords === null ||
    isInsideJabodetabek(userCoords.latitude, userCoords.longitude);

  let bbox: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  if (useLocalCoords) {
    const localBox = buildSearchBoundingBox(
      userCoords.latitude,
      userCoords.longitude,
      MAX_SEARCH_DISTANCE_KM,
    );
    // When in Jabodetabek, also clamp inside Jabodetabek bounds
    bbox = inJabodetabek
      ? {
          minLat: Math.max(localBox.minLat, JABODETABEK_BOUNDS.minLat),
          maxLat: Math.min(localBox.maxLat, JABODETABEK_BOUNDS.maxLat),
          minLng: Math.max(localBox.minLng, JABODETABEK_BOUNDS.minLng),
          maxLng: Math.min(localBox.maxLng, JABODETABEK_BOUNDS.maxLng),
        }
      : localBox;
  } else {
    bbox = JABODETABEK_BOUNDS;
  }

  const effectiveCountry = countryCode ?? (inJabodetabek ? "id" : null);

  const params = new URLSearchParams({
    q: query,
    access_token: MAPBOX_TOKEN,
    autocomplete: "true",
    limit: "6",
    types: "place,locality,neighborhood,district",
    language: "en",
    bbox: `${bbox.minLng},${bbox.minLat},${bbox.maxLng},${bbox.maxLat}`,
  });

  if (useLocalCoords) {
    params.set("proximity", `${userCoords.longitude},${userCoords.latitude}`);
  }
  if (effectiveCountry) {
    params.set("country", effectiveCountry.toLowerCase());
  }

  const res = await fetch(
    `https://api.mapbox.com/search/geocode/v6/forward?${params}`,
    { signal },
  );
  if (!res.ok) throw new Error(`Mapbox error ${res.status}`);
  const json = await res.json();

  const mapped: LocationResult[] = (json.features ?? [])
    .filter((f: any) => {
      const [lng, lat] = f.geometry.coordinates;
      // Enforce same-country match when known
      const resultCountry = f.properties?.context?.country?.country_code;
      if (
        effectiveCountry &&
        resultCountry &&
        String(resultCountry).toLowerCase() !== effectiveCountry.toLowerCase()
      ) {
        return false;
      }
      // Enforce circular radius (bbox corners extend ~1.41x beyond radius)
      if (
        useLocalCoords &&
        !isWithinSearchRadius(
          userCoords,
          { latitude: lat, longitude: lng },
          MAX_SEARCH_DISTANCE_KM,
        )
      ) {
        return false;
      }
      return true;
    })
    .map((f: any) => ({
      id: f.id,
      name: f.properties.name,
      context: f.properties.place_formatted ?? "",
      longitude: f.geometry.coordinates[0],
      latitude: f.geometry.coordinates[1],
    }));

  if (useLocalCoords) {
    mapped.sort(
      (a, b) =>
        calculateDistanceKm(
          userCoords.latitude,
          userCoords.longitude,
          a.latitude,
          a.longitude,
        ) -
        calculateDistanceKm(
          userCoords.latitude,
          userCoords.longitude,
          b.latitude,
          b.longitude,
        ),
    );
  }

  return mapped;
}

export default function LocationSelector({
  currLocation,
  onSelect,
}: {
  currLocation: string;
  onSelect: (location: LocationResult) => void;
}) {
  const { coords } = useLocationContext();
  const containerRef = useRef<View>(null);
  const inputRef = useRef<TextInput>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [resolvedCountryCode, setResolvedCountryCode] = useState<string | null>(
    null,
  );
  const inJabodetabek =
    !coords || isInsideJabodetabek(coords.latitude, coords.longitude);
  const countryCode = inJabodetabek ? "id" : resolvedCountryCode;

  // Resolve the user's ISO country code when outside Jabodetabek to prevent cross-country results
  useEffect(() => {
    if (!coords || isInsideJabodetabek(coords.latitude, coords.longitude)) {
      return;
    }

    let cancelled = false;
    Location.reverseGeocodeAsync(coords)
      .then((places) => {
        if (cancelled) return;
        const iso = places[0]?.isoCountryCode ?? null;
        setResolvedCountryCode(iso ? iso.toLowerCase() : null);
      })
      .catch(() => {
        if (!cancelled) setResolvedCountryCode(null);
      });

    return () => {
      cancelled = true;
    };
  }, [coords]);

  const handleOpen = () => {
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;

    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    const timeout = setTimeout(async () => {
      try {
        const data = await searchLocations(
          q,
          controller.signal,
          coords,
          countryCode,
        );
        setResults(data);
      } catch (e: any) {
        if (e.name !== "AbortError") setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, open, coords, countryCode]);

  const handlePick = (item: LocationResult) => {
    onSelect(item);
    setOpen(false);
  };

  return (
    <>
      {/* Tappable container (the original) */}
      <Pressable
        ref={containerRef as any}
        collapsable={false}
        onPress={handleOpen}
        style={styles.pressable}
      >
        <View
          style={[
            styles.locationContainer,
            {
              backgroundColor: colours.input_bg,
              borderColor: colours.border_1,
            },
          ]}
        >
          <Search color={colours.accent_1} size={20} strokeWidth={2.5} />
          <Text
            style={[styles.locationText, { color: colours.text_primary }]}
            ellipsizeMode="tail"
            numberOfLines={1}
          >
            {currLocation}
          </Text>
        </View>
      </Pressable>

      <Modal
        visible={open}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={handleClose}
        onShow={() => inputRef.current?.focus()}
      >
        <View style={[styles.screen, { backgroundColor: colours.primary_bg }]}>
          <View style={styles.headerContainer}>
            <BackButton onPress={handleClose} type="Close" />
            <View
              style={[
                styles.locationContainer,
                {
                  backgroundColor: colours.primary_bg,
                  borderColor: colours.border_1,
                },
              ]}
            >
              <TextInput
                ref={inputRef}
                value={query}
                onChangeText={setQuery}
                placeholder={"Enter a location"}
                placeholderTextColor={colours.text_placeholder}
                style={[styles.locationText, { color: colours.text_primary }]}
                autoCorrect={false}
                returnKeyType="search"
              />
              {loading ? (
                <ActivityIndicator size="small" color={colours.accent_1} />
              ) : query.length > 0 ? (
                <Pressable onPress={() => setQuery("")} hitSlop={10}>
                  <X color={colours.text_primary} size={18} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <FlatList
            data={results}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            style={[styles.list]}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => handlePick(item)}
                style={({ pressed }) => [
                  styles.row,
                  { borderBottomColor: colours.border_1 },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <MapPin color={colours.accent_1} size={18} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.rowTitle, { color: colours.text_primary }]}
                    numberOfLines={1}
                  >
                    {item.name}
                  </Text>
                  {!!item.context && (
                    <Text
                      style={[
                        styles.rowSubtitle,
                        { color: colours.text_primary },
                      ]}
                      numberOfLines={1}
                    >
                      {item.context}
                    </Text>
                  )}
                </View>
              </Pressable>
            )}
            ListEmptyComponent={
              query.trim().length >= 2 && !loading ? (
                <NoResults
                  title="No nearby location found"
                  subtitle={`Only locations in your country within ${MAX_SEARCH_DISTANCE_KM} km of your area can be searched.`}
                />
              ) : null
            }
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  pressable: {
    flex: 1,
  },
  headerContainer: {
    width: "100%",
    padding: 24,
    flexDirection: "row",
    gap: 24,
  },
  locationContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 2,
    paddingHorizontal: 14,
    gap: 10,
    elevation: 2,
    flex: 1,
  },
  locationText: {
    fontSize: 14,
    flex: 1,
  },
  screen: {
    flex: 1,
  },
  list: {
    flex: 1,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSubtitle: {
    fontSize: 12,
    opacity: 0.6,
    marginTop: 2,
  },
  empty: {
    textAlign: "center",
    opacity: 0.6,
    marginTop: 24,
  },
});
