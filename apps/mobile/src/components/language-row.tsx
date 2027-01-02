import { useState } from "react";

import { chosenLanguage, dictionaries, fill, languageNames, useLanguage, usePhoneLanguage, useStrings, type Language } from "@/i18n";
import { useStore } from "@/storage/store";

import { BottomSheet } from "./bottom-sheet";
import { MenuRow } from "./menu-row";
import { OptionList, type Option } from "./option-list";

/** The app's language: the phone's, until the user picks another one */
export function LanguageRow() {
  const { language: texts, filters } = useStrings();
  const language = useLanguage();
  const ofPhone = usePhoneLanguage();
  const chosen = useStore(chosenLanguage);
  const [open, setOpen] = useState(false);
  const options: Option<Language | null>[] = [
    { value: null, label: fill(texts.ofPhone, { name: languageNames[ofPhone] }) },
    ...(Object.keys(dictionaries) as Language[]).map((value) => ({ value, label: languageNames[value] })),
  ];

  return (
    <>
      <MenuRow icon="globe" label={texts.title} value={languageNames[language]} onPress={() => setOpen(true)} />
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={texts.title} closeLabel={filters.close}>
        <OptionList
          options={options}
          isSelected={(value) => value === chosen}
          onPress={({ value }) => {
            chosenLanguage.set(value);
            setOpen(false);
          }}
        />
      </BottomSheet>
    </>
  );
}
