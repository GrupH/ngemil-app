import BackButton from "@/components/BackButton";
import NoResults from "@/components/NoResults";
import PlaceDetailModal from "@/components/PlaceDetailModal";
import SearchBar from "@/components/SearchBar";
import SearchResultCard from "@/components/SearchResultCard";
import SortBar from "@/components/SortBar";
import { useLocationContext } from "@/context/LocationContext";
import { useNearbyLocationContext } from "@/context/NearbyLocationContext";
import { useTheme } from "@/context/ThemeContext";
import {
  getLocationById,
  LocationSortOption,
  parseLocationSearchResult,
  searchLocations,
  sortLocations,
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
import { Bus, History, Sparkles, TrainFront, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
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
  const { colours } = useTheme();
  const { coords } = useLocationContext();
  const { nearbyLocations } = useNearbyLocationContext();
  const inJabodetabek =
    coords !== null && isInsideJabodetabek(coords.latitude, coords.longitude);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [searchResults, setSearchResults] = useState<PlaceData[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [selectedTransitType, setSelectedTransitType] =
    useState<TransitType | null>(null);
  const [sortBy, setSortBy] = useState<LocationSortOption>("nearest");

  // Modal details state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceData | null>(null);

  // Load recent searches on mount
  useEffect(() => {
    (async () => {
      try {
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
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    searchLocations(debouncedQuery)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Global search error:", error);
          setSearchResults([]);
          setSearchError("Could not load search results. Please try again.");
        } else {
          const parsed = (data ?? []).map((loc) =>
            parseLocationSearchResult(loc, coords, nearbyLocations),
          );
          setSearchResults(parsed);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error("Search failed:", err);
        setSearchResults([]);
        setSearchError("Could not load search results. Please try again.");
      })
      .finally(() => {
        if (active) setIsSearching(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, coords, nearbyLocations, retryCount]);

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

  const activeTransitType = inJabodetabek ? selectedTransitType : null;
  const hasQuery = query.trim().length > 0;
  const hasTransitFilter = activeTransitType !== null;
  const showResultsView = hasQuery || hasTransitFilter;

  const effectiveSort: LocationSortOption =
    !inJabodetabek && sortBy === "nearest_transit" ? "nearest" : sortBy;

  const filteredAndSortedResults = useMemo(() => {
    const sourceList = hasQuery ? searchResults : nearbyLocations;
    const filtered = activeTransitType
      ? sourceList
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
          .filter((p): p is PlaceData => p !== null)
      : sourceList;

    return sortLocations(filtered, effectiveSort);
  }, [hasQuery, searchResults, nearbyLocations, activeTransitType, effectiveSort]);

  const toggleTransitFilter = (type: TransitType) => {
    setSelectedTransitType((prev) => {
      const next = prev === type ? null : type;
      if (next !== null) {
        setSortBy("nearest_transit");
      } else if (sortBy === "nearest_transit") {
        setSortBy("nearest");
      }
      return next;
    });
  };

  return (
    <SafeAreaView
      style={[styles.page, { backgroundColor: colours.primary_bg }]}
    >
      {/* Header with Back button and Search Bar */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: colours.border_1,
            backgroundColor: colours.primary_bg,
          },
        ]}
      >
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
                    accessibilityRole="button"
                    accessibilityLabel={`Filter near ${meta.label}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => toggleTransitFilter(type)}
                    style={[
                      styles.transitFilterChip,
                      {
                        backgroundColor: active
                          ? meta.color
                          : colours.isDark
                            ? meta.bgDark
                            : meta.bgLight,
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
            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text
                    style={[styles.sectionTitle, { color: colours.heading }]}
                  >
                    RECENT SEARCHES
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear all recent searches"
                    onPress={clearRecentSearches}
                    hitSlop={8}
                  >
                    <Text
                      style={[styles.clearAllText, { color: colours.accent_1 }]}
                    >
                      Clear All
                    </Text>
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.recentList,
                    {
                      backgroundColor: colours.secondary_bg,
                      borderColor: colours.border_1,
                    },
                  ]}
                >
                  {recentSearches.map((term, index) => (
                    <View
                      key={`${term}-${index}`}
                      style={[
                        styles.recentItemRow,
                        { borderBottomColor: colours.border_1 },
                      ]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Search for ${term}`}
                        style={styles.recentItemPressable}
                        onPress={() => handleSelectTerm(term)}
                      >
                        <History color={colours.text_secondary} size={16} />
                        <Text
                          style={[
                            styles.recentText,
                            { color: colours.text_primary },
                          ]}
                        >
                          {term}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${term} from recent searches`}
                        onPress={() => removeRecentSearch(term)}
                        hitSlop={8}
                        style={styles.recentDeleteButton}
                      >
                        <X color={colours.text_placeholder} size={16} />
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
                  <Text
                    style={[styles.sectionTitle, { color: colours.heading }]}
                  >
                    POPULAR CATEGORIES
                  </Text>
                </View>
              </View>

              <View style={styles.chipsWrap}>
                {popularTags.map((tag: string, index: number) => (
                  <Pressable
                    key={`${tag}-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Search category ${tag}`}
                    style={({ pressed }) => [
                      styles.categoryChip,
                      {
                        backgroundColor: pressed
                          ? colours.accent_1
                          : colours.secondary_bg,
                        borderColor: pressed
                          ? colours.accent_1
                          : colours.border_1,
                      },
                    ]}
                    onPress={() => handleSelectTerm(tag)}
                  >
                    {({ pressed }) => (
                      <Text
                        style={[
                          styles.categoryChipText,
                          {
                            color: pressed ? "#121216" : colours.text_primary,
                          },
                        ]}
                      >
                        {tag}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* VIEW B: Active Search & Results */}
        {showResultsView && (
          <View style={styles.resultsContainer}>
            <View style={styles.sortBarWrapper}>
              <SortBar
                value={effectiveSort}
                onChange={setSortBy}
                showTransitSort={inJabodetabek}
              />
            </View>

            {hasQuery && isSearching ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colours.accent_1} />
                <Text
                  style={[
                    styles.loadingText,
                    { color: colours.text_secondary },
                  ]}
                >
                  Searching spots for &quot;{debouncedQuery}&quot;...
                </Text>
              </View>
            ) : hasQuery && searchError ? (
              <View style={styles.errorContainer}>
                <NoResults
                  title="Search failed"
                  subtitle={searchError}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry search"
                  style={[
                    styles.retryButton,
                    { backgroundColor: colours.accent_1 },
                  ]}
                  onPress={() => setRetryCount((c) => c + 1)}
                >
                  <Text style={styles.retryButtonText}>Try Again</Text>
                </Pressable>
              </View>
            ) : filteredAndSortedResults.length > 0 ? (
              <View style={styles.resultsSection}>
                <Text style={[styles.sectionTitle, { color: colours.heading }]}>
                  {activeTransitType && !hasQuery
                    ? `NEAR ${activeTransitType} (${filteredAndSortedResults.length})`
                    : `SPOTS FOUND (${filteredAndSortedResults.length})`}
                </Text>

                <View style={styles.cardsList}>
                  {filteredAndSortedResults.map((place) => (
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
                      : "Try searching with a different snack, spot, or explore tags below."
                  }
                />

                {/* Helpful category fallback chips under empty state */}
                <View style={styles.fallbackTagsSection}>
                  <Text
                    style={[styles.fallbackTitle, { color: colours.heading }]}
                  >
                    Or try exploring:
                  </Text>
                  <View style={styles.chipsWrap}>
                    {popularTags.slice(0, 6).map((tag: string, index: number) => (
                      <Pressable
                        key={`empty-${tag}-${index}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Search category ${tag}`}
                        style={[
                          styles.categoryChip,
                          {
                            backgroundColor: colours.secondary_bg,
                            borderColor: colours.border_1,
                          },
                        ]}
                        onPress={() => handleSelectTerm(tag)}
                      >
                        <Text
                          style={[
                            styles.categoryChipText,
                            { color: colours.text_primary },
                          ]}
                        >
                          {tag}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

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
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: 1,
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
    marginBottom: 16,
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
    minHeight: 36,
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
    letterSpacing: 0.5,
  },
  clearAllText: {
    fontSize: 13,
    fontWeight: "700",
  },
  recentList: {
    borderRadius: 14,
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
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 9,
    minHeight: 38,
    justifyContent: "center",
    shadowColor: "#0A0B1A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "700",
  },
  resultsContainer: {
    width: "100%",
  },
  sortBarWrapper: {
    marginBottom: 16,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: "600",
  },
  errorContainer: {
    alignItems: "center",
    paddingTop: 20,
    gap: 16,
  },
  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  retryButtonText: {
    color: "#121216",
    fontSize: 14,
    fontWeight: "700",
  },
  resultsSection: {
    gap: 14,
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
  },
});
