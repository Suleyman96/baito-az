import { SOCIAL_KINDS } from "@baito/contracts";

import { FormField } from "@/components/form-field";
import { useStrings } from "@/i18n";

import { socialNames } from "./social-links";

/** The WhatsApp number has its own screen (app/whatsapp.tsx) */
export const socialKinds = SOCIAL_KINDS.filter((kind) => kind !== "whatsapp");
type Kind = (typeof socialKinds)[number];
export type TypedLinks = Record<Kind, string>;

type SocialFieldsProps = {
  /** What the form around them knows of a field */
  field: (kind: Kind) => { value: string; onChangeText: (value: string) => void; error?: string };
};

/** One field for the link to each network */
export function SocialFields({ field }: SocialFieldsProps) {
  const { account: texts } = useStrings();
  return socialKinds.map((kind) => {
    const { error, ...typed } = field(kind);
    return (
      <FormField
        key={kind}
        label={socialNames[kind]}
        {...typed}
        error={error && texts.socialErrors[kind]}
        maxLength={200}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
      />
    );
  });
}
