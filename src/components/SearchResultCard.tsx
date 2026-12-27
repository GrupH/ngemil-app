import ImagePlaceholder from "@/components/ImagePlaceholder";
import LocationPin from "@/components/LocationPin";
import Tag from "@/components/Tag";
import TransitBadge from "@/components/TransitBadge";
import { useTheme } from "@/context/ThemeContext";
import { PlaceData } from "@/types/types";
import { Star } from "lucide-react-native";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

type SearchResultCardProps = {
  place: PlaceData;
  onPress: () => void;
};

export default function SearchResultCard({ place, onPress }: SearchResultCardProps) {
  const { colours } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open details for ${place.title}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colours.secondary_bg,
          borderColor: colours.border_1,
        },
        pressed && styles.cardPressed,
      ]}
    >
      {/* Image Thumbnail */}
      <View
        style={[
          styles.imageWrapper,
          { backgroundColor: colours.primary_bg },
        ]}
      >
        {place.imageUrl ? (
          <Image source={{ uri: place.imageUrl }} style={styles.image} />
        ) : (
          <ImagePlaceholder style={styles.image} />
        )}
      </View>

      {/* Content Details */}
      <View style={styles.content}>
        <Text
          style={[styles.title, { color: colours.text_primary }]}
          numberOfLines={1}
        >
          {place.title}
        </Text>

        {/* Rating & Distance */}
        <View style={styles.statsRow}>
          {place.rating > -1 && (
            <View style={styles.statItem}>
              <Star color={colours.accent_1} fill={colours.accent_1} size={13} />
              <Text
                style={[styles.statTextBold, { color: colours.text_primary }]}
              >
                {place.rating.toFixed(1)}
              </Text>
            </View>
          )}

          {place.rating > -1 && place.distance && place.distance !== "N/A" && (
            <Text style={[styles.bullet, { color: colours.heading }]}>•</Text>
          )}

          {place.distance && place.distance !== "N/A" && (
            <View style={styles.statItem}>
              <LocationPin
                size={12}
                color={colours.accent_1}
                holeColor={colours.secondary_bg}
              />
              <Text
                style={[styles.statTextMuted, { color: colours.text_secondary }]}
              >
                {place.distance}
              </Text>
            </View>
          )}
        </View>

        {/* Nearest Transit Station */}
        {place.nearestTransit && (
          <TransitBadge station={place.nearestTransit} compact />
        )}

        {/* Tags */}
        {place.tags && place.tags.length > 0 && (
          <View style={styles.tagsRow}>
            {place.tags.slice(0, 3).map((tag, idx) => (
              <Tag key={idx} text={tag.name} small />
            ))}
          </View>
        )}

        {/* Address or Description */}
        <Text
          style={[styles.snippet, { color: colours.text_secondary }]}
          numberOfLines={1}
        >
          {place.address || place.description || "Snacks & hangout spot"}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    shadowColor: "#0A0B1A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.85,
  },
  imageWrapper: {
    width: 84,
    height: 84,
    borderRadius: 10,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  statTextBold: {
    fontSize: 12,
    fontWeight: "700",
  },
  statTextMuted: {
    fontSize: 12,
    fontWeight: "500",
  },
  bullet: {
    fontSize: 12,
    marginHorizontal: 2,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  snippet: {
    fontSize: 11,
    lineHeight: 15,
  },
});

