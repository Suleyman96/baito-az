import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** The employer's own company */
export default function CompanyDetailsScreen() {
  return <Screen back title={useStrings().company.title}>{null}</Screen>;
}
