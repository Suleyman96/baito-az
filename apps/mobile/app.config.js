/**
 * app.json with what depends on the build. The Google Maps key goes into the Android app itself, where Google reads
 * it; the app only gets to know whether there is one, and shows a list instead of the map without it.
 */
module.exports = ({ config }) => {
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_KEY?.trim();
  return {
    ...config,
    plugins: [
      ...config.plugins,
      ["react-native-maps", androidGoogleMapsApiKey ? { androidGoogleMapsApiKey } : {}],
      "./plugins/with-room-constructors",
    ],
    extra: { ...config.extra, hasGoogleMapsKey: Boolean(androidGoogleMapsApiKey) },
  };
};
