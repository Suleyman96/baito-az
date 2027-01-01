import { spawnSync } from "node:child_process";
import { KEEP_DAYS } from "./backup-files";

/** Time Machine would keep copies for longer than we promise */
export function keepOutOfTimeMachine(folder: string) {
  if (process.platform !== "darwin") return;
  spawnSync("tmutil", ["addexclusion", folder], { stdio: "ignore" });
  const answer = spawnSync("tmutil", ["isexcluded", folder], { encoding: "utf8" }).stdout ?? "";
  if (!answer.includes("[Excluded]")) {
    console.warn(`Warning: exclude ${folder} from Time Machine yourself, or it keeps copies for longer than ${KEEP_DAYS} days.`);
  }
}
