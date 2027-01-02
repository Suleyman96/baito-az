import type { BodyOf, MyCompany } from "@baito/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { useIsEmployer } from "@/auth/seeker-only";
import { meKey } from "@/me/queries";

const companyKey = ["me", "company"];

/** The employer's own company. Always loaded anew: its form replaces everything, and the website may have changed it */
export function useMyCompany() {
  return useQuery({
    queryKey: companyKey,
    queryFn: ({ signal }) => api("getMyCompany", { signal }),
    enabled: useIsEmployer(),
    refetchOnMount: "always",
  });
}

export function useSaveCompany() {
  const queryClient = useQueryClient();
  return async (body: BodyOf<"updateMyCompany">) => {
    const company = await api("updateMyCompany", { body });
    queryClient.setQueryData<MyCompany>(companyKey, company);
    // Its name and links in the account, its public page, and the jobs, which show its name, address and place
    for (const queryKey of [meKey, ["companies"], ["jobs"]]) void queryClient.invalidateQueries({ queryKey });
    return company;
  };
}
