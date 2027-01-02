import type { JobWorkplace, MyCompany } from "@baito/contracts";
import { useState } from "react";

import { ChoiceField } from "@/components/choice-field";
import { FormNote } from "@/components/form-note";
import { FormSection } from "@/components/form-section";
import { OptionList } from "@/components/option-list";
import { PinMap } from "@/components/pin-map";
import { LoadProblem } from "@/components/problem";
import { SelectField } from "@/components/select-field";
import { useStrings } from "@/i18n";
import { useConfig, useDistrictName, useLocations } from "@/jobs/queries";

import type { JobFormValues } from "./form-values";
import type { JobFieldsProps } from "./job-form";

type Workplace = JobWorkplace["kind"];

/** The district, the town or village in it, and where exactly on the map */
export function PlaceFields({ values, change, errorOf, company }: JobFieldsProps & { company: MyCompany }) {
  const { ownJobs, filters } = useStrings();
  const { form: texts } = ownJobs;
  const districtName = useDistrictName();
  const config = useConfig();
  const locations = useLocations(values.district);
  const [moved, setMoved] = useState(false);
  const centre = locations.data?.items.find(({ id }) => id === values.place?.id)?.center ?? null;
  const workplaces: Workplace[] = company.position ? ["PLACE", "COMPANY", "PIN"] : ["PLACE", "PIN"];

  /** A point that was chosen for another town would be wrong now */
  function move(place: Pick<JobFormValues, "place"> & Partial<JobFormValues>) {
    if (values.workplace !== "PLACE") setMoved(true);
    change("locationId", { ...place, workplace: "PLACE", pin: null });
    change("workplace", {});
  }

  const labelOf = (kind: Workplace) => texts.workplaces[kind === "COMPANY" && company.isPrivatePerson ? "PRIVATE_COMPANY" : kind];

  return (
    <FormSection title={texts.place}>
      <SelectField label={texts.district} value={values.district ? districtName(values.district) : ""} error={values.district ? undefined : errorOf("locationId")}>
        {(close) =>
          config.data ? (
            <OptionList
              options={config.data.districts.map(({ slug }) => ({ value: slug, label: districtName(slug) }))}
              isSelected={(slug) => values.district === slug}
              onPress={({ value }) => {
                if (value !== values.district) move({ district: value, place: null });
                close();
              }}
              searchLabel={filters.districtSearch}
            />
          ) : (
            <LoadProblem error={config.error} loading={config.isLoading} onRetry={config.refetch} />
          )
        }
      </SelectField>
      {values.district && (
        <SelectField label={texts.village} value={values.place?.name ?? ""} error={errorOf("locationId")}>
          {(close) =>
            locations.data ? (
              <OptionList
                options={locations.data.items.map(({ id, name }) => ({ value: id, label: name }))}
                isSelected={(id) => values.place?.id === id}
                onPress={({ value, label }) => {
                  if (value !== values.place?.id) move({ place: { id: value, name: label } });
                  close();
                }}
                searchLabel={filters.placeSearch}
              />
            ) : (
              <LoadProblem error={locations.error} loading={locations.isLoading} onRetry={locations.refetch} />
            )
          }
        </SelectField>
      )}
      {moved && <FormNote hint={texts.placeChanged} />}
      {values.place && (
        <>
          <ChoiceField
            label={texts.workplace}
            options={workplaces.map((kind) => ({ value: kind, label: labelOf(kind) }))}
            value={values.workplace}
            onChange={(workplace) => {
              setMoved(false);
              change("workplace", { workplace });
            }}
            hint={texts.workplaceHints[values.workplace]}
            error={values.workplace === "PIN" ? undefined : errorOf("workplace")}
          />
          {values.workplace === "PIN" && (
            <PinMap value={values.pin} onChange={(pin) => change("workplace", { pin })} start={centre} error={errorOf("workplace")} />
          )}
          {values.workplace !== "PLACE" && company.isPrivatePerson && <FormNote hint={texts.privateNote} />}
        </>
      )}
    </FormSection>
  );
}
