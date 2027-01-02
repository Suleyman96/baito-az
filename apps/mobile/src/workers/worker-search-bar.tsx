import { spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { FiltersButton } from "@/components/filters-button";
import { Input } from "@/components/input";
import { useStrings } from "@/i18n";

import { WorkerFilterSheet } from "./worker-filter-sheet";
import { countWorkerFilters, type WorkerFilters } from "./worker-filters";

type WorkerSearchBarProps = {
  filters: WorkerFilters;
  onChange: (filters: WorkerFilters) => void;
  resultLabel: string;
  autoFocus?: boolean;
  /** Of the field, for one that lies over the map */
  fieldStyle?: StyleProp<ViewStyle>;
};

/** The text and the other filters, for the list of workers and for their map */
export function WorkerSearchBar({ filters, onChange, resultLabel, autoFocus = false, fieldStyle }: WorkerSearchBarProps) {
  const { discover, workers: texts } = useStrings();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.bar}>
      <View style={[styles.field, fieldStyle]}>
        <Input
          icon="search"
          label={texts.searchLabel}
          placeholder={texts.searchPlaceholder}
          clearLabel={discover.clearSearch}
          value={filters.text}
          onChangeText={(text) => onChange({ ...filters, text })}
          autoFocus={autoFocus}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={100}
        />
      </View>
      <FiltersButton count={countWorkerFilters(filters)} onPress={() => setOpen(true)} />
      <WorkerFilterSheet visible={open} onClose={() => setOpen(false)} filters={filters} onChange={onChange} resultLabel={resultLabel} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  field: { flex: 1, minWidth: 0 },
});
