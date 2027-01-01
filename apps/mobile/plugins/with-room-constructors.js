const { withDangerousMod } = require("expo/config-plugins");
const { appendFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const rule = "-keep class * extends androidx.room.RoomDatabase { <init>(); }";

/**
 * Android's WorkManager, which comes with the notifications, opens its database when the app starts and creates it by
 * name. The rules of its Room version keep that class but not its constructor, so the code shrinker removes it and the
 * release app closes before its first screen. The development app is not shrunk and does not show this.
 */
module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    (modConfig) => {
      const file = join(modConfig.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      if (!readFileSync(file, "utf8").includes(rule)) appendFileSync(file, `\n${rule}\n`);
      return modConfig;
    },
  ]);
