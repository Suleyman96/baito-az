import type { Config } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { Linking, StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { FormField } from "@/components/form-field";
import { Text } from "@/components/text";
import { fill, useLanguage, useStrings } from "@/i18n";

type WhatsApp = NonNullable<Config["whatsapp"]>;

/**
 * The first step: the user writes to us from their own WhatsApp, and the answer has a code. So nobody can make us
 * send codes to a number that is not theirs
 */
export function OpenWhatsApp({ whatsapp: { number, messages } }: { whatsapp: WhatsApp }) {
  const { phoneCode: texts } = useStrings();
  const message = messages[useLanguage()];
  const url = `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
  return (
    <View style={styles.step}>
      <Text>{texts.step1}</Text>
      <Button variant="strong" label={texts.open} onPress={() => void Linking.openURL(url).catch(() => undefined)} />
      <Text variant="small" color="textSecondary" selectable>
        {fill(texts.openHint, { number, message })}
      </Text>
    </View>
  );
}

type CodeFieldProps = { codeMinutes: number; value: string; onChangeText: (code: string) => void; error?: string };

/** The second step */
export function CodeField({ codeMinutes, ...field }: CodeFieldProps) {
  const { phoneCode: texts } = useStrings();
  return (
    <FormField
      label={texts.code}
      hint={fill(texts.step2, { minutes: codeMinutes })}
      {...field}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={12}
    />
  );
}

const styles = StyleSheet.create({ step: { gap: spacing.sm, marginTop: spacing.md } });
