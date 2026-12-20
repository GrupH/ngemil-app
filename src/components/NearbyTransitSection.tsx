import { useTheme } from "@/context/ThemeContext";
import {
  DEFAULT_TRANSIT_RADIUS_M,
  getNearbyTransitStations,
  isInsideJabodetabek,
  TRANSIT_META,
  TRANSIT_TYPES,
} from "@/lib/transit";
import { NearbyTransitStation, TransitType } from "@/types/types";
import { Bus, ExternalLink, Footprints, TrainFront } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

type NearbyTransitSectionProps = {
  latitude?: number | null;
  longitude?: number | null;
  maxDistanceM?: number;
  compact?: boolean;
};

export default function NearbyTransitSection({
  latitude,
  longitude,
  maxDistanceM = DEFAULT_TRANSIT_RADIUS_M,
  compact = false,
}: NearbyTransitSectionProps) {
  const { colours } = useTheme();
  const [selectedType, setSelectedType] = useState<TransitType | "ALL">("ALL");

  const inJabodetabek = isInsideJabodetabek(latitude, longitude);

  const allNearbyStations = useMemo(() => {
    if (!inJabodetabek) return [];
    return getNearbyTransitStations(latitude, longitude, {
      maxDistanceM,
      limit: 20,
    });
  }, [inJabodetabek, latitude, longitude, maxDistanceM]);

  const availableTypes = useMemo(() => {
    const present = new Set(allNearbyStations.map((s) => s.type));
    return TRANSIT_TYPES.filter((t) => present.has(t));
  }, [allNearbyStations]);

  const displayedStations = useMemo(() => {
    const filtered =
      selectedType === "ALL"
        ? allNearbyStations
        : allNearbyStations.filter((s) => s.type === selectedType);
    return filtered.slice(0, compact ? 3 : 6);
  }, [allNearbyStations, selectedType, compact]);

  if (!inJabodetabek) return null;

  const handleOpenDirections = (station: NearbyTransitStation) => {
    const url = `https://www.google.com/maps/dir/?api=1&origin=${station.latitude},${station.longitude}&destination=${latitude},${longitude}&travelmode=walking`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View style={styles.sectionContainer}>
      <Text style={[styles.sectionHeading, { color: colours.heading }]}>
        NEARBY TRANSIT
      </Text>

      {!compact && availableTypes.length > 1 && (
        <View style={styles.filterRow}>
          <Pressable
            onPress={() => setSelectedType("ALL")}
            hitSlop={4}
            style={[
              styles.filterChip,
              {
                backgroundColor:
                  selectedType === "ALL"
                    ? colours.accent_1
                    : colours.secondary_bg,
                borderColor:
                  selectedType === "ALL" ? colours.accent_1 : colours.border_1,
              },
            ]}
          >
            <Text
              style={[
                styles.filterChipText,
                {
                  color:
                    selectedType === "ALL"
                      ? colours.secondary_bg
                      : colours.text_secondary,
                },
              ]}
            >
              All
            </Text>
          </Pressable>

          {availableTypes.map((type) => {
            const meta = TRANSIT_META[type];
            const active = selectedType === type;
            return (
              <Pressable
                key={type}
                onPress={() => setSelectedType(type)}
                hitSlop={4}
                style={[
                  styles.filterChip,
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
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? "#FFFFFF" : meta.color },
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {displayedStations.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            {
              backgroundColor: colours.card_bg,
              borderColor: colours.border_1,
            },
          ]}
        >
          <Text style={[styles.emptyText, { color: colours.text_secondary }]}>
            No KRL, TJ, MRT, or LRT stations found within{" "}
            {(maxDistanceM / 1000).toFixed(0)} km.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {displayedStations.map((station) => {
            const meta = TRANSIT_META[station.type];
            const badgeBg = colours.isDark ? meta.bgDark : meta.bgLight;
            const Icon = station.type === "TJ" ? Bus : TrainFront;

            return (
              <Pressable
                key={station.id}
                onPress={() => handleOpenDirections(station)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: colours.card_bg,
                    borderColor: colours.border_1,
                  },
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={[styles.typeBadge, { backgroundColor: badgeBg }]}>
                  <Icon color={meta.color} size={14} strokeWidth={2.4} />
                  <Text style={[styles.typeText, { color: meta.color }]}>
                    {meta.label}
                  </Text>
                </View>

                <View style={styles.stationInfo}>
                  <Text
                    style={[
                      styles.stationName,
                      { color: colours.text_primary },
                    ]}
                    numberOfLines={1}
                  >
                    {station.name}
                  </Text>
                  <Text
                    style={[
                      styles.stationLine,
                      { color: colours.text_secondary },
                    ]}
                    numberOfLines={1}
                  >
                    {station.line}
                  </Text>
                </View>

                <View style={styles.distanceCol}>
                  <Text
                    style={[
                      styles.distanceText,
                      { color: colours.text_primary },
                    ]}
                  >
                    {station.distanceLabel}
                  </Text>
                  <View style={styles.walkRow}>
                    <Footprints color={colours.text_secondary} size={11} />
                    <Text
                      style={[
                        styles.walkText,
                        { color: colours.text_secondary },
                      ]}
                    >
                      {station.walkMinutes} min
                    </Text>
                    {!compact && (
                      <ExternalLink
                        color={colours.text_placeholder}
                        size={10}
                      />
                    )}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionContainer: {
    marginBottom: 24,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 12,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 10,
  },
  rowPressed: {
    opacity: 0.78,
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    minWidth: 56,
    justifyContent: "center",
  },
  typeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  stationInfo: {
    flex: 1,
    gap: 1,
  },
  stationName: {
    fontSize: 13,
    fontWeight: "700",
  },
  stationLine: {
    fontSize: 11,
    fontWeight: "500",
  },
  distanceCol: {
    alignItems: "flex-end",
    gap: 2,
  },
  distanceText: {
    fontSize: 12,
    fontWeight: "800",
  },
  walkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  walkText: {
    fontSize: 11,
    fontWeight: "500",
  },
  emptyBox: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 18,
  },
});
