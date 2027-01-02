import type { UserPosition } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState, type ReactElement } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";

import { BottomSheet } from "@/components/bottom-sheet";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { useStrings, type Strings } from "@/i18n";

import { findPosition, readPermission, requestPermission } from "./position";

type OnFound = (position: UserPosition) => void;
/** explain: before the system's question. refused, notFound: why there is no position, and what still works */
type Notice = "explain" | "refused" | "notFound";

type FindMe = {
  /** Finds the user, asking for permission first if needed. Nothing happens to the screen when they refuse */
  findMe: (onFound?: OnFound) => Promise<void>;
  finding: boolean;
  /** To be put anywhere on the screen */
  locationSheet: ReactElement;
};

/** What the sheet says, where the position is not for finding jobs */
type LocationTexts = Pick<Strings["location"], Notice> & Partial<Pick<Strings["location"], "privacy">>;

/** For buttons that need the user's position */
export function useFindMe(texts?: LocationTexts): FindMe {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [finding, setFinding] = useState(false);
  const [afterFound, setAfterFound] = useState<{ run?: OnFound }>({});

  async function find(onFound?: OnFound) {
    setFinding(true);
    const position = await findPosition();
    setFinding(false);
    if (position) onFound?.(position);
    else setNotice("notFound");
  }

  async function findMe(onFound?: OnFound) {
    const permission = await readPermission();
    if (permission === "granted") return find(onFound);
    setAfterFound({ run: onFound });
    setNotice(permission === "ask" ? "explain" : "refused");
  }

  async function ask() {
    const permission = await requestPermission();
    if (permission !== "granted") return setNotice("refused");
    setNotice(null);
    await find(afterFound.run);
  }

  return {
    findMe,
    finding,
    locationSheet: <LocationSheet texts={texts} notice={notice} onContinue={ask} onClose={() => setNotice(null)} />,
  };
}

type LocationSheetProps = { texts?: LocationTexts; notice: Notice | null; onContinue: () => void; onClose: () => void };

function LocationSheet({ texts, notice, onContinue, onClose }: LocationSheetProps) {
  const strings = useStrings();
  const location = { ...strings.location, ...texts };
  // Keeps its content while the sheet fades out
  const [shown, setShown] = useState<Notice>("explain");
  if (notice && notice !== shown) setShown(notice);
  const { title, text } = (texts ?? location)[shown];

  return (
    <BottomSheet visible={notice !== null} onClose={onClose} title={title} closeLabel={strings.filters.close}>
      <View style={styles.content}>
        <Text color="textSecondary">{text}</Text>
        {shown === "explain" ? (
          <>
            <View style={styles.privacy}>
              <Icon name="check" size={20} strokeWidth={2.25} />
              <Text variant="small" style={styles.privacyText}>
                {location.privacy}
              </Text>
            </View>
            <Button label={location.continue} onPress={onContinue} />
          </>
        ) : (
          <>
            {shown === "refused" && Platform.OS !== "web" && (
              <Button
                label={location.openSettings}
                onPress={() => {
                  onClose();
                  Linking.openSettings();
                }}
              />
            )}
            <Button variant="quiet" label={location.withoutIt} onPress={onClose} />
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm, paddingTop: spacing.xs, paddingHorizontal: spacing.lg },
  privacy: { flexDirection: "row", gap: spacing.xs, marginBottom: spacing.xs },
  privacyText: { flex: 1 },
});
