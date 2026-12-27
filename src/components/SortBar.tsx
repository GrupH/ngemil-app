import { useTheme } from "@/context/ThemeContext";
import { LocationSortOption } from "@/lib/locations";
import { ArrowDownAZ, MapPin, Star, TrainFront } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

export type SortChipOption = {
  key: LocationSortOption;
  label: string;
};

type SortBarProps = {
  value: LocationSortOption;
  onChange: (value: LocationSortOption) => void;
  showTransitSort?: boolean;
  label?: string;
};

const ACTIVE_TEXT_COLOR = "#121216";

const BASE_OPTIONS: SortChipOption[] = [
  { key: "nearest", label: "Nearest" },
  { key: "highest_rated", label: "Top Rated" },
  { key: "name_asc", label: "A-Z" },
];

const TRANSIT_OPTION: SortChipOption = {
  key: "nearest_transit",
  label: "Transit",
};

function renderSortIcon(key: LocationSortOption, color: string) {
  switch (key) {
    case "nearest":
      return <MapPin color={color} size={13} strokeWidth={2.3} />;
    case "highest_rated":
      return <Star color={color} size={13} strokeWidth={2.3} />;
    case "name_asc":
      return <ArrowDownAZ color={color} size={14} strokeWidth={2.3} />;
    case "nearest_transit":
      return <TrainFront color={color} size={13} strokeWidth={2.3} />;
  }
}

export default function SortBar({
  value,
  onChange,
  showTransitSort = false,
  label = "Sort by",
}: SortBarProps) {
  const { colours } = useTheme();
  const options = showTransitSort
    ? [...BASE_OPTIONS, TRANSIT_OPTION]
    : BASE_OPTIONS;

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Text style={[styles.label, { color: colours.text_secondary }]}>
          {label}
        </Text>
        {options.map((option) => {
          const isActive = value === option.key;
          const iconColor = isActive ? ACTIVE_TEXT_COLOR : colours.text_primary;

          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${option.label}`}
              accessibilityState={{ selected: isActive }}
              hitSlop={4}
              onPress={() => onChange(option.key)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: isActive
                    ? colours.accent_1
                    : colours.secondary_bg,
                  borderColor: isActive ? colours.accent_1 : colours.border_1,
                },
                pressed && styles.chipPressed,
              ]}
            >
              {renderSortIcon(option.key, iconColor)}
              <Text
                style={[
                  styles.chipText,
                  {
                    color: isActive ? ACTIVE_TEXT_COLOR : colours.text_primary,
                  },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
  },
  scrollContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    marginRight: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  chipPressed: {
    opacity: 0.78,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
