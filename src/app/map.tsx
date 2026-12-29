import AddLocationModal from "@/components/AddLocationModal";
import BackButton from "@/components/BackButton";
import Chip from "@/components/Map/Chip";
import LocationSelector, {
  LocationResult,
} from "@/components/Map/LocationSelector";
import ModalComponent from "@/components/ModalComponent";
import PlaceDetailModal from "@/components/PlaceDetailModal";
import SearchResultCard from "@/components/SearchResultCard";
import { useLocationContext } from "@/context/LocationContext";
import { useNearbyLocationContext } from "@/context/NearbyLocationContext";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/hooks/auth";
import { calculateDistanceKm, getLocationById } from "@/lib/locations";
import {
  estimateWalkMinutes,
  formatDistanceM,
  getTransitStationsGeoJSON,
  isInsideJabodetabek,
  TRANSIT_META,
  TRANSIT_TYPES,
} from "@/lib/transit";
import {
  CoordsType,
  PlaceData,
  TransitStation,
  TransitType,
} from "@/types/types";
import Mapbox from "@rnmapbox/maps";
import { useRouter } from "expo-router";
import {
  Bus,
  Footprints,
  LocateFixed,
  MapPin,
  Plus,
  TrainFront,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_TOKEN!);

export default function MapPage() {
  const {
    fullName: locationName,
    coords,
    selectCoords,
    followUser,
    isManual,
  } = useLocationContext();
  const { user } = useAuth();
  const router = useRouter();
  const { colours, isDarkMode } = useTheme();

  const { nearbyLocations, isLoading } = useNearbyLocationContext();

  const [currLocation, setCurrLocation] = useState<string>(locationName);
  const [currCoords, setCurrCoords] = useState<CoordsType | null>(coords);
  const [modalVisible, setModalVisible] = useState<boolean>(false);

  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [pickerCenter, setPickerCenter] = useState<CoordsType | null>(null);

  const [zoomLevel, setZoomLevel] = useState<number>(0);

  const [showTransit, setShowTransit] = useState<boolean>(true);
  const [selectedTransitTypes, setSelectedTransitTypes] = useState<
    TransitType[]
  >([]);
  const [selectedStation, setSelectedStation] = useState<TransitStation | null>(
    null,
  );
  const [selectedGroup, setSelectedGroup] = useState<PlaceData[] | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<PlaceData | null>(null);
  const [placeModalVisible, setPlaceModalVisible] = useState(false);
  const [isMapInJabodetabek, setIsMapInJabodetabek] = useState<boolean>(
    () =>
      coords === null || isInsideJabodetabek(coords.latitude, coords.longitude),
  );

  const cameraRef = useRef<Mapbox.Camera>(null);
  const shapeSourceRef = useRef<Mapbox.ShapeSource>(null);

  useEffect(() => {
    setCurrLocation(locationName);
    setCurrCoords(coords);
  }, [locationName, coords]);

  function handleStartPicking(startCoords: CoordsType) {
    setPickerCenter(startCoords);
    setModalVisible(false);
    setIsPickingLocation(true);
  }

  function handleCameraChanged(state: Mapbox.MapState) {
    const zoom = state.properties.zoom;
    setZoomLevel(zoom);

    const [longitude, latitude] = state.properties.center;
    const inRegion = isInsideJabodetabek(latitude, longitude);
    setIsMapInJabodetabek((prev) => {
      if (prev === inRegion) return prev;
      if (!inRegion) setSelectedStation(null);
      return inRegion;
    });

    if (!isPickingLocation) return;
    setPickerCenter({ latitude, longitude });
  }

  function handleConfirmPick() {
    setIsPickingLocation(false);
    setModalVisible(true);
  }

  function handleCancelPick() {
    setIsPickingLocation(false);
    setModalVisible(true);
  }

  function handleChangeLocation(location: LocationResult) {
    selectCoords({
      latitude: location.latitude,
      longitude: location.longitude,
    });
    cameraRef.current?.setCamera({
      centerCoordinate: [location.longitude, location.latitude],
      zoomLevel: 15,
      animationDuration: 450,
    });
  }

  async function handleClusterPress(e: any) {
    const feature = e.features?.[0];
    if (!feature) return;

    if (!feature.properties?.cluster) {
      cameraRef.current?.setCamera({
        centerCoordinate: feature.geometry.coordinates,
        zoomLevel: Math.max(zoomLevel, 15),
        animationDuration: 400,
      });
      return;
    }

    const zoom = await shapeSourceRef.current?.getClusterExpansionZoom(feature);
    cameraRef.current?.setCamera({
      centerCoordinate: feature.geometry.coordinates,
      zoomLevel: zoom ?? zoomLevel + 1,
      animationDuration: 400,
    });
  }

  const locationsGeoJSON = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: nearbyLocations.map((l) => ({
        type: "Feature",
        id: l.id,
        properties: { id: l.id, title: l.title },
        geometry: { type: "Point", coordinates: [l.longitude, l.latitude] },
      })),
    }),
    [nearbyLocations],
  );

  // Group spots sharing the exact same (or ~1m) coordinates so markers don't stack
  const groupedLocations = useMemo(() => {
    const map = new Map<
      string,
      { key: string; latitude: number; longitude: number; spots: PlaceData[] }
    >();

    for (const loc of nearbyLocations) {
      if (!loc.id) continue;
      const key = `${loc.latitude.toFixed(5)},${loc.longitude.toFixed(5)}`;
      const existing = map.get(key);
      if (existing) {
        existing.spots.push(loc);
      } else {
        map.set(key, {
          key,
          latitude: loc.latitude,
          longitude: loc.longitude,
          spots: [loc],
        });
      }
    }

    return Array.from(map.values());
  }, [nearbyLocations]);

  async function handleOpenPlace(place: PlaceData) {
    setSelectedGroup(null);
    setSelectedStation(null);
    setSelectedPlace(place);
    setPlaceModalVisible(true);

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
  }

  const transitGeoJSON = useMemo<GeoJSON.FeatureCollection>(
    () => getTransitStationsGeoJSON(selectedTransitTypes),
    [selectedTransitTypes],
  );

  function toggleTransitType(type: TransitType) {
    if (!showTransit) {
      setShowTransit(true);
      setSelectedTransitTypes([type]);
      return;
    }
    setSelectedTransitTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }

  function handleTransitPress(e: any) {
    const feature = e.features?.[0];
    if (!feature?.properties) return;
    const props = feature.properties;
    const [longitude, latitude] = feature.geometry.coordinates;
    setSelectedStation({
      id: props.id,
      name: props.name,
      type: props.type as TransitType,
      line: props.line,
      latitude,
      longitude,
    });
  }

  const activeRegionInJabodetabek = isMapInJabodetabek;

  const selectedStationDistanceM = useMemo(() => {
    if (
      !selectedStation ||
      !coords ||
      !isInsideJabodetabek(coords.latitude, coords.longitude)
    ) {
      return null;
    }
    return (
      calculateDistanceKm(
        coords.latitude,
        coords.longitude,
        selectedStation.latitude,
        selectedStation.longitude,
      ) * 1000
    );
  }, [selectedStation, coords]);

  return (
    <View style={[styles.page, { backgroundColor: colours.primary_bg }]}>
      {!isPickingLocation && (
        <View style={styles.headerWrapper}>
          <View style={styles.headerContainer}>
            <BackButton
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/")
              }
              type="Back"
            />
            <LocationSelector
              currLocation={currLocation}
              onSelect={handleChangeLocation}
            />
          </View>

          {/* Transit layer filter pills (Jabodetabek only) */}
          {activeRegionInJabodetabek && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.transitFilterRow}
            >
              <Pressable
                onPress={() => {
                  setShowTransit((prev) => {
                    if (prev) setSelectedStation(null);
                    return !prev;
                  });
                }}
                style={[
                  styles.transitPill,
                  {
                    backgroundColor: showTransit
                      ? colours.accent_1
                      : colours.secondary_bg,
                    borderColor: showTransit
                      ? colours.accent_1
                      : colours.border_1,
                  },
                ]}
              >
                <TrainFront
                  color={showTransit ? "#FFFFFF" : colours.text_primary}
                  size={14}
                  strokeWidth={2.4}
                />
                <Text
                  style={[
                    styles.transitPillText,
                    { color: showTransit ? "#FFFFFF" : colours.text_primary },
                  ]}
                >
                  Transport
                </Text>
              </Pressable>

              {TRANSIT_TYPES.map((type) => {
                const meta = TRANSIT_META[type];
                const isActive =
                  showTransit && selectedTransitTypes.includes(type);
                const Icon = type === "TJ" ? Bus : TrainFront;
                return (
                  <Pressable
                    key={type}
                    onPress={() => toggleTransitType(type)}
                    style={[
                      styles.transitPill,
                      {
                        backgroundColor: isActive
                          ? meta.color
                          : colours.secondary_bg,
                        borderColor: isActive ? meta.color : colours.border_1,
                      },
                    ]}
                  >
                    <Icon
                      color={isActive ? "#FFFFFF" : meta.color}
                      size={13}
                      strokeWidth={2.4}
                    />
                    <Text
                      style={[
                        styles.transitPillText,
                        { color: isActive ? "#FFFFFF" : meta.color },
                      ]}
                    >
                      {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      {!isPickingLocation && (
        <>
          {isManual && coords && !selectedStation && (
            <View style={styles.resetLocationContainer}>
              <Pressable
                style={[
                  styles.resetLocationIconCircle,
                  {
                    backgroundColor: colours.secondary_bg,
                    borderColor: colours.border_1,
                  },
                ]}
                onPress={followUser}
              >
                <LocateFixed
                  color={colours.accent_1}
                  size={28}
                  strokeWidth={2}
                />
              </Pressable>
            </View>
          )}
          {!isPickingLocation &&
            activeRegionInJabodetabek &&
            selectedStation && (
              <View
                style={[
                  styles.stationCard,
                  {
                    backgroundColor: colours.card_bg,
                    borderColor: colours.border_1,
                  },
                ]}
              >
                <View style={styles.stationCardHeader}>
                  <View
                    style={[
                      styles.stationTypeBadge,
                      {
                        backgroundColor: colours.isDark
                          ? TRANSIT_META[selectedStation.type].bgDark
                          : TRANSIT_META[selectedStation.type].bgLight,
                      },
                    ]}
                  >
                    {selectedStation.type === "TJ" ? (
                      <Bus
                        color={TRANSIT_META[selectedStation.type].color}
                        size={13}
                        strokeWidth={2.4}
                      />
                    ) : (
                      <TrainFront
                        color={TRANSIT_META[selectedStation.type].color}
                        size={13}
                        strokeWidth={2.4}
                      />
                    )}
                    <Text
                      style={[
                        styles.stationTypeText,
                        { color: TRANSIT_META[selectedStation.type].color },
                      ]}
                    >
                      {TRANSIT_META[selectedStation.type].label}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => setSelectedStation(null)}
                    hitSlop={8}
                  >
                    <X color={colours.text_secondary} size={18} />
                  </Pressable>
                </View>

                <Text
                  style={[
                    styles.stationCardTitle,
                    { color: colours.text_primary },
                  ]}
                >
                  {selectedStation.name}
                </Text>
                <Text
                  style={[
                    styles.stationCardSubtitle,
                    { color: colours.text_secondary },
                  ]}
                >
                  {selectedStation.line}
                </Text>

                <View style={styles.stationCardFooter}>
                  {selectedStationDistanceM !== null && (
                    <View style={styles.stationDistRow}>
                      <Footprints color={colours.text_secondary} size={13} />
                      <Text
                        style={[
                          styles.stationDistText,
                          { color: colours.text_primary },
                        ]}
                      >
                        {formatDistanceM(selectedStationDistanceM)} ·{" "}
                        {estimateWalkMinutes(selectedStationDistanceM)} min walk
                      </Text>
                    </View>
                  )}

                  <Pressable
                    onPress={() => {
                      selectCoords({
                        latitude: selectedStation.latitude,
                        longitude: selectedStation.longitude,
                      });
                      cameraRef.current?.setCamera({
                        centerCoordinate: [
                          selectedStation.longitude,
                          selectedStation.latitude,
                        ],
                        zoomLevel: 15,
                        animationDuration: 450,
                      });
                      setSelectedStation(null);
                    }}
                    style={[
                      styles.exploreAreaButton,
                      { backgroundColor: colours.accent_1 },
                    ]}
                  >
                    <Text style={styles.exploreAreaText}>Explore nearby</Text>
                  </Pressable>
                </View>
              </View>
            )}
          {coords && !selectedStation && (
            <View style={styles.addLocationContainer}>
              <Pressable
                style={[
                  styles.addLocationIconCircle,
                  { backgroundColor: colours.accent_1 },
                ]}
                onPress={() => {
                  if (!user) {
                    router.push({
                      pathname: "/auth",
                      params: { redirectTo: "/map" },
                    });
                    return;
                  }
                  setModalVisible(true);
                }}
              >
                <Plus color="#FFFFFF" size={28} strokeWidth={2} />
              </Pressable>
            </View>
          )}
        </>
      )}

      <AddLocationModal
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
        coords={pickerCenter ?? currCoords}
        onRequestPickLocation={handleStartPicking}
      />

      {/* Grouped spots bottom sheet for overlapping coordinates */}
      <ModalComponent
        visible={selectedGroup !== null}
        onClose={() => setSelectedGroup(null)}
        maxHeight="70%"
      >
        <Text style={[styles.groupSheetTitle, { color: colours.text_primary }]}>
          {selectedGroup?.length ?? 0} spots at this location
        </Text>
        {selectedGroup?.[0]?.address ? (
          <Text
            style={[
              styles.groupSheetSubtitle,
              { color: colours.text_secondary },
            ]}
            numberOfLines={2}
          >
            {selectedGroup[0].address}
          </Text>
        ) : null}
        <ScrollView
          style={styles.groupSheetScroll}
          contentContainerStyle={styles.groupSheetList}
          showsVerticalScrollIndicator={false}
        >
          {(selectedGroup ?? []).map((spot) => (
            <SearchResultCard
              key={spot.id}
              place={spot}
              onPress={() => handleOpenPlace(spot)}
            />
          ))}
        </ScrollView>
      </ModalComponent>

      <PlaceDetailModal
        modalVisible={placeModalVisible}
        setModalVisible={setPlaceModalVisible}
        place={selectedPlace}
      />

      {/* Picking-mode UI */}
      {isPickingLocation && (
        <>
          <BackButton
            onPress={handleCancelPick}
            style={styles.pickerBackButton}
            type="Close"
          />
          <View style={styles.pinContainer} pointerEvents="none">
            <MapPin
              color={colours.accent_1}
              size={40}
              fill={colours.accent_1}
            />
          </View>
          <View style={styles.pickerFooter}>
            <Pressable
              style={[
                styles.pickerConfirmButton,
                { backgroundColor: colours.accent_1 },
              ]}
              onPress={handleConfirmPick}
            >
              <Text
                style={[
                  styles.pickerConfirmText,
                  { color: colours.secondary_bg },
                ]}
              >
                Confirm Location
              </Text>
            </Pressable>
          </View>
        </>
      )}

      <View style={styles.container}>
        <Mapbox.MapView
          style={styles.map}
          styleURL={
            isDarkMode
              ? "mapbox://styles/mapbox/dark-v11"
              : "mapbox://styles/qrome/cms5onyxy000r01rd2e5w8fas"
          }
          scaleBarEnabled={false}
          logoEnabled={false}
          attributionEnabled={false}
          onCameraChanged={handleCameraChanged}
        >
          <Mapbox.Camera
            ref={cameraRef}
            minZoomLevel={12}
            maxZoomLevel={20}
            zoomLevel={isPickingLocation ? 18 : 16}
            followUserLocation={!isPickingLocation && !isManual}
            followUserMode={Mapbox.UserTrackingMode.Follow}
            centerCoordinate={
              isPickingLocation && pickerCenter
                ? [pickerCenter.longitude, pickerCenter.latitude]
                : coords
                  ? [coords.longitude, coords.latitude]
                  : [106.8272, -6.1751]
            }
            animationMode="flyTo"
            animationDuration={isPickingLocation ? 300 : 500}
          />
          {!isLoading &&
            zoomLevel >= 14 &&
            groupedLocations.map((group) => {
              const first = group.spots[0];
              const isMulti = group.spots.length > 1;
              return (
                <Mapbox.PointAnnotation
                  id={isMulti ? `group-${group.key}` : first.id}
                  key={isMulti ? `group-${group.key}` : first.id}
                  coordinate={[group.longitude, group.latitude]}
                  onSelected={() => {
                    if (isMulti) {
                      setSelectedStation(null);
                      setSelectedGroup(group.spots);
                    } else {
                      handleOpenPlace(first);
                    }
                  }}
                >
                  <View collapsable={false}>
                    <Chip
                      name={first.title}
                      dist={first.distance}
                      img={first.imageUrl}
                      type="detailed"
                      count={isMulti ? group.spots.length : undefined}
                    />
                  </View>
                </Mapbox.PointAnnotation>
              );
            })}
          {showTransit && activeRegionInJabodetabek && !isPickingLocation && (
            <Mapbox.ShapeSource
              id="transit-stations-source"
              shape={transitGeoJSON}
              onPress={handleTransitPress}
            >
              <Mapbox.CircleLayer
                id="transit-circles"
                style={{
                  circleColor: ["get", "color"],
                  circleStrokeColor: colours.secondary_bg,
                  circleStrokeWidth: 2.5,
                  circleRadius: [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    12,
                    5,
                    16,
                    8,
                  ],
                }}
              />
              <Mapbox.SymbolLayer
                id="transit-labels"
                minZoomLevel={13}
                style={{
                  textField: ["concat", ["get", "type"], " ", ["get", "name"]],
                  textSize: 11,
                  textOffset: [0, 1.3],
                  textAnchor: "top",
                  textColor: colours.text_primary,
                  textHaloColor: colours.secondary_bg,
                  textHaloWidth: 1.5,
                  textAllowOverlap: false,
                  textOptional: true,
                }}
              />
            </Mapbox.ShapeSource>
          )}
          {!isLoading && (
            <Mapbox.ShapeSource
              id="locations-source"
              ref={shapeSourceRef}
              shape={locationsGeoJSON}
              cluster
              clusterRadius={50}
              clusterMaxZoomLevel={13}
              onPress={handleClusterPress}
            >
              {/* Soft outer translucent glow halo for depth */}
              <Mapbox.CircleLayer
                id="clusters-outer-halo"
                maxZoomLevel={14}
                filter={["has", "point_count"]}
                style={{
                  circleColor: [
                    "step",
                    ["get", "point_count"],
                    "#949FF1",
                    10,
                    "#7B86E8",
                    30,
                    "#6366F1",
                  ],
                  circleOpacity: isDarkMode ? 0.28 : 0.2,
                  circleRadius: [
                    "step",
                    ["get", "point_count"],
                    26,
                    10,
                    31,
                    30,
                    36,
                  ],
                }}
              />

              {/* Crisp elevated ring separating bubble from map & transit dots */}
              <Mapbox.CircleLayer
                id="clusters-ring"
                maxZoomLevel={14}
                filter={["has", "point_count"]}
                style={{
                  circleColor: colours.secondary_bg,
                  circleOpacity: 0.96,
                  circleRadius: [
                    "step",
                    ["get", "point_count"],
                    20,
                    10,
                    24,
                    30,
                    28,
                  ],
                }}
              />

              {/* Filled density-stepped core bubble */}
              <Mapbox.CircleLayer
                id="clusters"
                maxZoomLevel={14}
                filter={["has", "point_count"]}
                style={{
                  circleColor: [
                    "step",
                    ["get", "point_count"],
                    "#949FF1",
                    10,
                    "#7B86E8",
                    30,
                    "#6366F1",
                  ],
                  circleStrokeColor: "#FFFFFF",
                  circleStrokeWidth: 2,
                  circleRadius: [
                    "step",
                    ["get", "point_count"],
                    17,
                    10,
                    21,
                    30,
                    25,
                  ],
                }}
              />

              {/* Bold centered count label */}
              <Mapbox.SymbolLayer
                id="cluster-count"
                maxZoomLevel={14}
                filter={["has", "point_count"]}
                style={{
                  textField: ["get", "point_count_abbreviated"],
                  textFont: ["Open Sans Bold", "Arial Unicode MS Bold"],
                  textSize: [
                    "step",
                    ["get", "point_count"],
                    13,
                    10,
                    14,
                    30,
                    16,
                  ],
                  textColor: "#FFFFFF",
                  textAllowOverlap: true,
                  textIgnorePlacement: true,
                }}
              />

              {/* Soft halo behind single unclustered spots */}
              <Mapbox.CircleLayer
                id="single-points-halo"
                maxZoomLevel={14}
                filter={["!", ["has", "point_count"]]}
                style={{
                  circleColor: colours.accent_1,
                  circleOpacity: isDarkMode ? 0.3 : 0.22,
                  circleRadius: 13,
                }}
              />

              {/* Single unclustered spot marker */}
              <Mapbox.CircleLayer
                id="single-points"
                maxZoomLevel={14}
                filter={["!", ["has", "point_count"]]}
                style={{
                  circleColor: colours.accent_1,
                  circleStrokeColor: "#FFFFFF",
                  circleStrokeWidth: 2.5,
                  circleRadius: 7.5,
                }}
              />

              {/* Spot name label under single unclustered marker */}
              <Mapbox.SymbolLayer
                id="single-point-labels"
                minZoomLevel={12.5}
                maxZoomLevel={14}
                filter={["!", ["has", "point_count"]]}
                style={{
                  textField: ["get", "title"],
                  textFont: ["Open Sans Bold", "Arial Unicode MS Regular"],
                  textSize: 11,
                  textOffset: [0, 1.35],
                  textAnchor: "top",
                  textMaxWidth: 10,
                  textColor: colours.text_primary,
                  textHaloColor: colours.secondary_bg,
                  textHaloWidth: 1.8,
                  textOptional: true,
                }}
              />
            </Mapbox.ShapeSource>
          )}
          {coords && !isPickingLocation && (
            <Mapbox.UserLocation visible={true} />
          )}
        </Mapbox.MapView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  container: {
    height: "100%",
    width: "100%",
  },
  headerWrapper: {
    position: "absolute",
    width: "100%",
    top: 0,
    zIndex: 10,
  },
  headerContainer: {
    width: "100%",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 12,
    flexDirection: "row",
    gap: 24,
  },
  transitFilterRow: {
    paddingHorizontal: 24,
    gap: 8,
    paddingBottom: 4,
  },
  transitPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1.5,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  transitPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  stationCard: {
    position: "absolute",
    bottom: 24,
    left: 20,
    right: 20,
    zIndex: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    gap: 6,
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  stationCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stationTypeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  stationTypeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  stationCardTitle: {
    fontSize: 16,
    fontWeight: "800",
    marginTop: 2,
  },
  stationCardSubtitle: {
    fontSize: 12,
    fontWeight: "500",
  },
  stationCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    gap: 10,
  },
  stationDistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
  },
  stationDistText: {
    fontSize: 12,
    fontWeight: "700",
  },
  exploreAreaButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  exploreAreaText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  map: {
    flex: 1,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 2,
    paddingHorizontal: 14,
    gap: 10,
    elevation: 2,
    flex: 1,
  },
  input: {
    fontSize: 14,
    flex: 1,
  },
  addLocationContainer: {
    position: "absolute",
    padding: 24,
    bottom: 0,
    right: 0,
    zIndex: 10,
  },
  addLocationIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 99,
    alignItems: "center",
    justifyContent: "center",
  },
  resetLocationContainer: {
    position: "absolute",
    padding: 24,
    bottom: 0,
    left: 0,
    zIndex: 10,
  },
  resetLocationIconCircle: {
    width: 60,
    height: 60,
    borderWidth: 2,
    borderRadius: 99,
    alignItems: "center",
    justifyContent: "center",
  },
  pinContainer: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginLeft: -20,
    marginTop: -40,
    zIndex: 10,
  },
  pickerFooter: {
    position: "absolute",
    padding: 24,
    bottom: 0,
    width: "100%",
    flexDirection: "row",
    gap: 12,
    zIndex: 10,
  },
  pickerConfirmButton: {
    flex: 2,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  pickerConfirmText: {
    fontWeight: "700",
    fontSize: 15,
  },
  pickerBackButton: {
    position: "absolute",
    zIndex: 10,
    top: 24,
    left: 24,
  },
  annotationImg: {
    width: 40,
    height: 40,
    borderRadius: 999,
    borderWidth: 4,
  },
  groupSheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    marginTop: 4,
  },
  groupSheetSubtitle: {
    fontSize: 13,
    fontWeight: "500",
    marginTop: 4,
    marginBottom: 14,
  },
  groupSheetScroll: {
    flexShrink: 1,
  },
  groupSheetList: {
    gap: 10,
    paddingBottom: 16,
  },
});
