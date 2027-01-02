import type { ApiImage } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRef, useState } from "react";
import { FlatList, Image, Modal, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fill, useStrings } from "@/i18n";

import { IconButton } from "./icon-button";
import { Text } from "./text";

/** Photos are looked at on black, in the light and the dark theme */
const ground = "#000000";
const onGround = "#FFFFFF";

type PhotoViewerProps = {
  photos: ApiImage[];
  /** The photo it opens with */
  start: number;
  /** What a photo is, for screen readers */
  labelOf: (number: number) => string;
  onClose: () => void;
};

/** Photos in full size, one per page. On iPhone they can be enlarged with two fingers */
export function PhotoViewer({ photos, start, labelOf, onClose }: PhotoViewerProps) {
  const { filters, workers } = useStrings();
  const { profile: texts } = workers;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList<ApiImage>>(null);
  const [index, setIndex] = useState(start);

  function show(next: number) {
    setIndex(next);
    list.current?.scrollToOffset({ offset: next * width });
  }

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={["portrait", "landscape"]}>
      <View style={styles.page} accessibilityViewIsModal>
        <FlatList
          // A turned phone has pages of another width
          key={width}
          ref={list}
          data={photos}
          keyExtractor={({ id }) => id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          getItemLayout={(_, item) => ({ length: width, offset: width * item, index: item })}
          onMomentumScrollEnd={({ nativeEvent }) => setIndex(Math.round(nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: position }) => (
            <ScrollView
              maximumZoomScale={4}
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              style={{ width, height }}
            >
              <Image
                accessible
                accessibilityRole="image"
                accessibilityLabel={labelOf(position + 1)}
                source={{ uri: item.url }}
                resizeMode="contain"
                style={{ width, height }}
              />
            </ScrollView>
          )}
        />
        <View style={[styles.close, { top: insets.top + spacing.xs }]}>
          <IconButton icon="close" label={filters.close} color={onGround} onPress={onClose} />
        </View>
        {photos.length > 1 && (
          <View style={[styles.steps, { bottom: insets.bottom + spacing.md }]}>
            <View style={styles.step}>
              {index > 0 && <IconButton icon="back" label={texts.previousPhoto} color={onGround} onPress={() => show(index - 1)} />}
            </View>
            <Text style={styles.count} accessibilityLiveRegion="polite">
              {fill(texts.photoOf, { number: index + 1, count: photos.length })}
            </Text>
            <View style={styles.step}>
              {index < photos.length - 1 && (
                <IconButton icon="chevron" label={texts.nextPhoto} color={onGround} onPress={() => show(index + 1)} />
              )}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

// Over a bright photo the controls need a ground of their own
const shade = "rgba(0, 0, 0, 0.6)";

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: ground },
  close: { position: "absolute", right: spacing.sm, borderRadius: 24, backgroundColor: shade },
  steps: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
    backgroundColor: shade,
  },
  step: { minWidth: 44, minHeight: 44 },
  count: { color: onGround },
});
