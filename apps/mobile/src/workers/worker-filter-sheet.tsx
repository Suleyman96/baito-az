import { AVAILABILITY_FILTERS, EMPLOYMENT_TYPES, EXPECTED_PAY_PERIODS, parseAmount } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";

import { BottomSheet } from "@/components/bottom-sheet";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { DistrictOptions, FilterGroup, mainDistricts } from "@/components/filter-sheet";
import { FormField } from "@/components/form-field";
import { OptionList } from "@/components/option-list";
import { LoadProblem } from "@/components/problem";
import { fill, useStrings } from "@/i18n";
import { toggle } from "@/jobs/job-filters";
import { useConfig, useDistrictName } from "@/jobs/queries";

import { useProfessionGroups, useProfessionName } from "./professions";
import { changeWorkerFilters, countWorkerFilters, experienceSteps, noWorkerFilters, type WorkerFilters } from "./worker-filters";

type FilterProps = { filters: WorkerFilters; onChange: (filters: WorkerFilters) => void };
type List = "group" | "profession" | "districts";

type WorkerFilterSheetProps = FilterProps & {
  visible: boolean;
  onClose: () => void;
  /** On the button that closes the sheet; the results behind it already follow the filters */
  resultLabel: string;
};

/** The filters of the list of workers and of their map */
export function WorkerFilterSheet({ visible, onClose, filters, onChange, resultLabel }: WorkerFilterSheetProps) {
  const { filters: common, workers } = useStrings();
  const [list, setList] = useState<List | null>(null);
  const titles: Record<List, string> = {
    group: workers.filters.group,
    profession: workers.filters.profession,
    districts: common.district,
  };

  function close() {
    setList(null);
    onClose();
  }

  if (list) {
    return (
      <BottomSheet
        visible={visible}
        onClose={() => setList(null)}
        title={titles[list]}
        closeLabel={common.close}
        footer={<Button label={common.done} onPress={() => setList(null)} />}
      >
        {list === "districts" ? (
          <DistrictOptions
            chosen={filters.districts}
            onToggle={(slug) => onChange(changeWorkerFilters(filters, { districts: toggle(filters.districts, slug) }))}
          />
        ) : (
          <ProfessionOptions list={list} filters={filters} onChange={onChange} onDone={() => setList(null)} />
        )}
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={common.title}
      closeLabel={common.close}
      headerAction={
        countWorkerFilters(filters) > 0 && (
          <Button
            variant="link"
            label={common.clear}
            onPress={() => onChange({ ...noWorkerFilters, text: filters.text, sort: filters.sort })}
          />
        )
      }
      footer={<Button label={resultLabel} onPress={close} />}
    >
      <FilterGroups filters={filters} onChange={onChange} onOpenList={setList} />
    </BottomSheet>
  );
}

function FilterGroups({ filters, onChange, onOpenList }: FilterProps & { onOpenList: (list: List) => void }) {
  const strings = useStrings();
  const { filters: common, workers } = strings;
  const texts = workers.filters;
  const districtName = useDistrictName();
  const professionName = useProfessionName();
  const group = useProfessionGroups().find(({ slug }) => slug === filters.group);
  const change = (changed: Partial<WorkerFilters>) => onChange(changeWorkerFilters(filters, changed));

  return (
    <ScrollView contentContainerStyle={styles.groups} keyboardShouldPersistTaps="handled">
      <FilterGroup title={texts.group}>
        <Chip label={group?.name ?? filters.group ?? texts.anyGroup} selected={filters.group !== null} onPress={() => onOpenList("group")} />
      </FilterGroup>
      <FilterGroup title={texts.profession}>
        <Chip
          label={filters.profession ? professionName(filters.profession) : texts.anyProfession}
          selected={filters.profession !== null}
          onPress={() => onOpenList("profession")}
        />
      </FilterGroup>
      <FilterGroup title={common.district}>
        {[...new Set([...mainDistricts, ...filters.districts])].map((slug) => (
          <Chip
            key={slug}
            label={districtName(slug)}
            selected={filters.districts.includes(slug)}
            onPress={() => change({ districts: toggle(filters.districts, slug) })}
          />
        ))}
        <Button variant="link" label={common.allDistricts} onPress={() => onOpenList("districts")} />
      </FilterGroup>
      <FilterGroup title={common.type}>
        {[...EMPLOYMENT_TYPES].reverse().map((type) => (
          <Chip
            key={type}
            label={strings.employmentType[type]}
            selected={filters.types.includes(type)}
            onPress={() => change({ types: toggle(filters.types, type) })}
          />
        ))}
      </FilterGroup>
      <FilterGroup title={texts.availability}>
        {AVAILABILITY_FILTERS.map((value) => (
          <Chip
            key={value}
            label={texts.availabilities[value]}
            selected={filters.availability === value}
            onPress={() => change({ availability: filters.availability === value ? null : value })}
          />
        ))}
      </FilterGroup>
      <FilterGroup title={texts.experience}>
        {experienceSteps.map((years) => (
          <Chip
            key={years}
            label={fill(texts.experienceAtLeast, { years })}
            selected={filters.minExperience === years}
            onPress={() => change({ minExperience: filters.minExperience === years ? null : years })}
          />
        ))}
      </FilterGroup>
      <FilterGroup title={common.pay}>
        {EXPECTED_PAY_PERIODS.map((period) => (
          <Chip
            key={period}
            label={strings.payFilter[period]}
            selected={filters.pay === period}
            onPress={() => change({ pay: filters.pay === period ? null : period })}
          />
        ))}
      </FilterGroup>
      {filters.pay && (
        <FormField
          label={texts.payMax}
          hint={texts.payMaxHint}
          error={parseAmount(filters.payMax) === undefined ? strings.fieldErrors.payInvalid : undefined}
          value={filters.payMax}
          onChangeText={(payMax) => change({ payMax })}
          inputMode="decimal"
          maxLength={10}
        />
      )}
    </ScrollView>
  );
}

function ProfessionOptions({ list, filters, onChange, onDone }: FilterProps & { list: "group" | "profession"; onDone: () => void }) {
  const { workers, workProfile } = useStrings();
  const texts = workers.filters;
  const config = useConfig();
  const groups = useProfessionGroups();
  if (!config.data) return <LoadProblem error={config.error} loading={config.isLoading} onRetry={config.refetch} />;

  const shown = groups.filter(({ slug }) => !filters.group || slug === filters.group);
  const options =
    list === "group"
      ? [{ value: null, label: texts.anyGroup }, ...groups.map(({ slug, name }) => ({ value: slug, label: name }))]
      : [
          { value: null, label: texts.anyProfession },
          ...shown.flatMap(({ name: group, professions }) => professions.map(({ slug, name }) => ({ value: slug, label: name, group }))),
        ];
  return (
    <OptionList<string | null>
      options={options}
      isSelected={(slug) => filters[list] === slug}
      onPress={({ value }) => {
        onChange(changeWorkerFilters(filters, { [list]: value }));
        onDone();
      }}
      searchLabel={list === "group" ? texts.groupSearch : workProfile.professionSearch}
    />
  );
}

const styles = StyleSheet.create({
  groups: { gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
});
