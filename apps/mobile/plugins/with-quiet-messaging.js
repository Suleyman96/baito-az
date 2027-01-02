const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

/** Google's messaging asks its server for an address only once the user has allowed push messages, not at every start */
module.exports = (config) =>
  withAndroidManifest(config, (modConfig) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(application, "firebase_messaging_auto_init_enabled", "false");
    return modConfig;
  });
