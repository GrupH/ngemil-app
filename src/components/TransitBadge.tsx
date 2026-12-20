import { useTheme } from "@/context/ThemeContext";
import { TRANSIT_META } from "@/lib/transit";
import { NearbyTransitStation } from "@/types/types";
import { Bus, TrainFront } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";

type TransitBadgeProps = {
  station: NearbyTransitStation;
  compact?: boolean;
  showStationName?: boolean;
};

export default function TransitBadge({
  station,
  compact = false,
  showStationName = true,
}: TransitBadgeProps) {
  const { colours } = useTheme();
  const meta = TRANSIT_META[station.type];
  const bgColor = colours.isDark ? meta.bgDark : meta.bgLight;
  const Icon = station.type === "TJ" ? Bus : TrainFront;
  const iconSize = compact ? 10 : 12;

  return (
    <View
      style={[
        styles.container,
        compact ? styles.containerCompact : styles.containerRegular,
        { backgroundColor: bgColor },
      ]}
    >
      <Icon color={meta.color} size={iconSize} strokeWidth={2.4} />
      <Text
        style={[
          compact ? styles.textCompact : styles.textRegular,
          { color: meta.color },
        ]}
        numberOfLines={1}
      >
        {showStationName
          ? `${meta.label} ${station.name} · ${station.distanceLabel}`
          : `${meta.label} · ${station.walkMinutes} min`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  containerCompact: {
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  containerRegular: {
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  textCompact: {
    fontSize: 10,
    fontWeight: "700",
    flexShrink: 1,
  },
  textRegular: {
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
  },
});
