import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** Who applied and who was hired */
export default function HiringScreen() {
  return <Screen title={useStrings().hiring.title}>{null}</Screen>;
}
