import { useLanguage } from "@/i18n";
import { useConfig } from "@/jobs/queries";

/** The names of professions, their fields and skills in the app's language. A code newer than the saved list stays as it is */
function useNames(list: "professionGroups" | "skillGroups") {
  const language = useLanguage();
  const groups = useConfig().data?.[list] ?? [];
  return (slug: string) => groups.flatMap(({ items }) => items).find((item) => item.slug === slug)?.name[language] ?? slug;
}

export const useProfessionName = () => useNames("professionGroups");
export const useSkillName = () => useNames("skillGroups");

/** The fields of work with their professions, named in the app's language */
export function useProfessionGroups() {
  const language = useLanguage();
  const groups = useConfig().data?.professionGroups ?? [];
  const named = <Item extends { slug: string; name: Partial<Record<string, string>> }>({ slug, name }: Item) => ({ slug, name: name[language] ?? slug });
  return groups.map((group) => ({ ...named(group), professions: group.items.map(named) }));
}
