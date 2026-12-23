import { useStrings } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { useConfig, useDistrictName } from "@/jobs/queries";
import { useStore } from "@/storage/store";

import { BottomSheet } from "./bottom-sheet";
import { OptionList } from "./option-list";
import { LoadProblem } from "./problem";

/** Chooses the district whose jobs the home screen shows */
export function AreaSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { discover, filters } = useStrings();
  const config = useConfig();
  const districtName = useDistrictName();
  const area = useStore(savedArea);

  return (
    <BottomSheet visible={visible} onClose={onClose} title={discover.chooseArea} closeLabel={filters.close}>
      {config.data ? (
        <OptionList
          options={[
            { value: null, label: discover.wholeCountry },
            ...config.data.districts.map(({ slug }) => ({ value: slug, label: districtName(slug) })),
          ]}
          isSelected={(slug) => area === slug}
          onPress={({ value }) => {
            savedArea.set(value);
            onClose();
          }}
          searchLabel={filters.districtSearch}
        />
      ) : (
        <LoadProblem error={config.error} loading={config.isLoading} onRetry={config.refetch} />
      )}
    </BottomSheet>
  );
}
