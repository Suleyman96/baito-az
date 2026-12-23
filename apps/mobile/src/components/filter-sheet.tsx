import { EMPLOYMENT_TYPES, PAY_PERIODS } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { categoryLook, categorySlugs } from "@/jobs/categories";
import { formatMoney } from "@/jobs/format-job";
import { changeFilters, countFilters, noFilters, payMinimums, toggle, type JobFilters } from "@/jobs/job-filters";
import { useConfig, useDistrictName, useLocations } from "@/jobs/queries";

import { BottomSheet } from "./bottom-sheet";
import { Button } from "./button";
import { Chip } from "./chip";
import { OptionList } from "./option-list";
import { LoadProblem } from "./problem";
import { Text } from "./text";

/** Shown before the full list of districts; the others are one tap further */
const mainDistricts = ["baki", "sumqayit", "gence", "sheki", "zaqatala", "qax"];

type FilterSheetProps = {
  visible: boolean;
  onClose: () => void;
  filters: JobFilters;
  onChange: (filters: JobFilters) => void;
  /** On the button that closes the sheet; the results behind it already follow the filters */
  resultLabel: string;
};

export function FilterSheet({ visible, onClose, filters, onChange, resultLabel }: FilterSheetProps) {
  const { filters: texts } = useStrings();
  const [list, setList] = useState<"districts" | "places" | null>(null);

  function close() {
    setList(null);
    onClose();
  }

  if (list) {
    return (
      <BottomSheet
        visible={visible}
        onClose={() => setList(null)}
        title={list === "districts" ? texts.district : texts.place}
        closeLabel={texts.close}
        footer={<Button label={texts.done} onPress={() => setList(null)} />}
      >
        {list === "districts" ? (
          <DistrictOptions filters={filters} onChange={onChange} />
        ) : (
          <PlaceOptions filters={filters} onChange={onChange} onDone={() => setList(null)} />
        )}
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={texts.title}
      closeLabel={texts.close}
      headerAction={
        countFilters(filters) > 0 && (
          <Button variant="link" label={texts.clear} onPress={() => onChange({ ...noFilters, text: filters.text })} />
        )
      }
      footer={<Button label={resultLabel} onPress={close} />}
    >
      <FilterGroups filters={filters} onChange={onChange} onOpenList={setList} />
    </BottomSheet>
  );
}

type FilterGroupsProps = Pick<FilterSheetProps, "filters" | "onChange"> & {
  onOpenList: (list: "districts" | "places") => void;
};

function FilterGroups({ filters, onChange, onOpenList }: FilterGroupsProps) {
  const strings = useStrings();
  const texts = strings.filters;
  const districtName = useDistrictName();
  const change = (changed: Partial<JobFilters>) => onChange(changeFilters(filters, changed));
  const shownDistricts = [...new Set([...mainDistricts, ...filters.districts])];

  return (
    <ScrollView contentContainerStyle={styles.groups} keyboardShouldPersistTaps="handled">
      <Group title={texts.type}>
        {[...EMPLOYMENT_TYPES].reverse().map((type) => (
          <Chip
            key={type}
            label={strings.employmentType[type]}
            selected={filters.types.includes(type)}
            onPress={() => change({ types: toggle(filters.types, type) })}
          />
        ))}
      </Group>
      <Group title={texts.district}>
        {shownDistricts.map((slug) => (
          <Chip
            key={slug}
            label={districtName(slug)}
            selected={filters.districts.includes(slug)}
            onPress={() => change({ districts: toggle(filters.districts, slug) })}
          />
        ))}
        <Button variant="link" label={texts.allDistricts} onPress={() => onOpenList("districts")} />
      </Group>
      {filters.districts.length === 1 && (
        <Group title={texts.place}>
          <Chip
            label={filters.place?.name ?? texts.anyPlace}
            selected={filters.place !== null}
            onPress={() => onOpenList("places")}
          />
        </Group>
      )}
      <Group title={texts.category}>
        {categorySlugs.map((slug) => (
          <Chip
            key={slug}
            label={strings.category[categoryLook(slug)]}
            selected={filters.categories.includes(slug)}
            onPress={() => change({ categories: toggle(filters.categories, slug) })}
          />
        ))}
      </Group>
      <Group title={texts.pay}>
        {PAY_PERIODS.map((period) => (
          <Chip
            key={period}
            label={strings.payFilter[period]}
            selected={filters.pay === period}
            onPress={() => change({ pay: filters.pay === period ? null : period })}
          />
        ))}
      </Group>
      {filters.pay && (
        <Group title={texts.payMin}>
          {payMinimums[filters.pay].map((amount) => (
            <Chip
              key={amount}
              label={formatMoney(amount, strings)}
              selected={filters.payMin === amount}
              onPress={() => change({ payMin: filters.payMin === amount ? null : amount })}
            />
          ))}
        </Group>
      )}
    </ScrollView>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text variant="bodyStrong" accessibilityRole="header" style={styles.groupTitle}>
        {title}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

type OptionsProps = Pick<FilterSheetProps, "filters" | "onChange">;

function DistrictOptions({ filters, onChange }: OptionsProps) {
  const { filters: texts } = useStrings();
  const config = useConfig();
  const districtName = useDistrictName();
  if (!config.data) return <LoadProblem error={config.error} loading={config.isLoading} onRetry={config.refetch} />;
  return (
    <OptionList
      multiple
      options={config.data.districts.map(({ slug }) => ({ value: slug, label: districtName(slug) }))}
      isSelected={(slug) => filters.districts.includes(slug)}
      onPress={({ value }) => onChange(changeFilters(filters, { districts: toggle(filters.districts, value) }))}
      searchLabel={texts.districtSearch}
    />
  );
}

function PlaceOptions({ filters, onChange, onDone }: OptionsProps & { onDone: () => void }) {
  const { filters: texts } = useStrings();
  const locations = useLocations(filters.districts[0] ?? null);
  if (!locations.data) {
    return <LoadProblem error={locations.error} loading={locations.isLoading} onRetry={locations.refetch} />;
  }
  return (
    <OptionList
      options={[
        { value: null, label: texts.anyPlace },
        ...locations.data.items.map(({ id, name }) => ({ value: id, label: name })),
      ]}
      isSelected={(id) => (filters.place?.id ?? null) === id}
      onPress={({ value, label }) => {
        onChange(changeFilters(filters, { place: value === null ? null : { id: value, name: label } }));
        onDone();
      }}
      searchLabel={texts.placeSearch}
    />
  );
}

const styles = StyleSheet.create({
  groups: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
  groupTitle: { marginBottom: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.xs, rowGap: spacing.xs },
});
