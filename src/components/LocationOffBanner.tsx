import { useTheme } from "@/context/ThemeContext";
import { LocationOffReason } from "@/hooks/useLocation";
import { MapPinOff, RefreshCw, Search } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

type LocationOffBannerProps = {
  reason: Exclude<LocationOffReason, null>;
  onChooseLocation: () => void;
  onRetry: () => void;
};

export default function LocationOffBanner({
  reason,
  onChooseLocation,
  onRetry,
}: LocationOffBannerProps) {
  const { colours } = useTheme();
  const isDenied = reason === "permission_denied";

  const title = isDenied
    ? "Location permission denied"
    : "Location is turned off";
  const subtitle = isDenied
    ? "Allow location access in Settings or choose a location manually on the map to see nearby spots."
    : "Turn on your device location or choose a location manually on the map to see nearby spots.";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colours.secondary_bg,
          borderColor: colours.border_1,
        },
      ]}
      accessibilityRole="alert"
    >
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: colours.isDark ? "#2F261A" : "#FFF3DE" },
        ]}
      >
        <MapPinOff
          color={colours.isDark ? "#F5B85D" : "#A66300"}
          size={24}
          strokeWidth={2.2}
        />
      </View>

      <Text style={[styles.title, { color: colours.text_primary }]}>
        {title}
      </Text>
      <Text style={[styles.subtitle, { color: colours.text_secondary }]}>
        {subtitle}
      </Text>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose location manually"
          onPress={onChooseLocation}
          style={({ pressed }) => [
            styles.primaryButton,
            { backgroundColor: colours.accent_1 },
            pressed && styles.buttonPressed,
          ]}
        >
          <Search color="#121216" size={16} strokeWidth={2.4} />
          <Text style={styles.primaryButtonText}>Choose location</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry detecting location"
          onPress={onRetry}
          style={({ pressed }) => [
            styles.secondaryButton,
            {
              borderColor: colours.border_1,
              backgroundColor: colours.primary_bg,
            },
            pressed && styles.buttonPressed,
          ]}
        >
          <RefreshCw color={colours.text_primary} size={15} strokeWidth={2.2} />
          <Text
            style={[
              styles.secondaryButtonText,
              { color: colours.text_primary },
            ]}
          >
            Try again
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 28,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 6,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  primaryButton: {
    flex: 1.3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  primaryButtonText: {
    color: "#121216",
    fontSize: 13,
    fontWeight: "700",
  },
  secondaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 12,
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: "700",
  },
  buttonPressed: {
    opacity: 0.8,
  },
});
