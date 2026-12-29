import LocationOffBanner from "@/components/LocationOffBanner";
import LocationPill from "@/components/LocationPill";
import MapPreview from "@/components/MapPreview";
import NearbySpotCard from "@/components/NearbySpotCard";
import NoResults from "@/components/NoResults";
import PlaceDetailModal from "@/components/PlaceDetailModal";
import ProfileButton from "@/components/ProfileButton";
import SearchBar from "@/components/SearchBar";
import HomeSkeleton from "@/components/Skeleton/HomeSkeleton";
import SortBar from "@/components/SortBar";
import SpotOfTheDayCard from "@/components/SpotOfTheDayCard";
import { useLocationContext } from "@/context/LocationContext";
import { useNearbyLocationContext } from "@/context/NearbyLocationContext";
import { useTheme } from "@/context/ThemeContext";
import {
  getLocationById,
  LocationSortOption,
  sortLocations,
} from "@/lib/locations";
import { isInsideJabodetabek } from "@/lib/transit";
import { PlaceData } from "@/types/types";
import Mapbox from "@rnmapbox/maps";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_TOKEN!);

const App = () => {
  const { colours } = useTheme();
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [selectedPlace, setSelectedPlace] = useState<PlaceData | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [nearbySort, setNearbySort] = useState<LocationSortOption>("nearest");
  const router = useRouter();
  const {
    name: locationName,
    coords,
    isLoading: locationLoading,
    locationOffReason,
    retryLocation,
    isManual,
  } = useLocationContext();
  const queryClient = useQueryClient();
  const inJabodetabek =
    coords !== null && isInsideJabodetabek(coords.latitude, coords.longitude);

  const handleOpenPlace = async (place: PlaceData) => {
    setSelectedPlace(place);
    setModalVisible(true);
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

  const onRefresh = async () => {
    setRefreshing(true);

    retryLocation();

    const latKey = coords ? Math.round(coords.latitude * 200) / 200 : null;
    const lngKey = coords ? Math.round(coords.longitude * 200) / 200 : null;

    try {
      await queryClient.refetchQueries({
        queryKey: ["nearbyLocations", latKey, lngKey],
      });
    } catch (err) {
      console.error(err); // TODO: REPLACE WITH TOAST
    } finally {
      setRefreshing(false);
    }
  };

  const { nearbyLocations, isLoading } = useNearbyLocationContext();

  const spotOfTheDay = nearbyLocations[0];
  const effectiveNearbySort: LocationSortOption =
    !inJabodetabek && nearbySort === "nearest_transit" ? "nearest" : nearbySort;

  const sortedNearbyLocations = useMemo(
    () => sortLocations(nearbyLocations, effectiveNearbySort),
    [nearbyLocations, effectiveNearbySort],
  );

  const showLocationOff =
    !isManual && !coords && !locationLoading && locationOffReason !== null;

  if (locationLoading && !coords) return <HomeSkeleton fullPage={true} />;

  return (
    <SafeAreaView
      style={[styles.page, { backgroundColor: colours.primary_bg }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colours.accent_1]}
          />
        }
      >
        {/* Header Section */}
        <View style={styles.headerRow}>
          <LocationPill
            title={locationName}
            onPress={() => router.push("/map")}
          />
          <ProfileButton onPress={() => router.push("/profile")} />
        </View>

        {/* Map Card Preview */}
        <MapPreview coords={coords} />

        {/* Search Bar Section */}
        <View style={styles.searchBarContainer}>
          <SearchBar
            placeholder="Search for snacks or hangout spots..."
            value=""
            editable={false}
            onPress={() => router.push("/search" as any)}
          />
        </View>

        {showLocationOff ? (
          <LocationOffBanner
            reason={locationOffReason!}
            onChooseLocation={() => router.push("/map")}
            onRetry={retryLocation}
          />
        ) : isLoading ? (
          <HomeSkeleton fullPage={false} />
        ) : (
          <>
            {/* Spot of the Day Section */}
            {spotOfTheDay && (
              <View style={styles.spotSection}>
                <Text style={[styles.sectionTitle, { color: colours.heading }]}>
                  SPOT OF THE DAY
                </Text>
                <SpotOfTheDayCard
                  imageUrl={spotOfTheDay.imageUrl}
                  title={spotOfTheDay.title}
                  rating={spotOfTheDay.rating}
                  distance={spotOfTheDay.distance}
                  tags={spotOfTheDay.tags}
                  description={spotOfTheDay.description}
                  nearestTransit={spotOfTheDay.nearestTransit}
                  onPress={() => handleOpenPlace(spotOfTheDay)}
                />
              </View>
            )}

            {/* Nearby Spots Section */}
            <View style={styles.nearbySection}>
              <Text style={[styles.sectionTitle, { color: colours.heading }]}>
                NEARBY
              </Text>
              {sortedNearbyLocations.length > 1 && (
                <SortBar
                  value={effectiveNearbySort}
                  onChange={setNearbySort}
                  showTransitSort={inJabodetabek}
                />
              )}
              {sortedNearbyLocations && sortedNearbyLocations.length > 1 ? (
                <View style={styles.gridContainer}>
                  {sortedNearbyLocations.map((spot: PlaceData) => (
                    <View key={spot.id} style={styles.gridColumn}>
                      <NearbySpotCard
                        imageUrl={spot.imageUrl}
                        title={spot.title}
                        rating={spot.rating}
                        distance={spot.distance}
                        tags={spot.tags}
                        description={spot.description}
                        nearestTransit={spot.nearestTransit}
                        onPress={() => handleOpenPlace(spot)}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <NoResults
                  title="Nothing nearby the selected area"
                  subtitle="Try widening your search radius or check back later."
                />
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Place Detail Modal Popup */}
      <PlaceDetailModal
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
        place={selectedPlace}
      />
    </SafeAreaView>
  );
};

export default App;

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  scrollContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
  },
  searchBarContainer: {
    marginTop: 24,
    width: "100%",
  },
  spotSection: {
    marginTop: 32,
    gap: 12,
  },
  nearbySection: {
    marginTop: 32,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  gridContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 16,
  },
  gridColumn: {
    width: "47.5%",
  },
});
