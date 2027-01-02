const { existsSync } = require("node:fs");
const { join } = require("node:path");

const googleServices = "google-services.json";

/**
 * app.json, and Google's file for push messages on Android when this computer has it (README, "Push messages"). It is
 * not in the repository; without it the app still builds, and Android phones get no push messages.
 */
module.exports = ({ config, projectRoot }) =>
  existsSync(join(projectRoot, googleServices))
    ? { ...config, android: { ...config.android, googleServicesFile: `./${googleServices}` } }
    : config;
