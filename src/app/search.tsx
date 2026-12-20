import BackButton from "@/components/BackButton";
import ModalComponent, { type ModalHandle } from "@/components/ModalComponent";
import NoResults from "@/components/NoResults";
import PlaceDetailModal from "@/components/PlaceDetailModal";
import SearchBar from "@/components/SearchBar";
import SearchResultCard from "@/components/SearchResultCard";
import { colours } from "@/constants/style";
import { useLocationContext } from "@/context/LocationContext";
import { useNearbyLocationContext } from "@/context/NearbyLocationContext";
import {
  calculateDistanceKm,
  getLocationById,
  isWithinSearchRadius,
  MAX_SEARCH_DISTANCE_KM,
  parseLocationSearchResult,
  searchLocations,
} from "@/lib/locations";
import { getAllTags } from "@/lib/tags";
import {
  getNearestTransitStation,
  isInsideJabodetabek,
  TRANSIT_META,
  TRANSIT_TYPES,
} from "@/lib/transit";
import { PlaceData, TransitType } from "@/types/types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import {
  ArrowUpDown,
  Bus,
  Check,
  History,
  Sparkles,
  TrainFront,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RECENT_SEARCHES_KEY = "@ngemil_recent_searches";

type SortOption = "nearest" | "rating" | "transit" | "name";

const SORT_OPTIONS: {
  value: SortOption;
  label: string;
  description: string;
}[] = [
  {
    value: "nearest",
    label: "Nearest",
    description: "Closest to your current location",
  },
  {
    value: "rating",
    label: "Highest Rated",
    description: "Best community ratings first",
  },
  {
    value: "transit",
    label: "Nearest Transit",
    description: "Closest to KRL, TJ, MRT, or LRT",
  },
  {
    value: "name",
    label: "Name (A–Z)",
    description: "Alphabetical order",
  },
];

const DEFAULT_TAGS = [
  "Street Food",
  "Halal",
  "Coffee",
  "Dessert",
  "Late Night",
  "Cheap",
  "Wifi",
  "Outdoor",
];

export default function SearchPage() {
  const router = useRouter();
  const { coords } = useLocationContext();
  const { nearbyLocations } = useNearbyLocationContext();
  const inJabodetabek =
    coords !== null && isInsideJabodetabek(coords.latitude, coords.longitude);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [searchResults, setSearchResults] = useState<PlaceData[]>([]);
  const [filteredOutFarCount, setFilteredOutFarCount] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedTransitType, setSelectedTransitType] =
    useState<TransitType | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>("nearest");
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const sortModalRef = useRef<ModalHandle>(null);

  // Modal details state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceData | null>(null);

  // Load recent searches on mount
  useEffect(() => {
    (async () => {
      try {
        // check local storage
        const stored = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
        if (stored) {
          setRecentSearches(JSON.parse(stored));
        }
      } catch (e) {
        console.error("Failed to load recent searches:", e);
      }
    })();
  }, []);

  // Fetch popular tags for category exploration
  const { data: popularTags = DEFAULT_TAGS } = useQuery({
    queryKey: ["popularTagsForSearch"],
    queryFn: async () => {
      const { data, error } = await getAllTags();
      if (error || !data || data.length === 0) return DEFAULT_TAGS;
      return data.map((t: any) => t.tag);
    },
  });

  // Save a recent search term
  const saveRecentSearch = useCallback(
    async (term: string) => {
      const trimmed = term.trim();
      if (!trimmed) return;
      try {
        const filtered = recentSearches.filter(
          (item) => item.toLowerCase() !== trimmed.toLowerCase(),
        );
        const updated = [trimmed, ...filtered].slice(0, 8);
        setRecentSearches(updated);
        await AsyncStorage.setItem(
          RECENT_SEARCHES_KEY,
          JSON.stringify(updated),
        );
      } catch (e) {
        console.error("Failed to save recent search:", e);
      }
    },
    [recentSearches],
  );

  // Remove a single recent search term
  const removeRecentSearch = async (term: string) => {
    try {
      const updated = recentSearches.filter((item) => item !== term);
      setRecentSearches(updated);
      await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to remove recent search:", e);
    }
  };

  // Clear all recent searches
  const clearRecentSearches = async () => {
    try {
      setRecentSearches([]);
      await AsyncStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch (e) {
      console.error("Failed to clear recent searches:", e);
    }
  };

  // Debounce input changes
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 300);
    return () => clearTimeout(handler);
  }, [query]);

  // Execute global search
  useEffect(() => {
    let active = true;

    if (!debouncedQuery) {
      setSearchResults([]);
      setFilteredOutFarCount(0);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchLocations(debouncedQuery)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Global search error:", error);
          setSearchResults([]);
          setFilteredOutFarCount(0);
        } else {
          const parsed = (data ?? []).map((loc) =>
            parseLocationSearchResult(loc, coords, nearbyLocations),
          );

          // Restrict results to locations within MAX_SEARCH_DISTANCE_KM of user (or Jabodetabek if no GPS)
          const nearbyOnly = parsed.filter((place) =>
            coords
              ? isWithinSearchRadius(
                  coords,
                  { latitude: place.latitude, longitude: place.longitude },
                  MAX_SEARCH_DISTANCE_KM,
                )
              : isInsideJabodetabek(place.latitude, place.longitude),
          );

          if (coords) {
            nearbyOnly.sort(
              (a, b) =>
                calculateDistanceKm(
                  coords.latitude,
                  coords.longitude,
                  a.latitude,
                  a.longitude,
                ) -
                calculateDistanceKm(
                  coords.latitude,
                  coords.longitude,
                  b.latitude,
                  b.longitude,
                ),
            );
          }

          setFilteredOutFarCount(parsed.length - nearbyOnly.length);
          setSearchResults(nearbyOnly);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error("Search failed:", err);
        setSearchResults([]);
        setFilteredOutFarCount(0);
      })
      .finally(() => {
        if (active) setIsSearching(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, coords, nearbyLocations]);

  // Handle select tag or recent search
  const handleSelectTerm = (term: string) => {
    setQuery(term);
    saveRecentSearch(term);
  };

  const handleSubmit = () => {
    if (query.trim()) {
      saveRecentSearch(query.trim());
    }
  };

  const handleOpenPlace = async (place: PlaceData) => {
    setSelectedPlace(place);
    setModalVisible(true);
    if (query.trim()) {
      saveRecentSearch(query.trim());
    }

    const { data, error } = await getLocationById(place.id);
    if (!error && data) {
      const images = data.location_images ?? [];
      const photos = images.map((i: any) => i.storage_path);
      const reviews = (data.location_ratings ?? []).map((r: any) => ({
        id: r.id,
        user_id: r.user_id,
        username: r.profiles.username,
        rating: r.rating,
        comment: r.comment,
        avatar: r.profiles.avatar_url,
      }));

      setSelectedPlace({
        ...place,
        photos,
        reviews,
      });
    }
  };

  const availableSortOptions = useMemo(
    () =>
      inJabodetabek
        ? SORT_OPTIONS
        : SORT_OPTIONS.filter((opt) => opt.value !== "transit"),
    [inJabodetabek],
  );

  const effectiveSort: SortOption =
    sortBy === "transit" && !inJabodetabek ? "nearest" : sortBy;

  const activeSortLabel =
    availableSortOptions.find((opt) => opt.value === effectiveSort)?.label ??
    "Nearest";

  const activeTransitType = inJabodetabek ? selectedTransitType : null;
  const hasQuery = query.trim().length > 0;
  const hasTransitFilter = activeTransitType !== null;
  const showResultsView = hasQuery || hasTransitFilter;

  const filteredResults = useMemo(() => {
    const sourceList: PlaceData[] = hasQuery ? searchResults : nearbyLocations;

    const filtered = !activeTransitType
      ? [...sourceList]
      : sourceList
          .map((place): PlaceData | null => {
            const matchingStation = getNearestTransitStation(
              place.latitude,
              place.longitude,
              { types: [activeTransitType], maxDistanceM: 1500 },
            );
            if (!matchingStation) return null;
            return {
              ...place,
              nearestTransit: matchingStation,
            };
          })
          .filter((p): p is PlaceData => p !== null);

    filtered.sort((a, b) => {
      switch (effectiveSort) {
        case "rating": {
          const ratingA = a.rating > -1 ? a.rating : -1;
          const ratingB = b.rating > -1 ? b.rating : -1;
          return ratingB - ratingA;
        }
        case "transit": {
          const distA = a.nearestTransit?.distance_m ?? Infinity;
          const distB = b.nearestTransit?.distance_m ?? Infinity;
          return distA - distB;
        }
        case "name":
          return a.title.localeCompare(b.title);
        case "nearest":
        default: {
          if (!coords) return 0;
          const distA =
            a.latitude !== 0 || a.longitude !== 0
              ? calculateDistanceKm(
                  coords.latitude,
                  coords.longitude,
                  a.latitude,
                  a.longitude,
                )
              : Infinity;
          const distB =
            b.latitude !== 0 || b.longitude !== 0
              ? calculateDistanceKm(
                  coords.latitude,
                  coords.longitude,
                  b.latitude,
                  b.longitude,
                )
              : Infinity;
          return distA - distB;
        }
      }
    });

    return filtered;
  }, [
    hasQuery,
    searchResults,
    nearbyLocations,
    activeTransitType,
    effectiveSort,
    coords,
  ]);

  const toggleTransitFilter = (type: TransitType) => {
    setSelectedTransitType((prev) => {
      const next = prev === type ? null : type;
      setSortBy(next ? "transit" : "nearest");
      return next;
    });
  };

  return (
    <SafeAreaView style={styles.page}>
      {/* Header with Back button and Search Bar */}
      <View style={styles.header}>
        <BackButton
          type="Back"
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace("/");
            }
          }}
        />
        <View style={styles.searchBarWrapper}>
          <SearchBar
            placeholder="What are you craving today?"
            value={query}
            onChangeText={setQuery}
            autoFocus={true}
            onClear={() => setQuery("")}
            onSubmit={handleSubmit}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.contentContainer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Transit Proximity Quick Filter Row (Jabodetabek only) */}
        {inJabodetabek && (
          <View style={styles.transitFilterSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.transitFilterScroll}
            >
              {TRANSIT_TYPES.map((type) => {
                const meta = TRANSIT_META[type];
                const active = activeTransitType === type;
                const Icon = type === "TJ" ? Bus : TrainFront;
                return (
                  <Pressable
                    key={type}
                    onPress={() => toggleTransitFilter(type)}
                    style={[
                      styles.transitFilterChip,
                      {
                        backgroundColor: active ? meta.color : meta.bgLight,
                        borderColor: active ? meta.color : "transparent",
                      },
                    ]}
                  >
                    <Icon
                      color={active ? "#FFFFFF" : meta.color}
                      size={13}
                      strokeWidth={2.4}
                    />
                    <Text
                      style={[
                        styles.transitFilterText,
                        { color: active ? "#FFFFFF" : meta.color },
                      ]}
                    >
                      Near {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* VIEW A: Pre-search (Empty query & no transit filter) */}
        {!showResultsView && (
          <View style={styles.preSearchContainer}>
            {/* Recent Searches (GoFood style) */}
            {recentSearches.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>RECENT SEARCHES</Text>
                  <Pressable onPress={clearRecentSearches} hitSlop={8}>
                    <Text style={styles.clearAllText}>Clear All</Text>
                  </Pressable>
                </View>

                <View style={styles.recentList}>
                  {recentSearches.map((term, index) => (
                    <View key={`${term}-${index}`} style={styles.recentItemRow}>
                      <Pressable
                        style={styles.recentItemPressable}
                        onPress={() => handleSelectTerm(term)}
                      >
                        <History color="#8B889E" size={16} />
                        <Text style={styles.recentText}>{term}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeRecentSearch(term)}
                        hitSlop={8}
                        style={styles.recentDeleteButton}
                      >
                        <X color="#CBC6C6" size={16} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Popular Categories / Tags */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.titleWithIcon}>
                  <Sparkles color={colours.accent_1} size={16} />
                  <Text style={styles.sectionTitle}>POPULAR CATEGORIES</Text>
                </View>
              </View>

              <View style={styles.chipsWrap}>
                {popularTags.map((tag: string, index: number) => (
                  <Pressable
                    key={`${tag}-${index}`}
                    style={({ pressed }) => [
                      styles.categoryChip,
                      pressed && styles.categoryChipPressed,
                    ]}
                    onPress={() => handleSelectTerm(tag)}
                  >
                    <Text style={styles.categoryChipText}>{tag}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* VIEW B: Active Search & Results */}
        {showResultsView && (
          <View style={styles.resultsContainer}>
            {hasQuery && isSearching ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colours.accent_1} />
                <Text style={styles.loadingText}>
                  Searching spots for "{debouncedQuery}"...
                </Text>
              </View>
            ) : filteredResults.length > 0 ? (
              <View style={styles.resultsSection}>
                <View style={styles.resultsHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    {activeTransitType && !hasQuery
                      ? `NEAR ${activeTransitType} (${filteredResults.length})`
                      : `SPOTS FOUND (${filteredResults.length})`}
                  </Text>

                  <Pressable
                    onPress={() => setSortModalVisible(true)}
                    style={({ pressed }) => [
                      styles.sortButton,
                      effectiveSort !== "nearest" && styles.sortButtonActive,
                      pressed && styles.sortButtonPressed,
                    ]}
                    hitSlop={6}
                  >
                    <ArrowUpDown
                      size={13}
                      color={
                        effectiveSort !== "nearest"
                          ? "#FFFFFF"
                          : colours.accent_1
                      }
                      strokeWidth={2.4}
                    />
                    <Text
                      style={[
                        styles.sortButtonText,
                        effectiveSort !== "nearest" &&
                          styles.sortButtonTextActive,
                      ]}
                    >
                      {activeSortLabel}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.cardsList}>
                  {filteredResults.map((place) => (
                    <SearchResultCard
                      key={place.id}
                      place={place}
                      onPress={() => handleOpenPlace(place)}
                    />
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.noResultsWrapper}>
                <NoResults
                  title={
                    activeTransitType && !hasQuery
                      ? `No nearby spots within 1.5 km of a ${activeTransitType} station`
                      : `No spots found for "${debouncedQuery}"`
                  }
                  subtitle={
                    activeTransitType
                      ? "Try removing the transit filter or exploring another area on the map."
                      : filteredOutFarCount > 0
                        ? `Matching spots were outside your ${MAX_SEARCH_DISTANCE_KM} km search range.`
                        : `Showing spots within ${MAX_SEARCH_DISTANCE_KM} km of your location. Try another snack, spot, or tag.`
                  }
                />

                {/* Helpful category fallback chips under empty state */}
                <View style={styles.fallbackTagsSection}>
                  <Text style={styles.fallbackTitle}>Or try exploring:</Text>
                  <View style={styles.chipsWrap}>
                    {popularTags
                      .slice(0, 6)
                      .map((tag: string, index: number) => (
                        <Pressable
                          key={`empty-${tag}-${index}`}
                          style={styles.categoryChip}
                          onPress={() => handleSelectTerm(tag)}
                        >
                          <Text style={styles.categoryChipText}>{tag}</Text>
                        </Pressable>
                      ))}
                  </View>
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Sort Options Modal */}
      <ModalComponent
        ref={sortModalRef}
        visible={sortModalVisible}
        onClose={() => setSortModalVisible(false)}
      >
        <View style={styles.sortSheetContent}>
          <Text style={styles.sortSheetTitle}>Sort results</Text>
          <View style={styles.sortOptionsList}>
            {availableSortOptions.map((option) => {
              const selected = effectiveSort === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setSortBy(option.value);
                    sortModalRef.current?.close();
                  }}
                  style={({ pressed }) => [
                    styles.sortOptionRow,
                    selected && styles.sortOptionRowSelected,
                    pressed && styles.sortOptionRowPressed,
                  ]}
                >
                  <View style={styles.sortOptionTextWrap}>
                    <Text
                      style={[
                        styles.sortOptionLabel,
                        selected && styles.sortOptionLabelSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text style={styles.sortOptionDescription}>
                      {option.description}
                    </Text>
                  </View>
                  {selected && (
                    <Check
                      color={colours.accent_1}
                      size={18}
                      strokeWidth={2.8}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </ModalComponent>

      {/* Place Detail Modal */}
      <PlaceDetailModal
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
        place={selectedPlace}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colours.primary_bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colours.border_1,
    backgroundColor: colours.primary_bg,
  },
  searchBarWrapper: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  transitFilterSection: {
    marginBottom: 20,
    marginHorizontal: -20,
  },
  transitFilterScroll: {
    paddingHorizontal: 20,
    gap: 8,
  },
  transitFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  transitFilterText: {
    fontSize: 12,
    fontWeight: "700",
  },
  preSearchContainer: {
    gap: 28,
  },
  section: {
    gap: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  titleWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colours.heading,
    letterSpacing: 0.5,
  },
  clearAllText: {
    fontSize: 13,
    fontWeight: "700",
    color: colours.accent_1,
  },
  recentList: {
    backgroundColor: colours.secondary_bg,
    borderRadius: 14,
    borderColor: colours.border_1,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  recentItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colours.border_1,
  },
  recentItemPressable: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  recentText: {
    fontSize: 14,
    fontWeight: "600",
    color: colours.text_primary,
  },
  recentDeleteButton: {
    padding: 4,
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryChip: {
    backgroundColor: colours.secondary_bg,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colours.border_1,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#0A0B1A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  categoryChipPressed: {
    backgroundColor: colours.accent_1,
    borderColor: colours.accent_1,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: colours.text_primary,
  },
  resultsContainer: {
    width: "100%",
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  loadingText: {
    fontSize: 14,
    color: colours.text_secondary,
    fontWeight: "600",
  },
  resultsSection: {
    gap: 14,
  },
  resultsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sortButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colours.secondary_bg,
    borderWidth: 1.5,
    borderColor: colours.border_1,
  },
  sortButtonActive: {
    backgroundColor: colours.accent_1,
    borderColor: colours.accent_1,
  },
  sortButtonPressed: {
    opacity: 0.85,
  },
  sortButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: colours.text_primary,
  },
  sortButtonTextActive: {
    color: "#FFFFFF",
  },
  sortSheetContent: {
    paddingTop: 4,
    paddingBottom: 8,
    gap: 14,
  },
  sortSheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colours.text_primary,
  },
  sortOptionsList: {
    gap: 8,
  },
  sortOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colours.border_1,
    backgroundColor: colours.primary_bg,
  },
  sortOptionRowSelected: {
    borderColor: colours.accent_1,
    backgroundColor: "#F2F4FE",
  },
  sortOptionRowPressed: {
    opacity: 0.8,
  },
  sortOptionTextWrap: {
    flex: 1,
    gap: 2,
  },
  sortOptionLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: colours.text_primary,
  },
  sortOptionLabelSelected: {
    color: colours.accent_1,
  },
  sortOptionDescription: {
    fontSize: 12,
    color: colours.text_secondary,
  },
  cardsList: {
    gap: 12,
  },
  noResultsWrapper: {
    alignItems: "center",
    paddingTop: 20,
    gap: 24,
  },
  fallbackTagsSection: {
    width: "100%",
    gap: 12,
  },
  fallbackTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colours.heading,
  },
});
