import { spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";

import { IconButton } from "./icon-button";
import { Input, type InputProps } from "./input";
import { Text } from "./text";

type FormFieldProps = Omit<InputProps, "icon" | "clearLabel" | "invalid" | "trailing"> & {
  hint?: string;
  error?: string;
};

/** A field with its name above it, and a hint or what is wrong below */
export function FormField({ label, hint, error, ...props }: FormFieldProps) {
  return <LabelledInput label={label} hint={hint} error={error} {...props} />;
}

/** The same for a password, which the user can look at to check it */
export function PasswordField(props: FormFieldProps) {
  const { auth } = useStrings();
  const [shown, setShown] = useState(false);
  return (
    <LabelledInput
      {...props}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      trailing={
        <IconButton
          icon={shown ? "eyeOff" : "eye"}
          label={shown ? auth.hidePassword : auth.showPassword}
          onPress={() => setShown(!shown)}
        />
      }
    />
  );
}

function LabelledInput({ label, hint, error, ...props }: InputProps & { hint?: string; error?: string }) {
  return (
    <View style={styles.field}>
      {/* The input has the same label for screen readers */}
      <Text variant="label" weight="600" accessible={false} aria-hidden>
        {label}
      </Text>
      <Input label={label} accessibilityHint={error ?? hint} invalid={error !== undefined} {...props} />
      {error ? (
        <Text variant="small" color="textError" accessibilityRole="alert">
          {error}
        </Text>
      ) : (
        hint && (
          <Text variant="small" color="textSecondary">
            {hint}
          </Text>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6, marginTop: spacing.md },
});
