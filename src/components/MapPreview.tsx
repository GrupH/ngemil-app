import { useNearbyLocationContext } from "@/context/NearbyLocationContext";
import { useTheme } from "@/context/ThemeContext";
import { getTransitStationsGeoJSON, isInsideJabodetabek } from "@/lib/transit";
import { CoordsType } from "@/types/types";
import Mapbox from "@rnmapbox/maps";
import { useRouter } from "expo-router";
import { Expand } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function MapPreview({ coords }: { coords: CoordsType | null }) {
  const router = useRouter();
  const { colours, isDarkMode } = useTheme();
  const { nearbyLocations, isLoading } = useNearbyLocationContext();

  const spotsGeoJSON = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: nearbyLocations.map((location, index) => ({
        type: "Feature",
        id: location.id,
        properties: {
          id: location.id,
          title: location.title,
          isFeatured: index === 0,
        },
        geometry: {
          type: "Point",
          coordinates: [location.longitude, location.latitude],
        },
      })),
    }),
    [nearbyLocations],
  );

  const showTransitOverlay =
    coords === null || isInsideJabodetabek(coords.latitude, coords.longitude);

  const transitGeoJSON = useMemo<GeoJSON.FeatureCollection>(
    () => getTransitStationsGeoJSON(),
    [],
  );

  return (
    <View
      style={[
        styles.mapCard,
        {
          backgroundColor: colours.border_1,
          borderColor: colours.border_1,
        },
      ]}
    >
      <Mapbox.MapView
        style={StyleSheet.absoluteFill}
        styleURL={
          isDarkMode
            ? "mapbox://styles/mapbox/dark-v11"
            : "mapbox://styles/qrome/cms5onyxy000r01rd2e5w8fas"
        }
        zoomEnabled={false}
        scrollEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        logoEnabled={false}
        attributionEnabled={false}
        scaleBarEnabled={false}
      >
        <Mapbox.Camera
          zoomLevel={14}
          followZoomLevel={14}
          followUserLocation={true}
          followUserMode={Mapbox.UserTrackingMode.Follow}
          centerCoordinate={
            coords ? [coords.longitude, coords.latitude] : [106.8272, -6.1751]
          }
        />

        {/* Subtle transit station dots underneath spot markers (Jabodetabek only) */}
        {showTransitOverlay && (
          <Mapbox.ShapeSource
            id="preview-transit-source"
            shape={transitGeoJSON}
          >
            <Mapbox.CircleLayer
              id="preview-transit-dots"
              style={{
                circleColor: ["get", "color"],
                circleStrokeColor: colours.secondary_bg,
                circleStrokeWidth: 1.5,
                circleRadius: 4.5,
                circleOpacity: 0.85,
              }}
            />
          </Mapbox.ShapeSource>
        )}

        {/* Clustered & individual spot markers */}
        {!isLoading && nearbyLocations.length > 0 && (
          <Mapbox.ShapeSource
            id="preview-spots-source"
            shape={spotsGeoJSON}
            cluster
            clusterRadius={38}
            clusterMaxZoomLevel={15}
          >
            {/* Cluster outer glow halo */}
            <Mapbox.CircleLayer
              id="preview-clusters-halo"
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
                circleOpacity: isDarkMode ? 0.3 : 0.22,
                circleRadius: [
                  "step",
                  ["get", "point_count"],
                  21,
                  10,
                  25,
                  30,
                  29,
                ],
              }}
            />

            {/* Cluster separating ring */}
            <Mapbox.CircleLayer
              id="preview-clusters-ring"
              filter={["has", "point_count"]}
              style={{
                circleColor: colours.secondary_bg,
                circleOpacity: 0.96,
                circleRadius: [
                  "step",
                  ["get", "point_count"],
                  16,
                  10,
                  19,
                  30,
                  22,
                ],
              }}
            />

            {/* Cluster filled density core */}
            <Mapbox.CircleLayer
              id="preview-clusters-core"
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
                  13.5,
                  10,
                  16.5,
                  30,
                  19.5,
                ],
              }}
            />

            {/* Cluster bold count label */}
            <Mapbox.SymbolLayer
              id="preview-clusters-count"
              filter={["has", "point_count"]}
              style={{
                textField: ["get", "point_count_abbreviated"],
                textFont: ["Open Sans Bold", "Arial Unicode MS Bold"],
                textSize: 12,
                textColor: "#FFFFFF",
                textAllowOverlap: true,
                textIgnorePlacement: true,
              }}
            />

            {/* Single spot soft halo */}
            <Mapbox.CircleLayer
              id="preview-spots-halo"
              filter={["!", ["has", "point_count"]]}
              style={{
                circleColor: [
                  "case",
                  ["==", ["get", "isFeatured"], true],
                  "#6366F1",
                  colours.accent_1,
                ],
                circleOpacity: isDarkMode ? 0.32 : 0.24,
                circleRadius: [
                  "case",
                  ["==", ["get", "isFeatured"], true],
                  17,
                  12,
                ],
              }}
            />

            {/* Single spot ringed marker */}
            <Mapbox.CircleLayer
              id="preview-spots-dot"
              filter={["!", ["has", "point_count"]]}
              style={{
                circleColor: [
                  "case",
                  ["==", ["get", "isFeatured"], true],
                  "#6366F1",
                  colours.accent_1,
                ],
                circleStrokeColor: "#FFFFFF",
                circleStrokeWidth: 2.5,
                circleRadius: [
                  "case",
                  ["==", ["get", "isFeatured"], true],
                  9,
                  7,
                ],
              }}
            />

            {/* Collision-free spot name labels */}
            <Mapbox.SymbolLayer
              id="preview-spots-labels"
              filter={["!", ["has", "point_count"]]}
              style={{
                textField: ["get", "title"],
                textFont: ["Open Sans Bold", "Arial Unicode MS Regular"],
                textSize: [
                  "case",
                  ["==", ["get", "isFeatured"], true],
                  11.5,
                  10.5,
                ],
                textOffset: [0, 1.3],
                textAnchor: "top",
                textMaxWidth: 9,
                textColor: colours.text_primary,
                textHaloColor: colours.secondary_bg,
                textHaloWidth: 1.8,
                symbolSortKey: [
                  "case",
                  ["==", ["get", "isFeatured"], true],
                  0,
                  1,
                ],
                textAllowOverlap: false,
                textOptional: true,
              }}
            />
          </Mapbox.ShapeSource>
        )}

        {coords && <Mapbox.UserLocation visible={true} />}
      </Mapbox.MapView>

      <Pressable
        onPress={() => router.push("/map")}
        style={[
          styles.openMapButton,
          {
            backgroundColor: colours.accent_1,
            borderColor: colours.border_1,
          },
        ]}
      >
        <Expand size={16} color={colours.secondary_bg} />
        <Text
          style={[styles.openMapButtonText, { color: colours.secondary_bg }]}
        >
          Expand
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  mapCard: {
    height: 240,
    borderRadius: 12,
    borderWidth: 2,
    marginTop: 24,
    padding: 16,
    overflow: "hidden",
    position: "relative",
  },
  openMapButton: {
    position: "absolute",
    bottom: 16,
    right: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 100,
    borderWidth: 2,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
  },
  openMapButtonText: {
    fontSize: 14,
    fontWeight: "800",
  },
});
