import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** For someone who looks for workers */
export function EmployerHome() {
  return <Screen title={useStrings().workers.title}>{null}</Screen>;
}
