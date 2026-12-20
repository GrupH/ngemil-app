import LocationPin from "@/components/LocationPin";
import Tag from "@/components/Tag";
import TransitBadge from "@/components/TransitBadge";
import { useTheme } from "@/context/ThemeContext";
import { SpotProps } from "@/types/types";
import { Star } from "lucide-react-native";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import ImagePlaceholder from "./ImagePlaceholder";

export default function SpotOfTheDayCard({
  imageUrl,
  title,
  rating,
  distance,
  tags,
  description,
  nearestTransit,
  onPress,
}: SpotProps) {
  const { colours } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colours.card_bg,
          borderColor: colours.border_1,
        },
        pressed && styles.pressedCard,
      ]}
    >
      {/* Top Image Section */}
      <View style={styles.imageContainer}>
        {imageUrl === "" ? (
          <ImagePlaceholder style={styles.image} />
        ) : (
          <Image source={{ uri: imageUrl }} style={styles.image} />
        )}

        {/* Floating Stats Pill */}
        <View style={[styles.statsPill, { backgroundColor: colours.card_bg }]}>
          {rating > -1 && (
            <>
              <Star
                color={colours.accent_1}
                fill={colours.accent_1}
                size={14}
              />
              <Text style={[styles.statsText, { color: colours.text_primary }]}>
                {rating.toFixed(1)}
              </Text>
              <Text style={[styles.bullet, { color: colours.text_secondary }]}>
                •
              </Text>
            </>
          )}

          <LocationPin size={14} color="#949FF1" holeColor="#FFFFFF" />
          <Text style={[styles.statsText, { color: colours.text_primary }]}>
            {distance}
          </Text>
        </View>
      </View>

      {/* Bottom Content Section */}
      <View style={styles.content}>
        <View style={styles.titleBlock}>
          <Text style={[styles.title, { color: colours.text_primary }]}>
            {title}
          </Text>
          {nearestTransit && <TransitBadge station={nearestTransit} />}
        </View>

        {/* Tags Row */}
        <View style={styles.tagRow}>
          {tags.map((tag, index) => (
            <Tag key={index} text={tag.name} />
          ))}
        </View>

        <Text style={[styles.description, { color: colours.text_secondary }]}>
          {description}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 2,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 3,
  },
  pressedCard: {
    opacity: 0.95,
  },
  imageContainer: {
    height: 180,
    width: "100%",
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  statsPill: {
    position: "absolute",
    top: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
    gap: 4,
  },
  statsText: {
    fontSize: 12,
    fontWeight: "700",
  },
  bullet: {
    fontSize: 12,
    marginHorizontal: 2,
  },
  iconContainer: {
    width: 14,
    height: 14,
    position: "relative",
  },
  iconHole: {
    position: "absolute",
    width: 3.5,
    height: 3.5,
    borderRadius: 1.75,
    top: 4.1,
    left: 5.25,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  titleBlock: {
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  tagRow: {
    flexDirection: "row",
    gap: 6,
    flexWrap: "wrap",
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
});
