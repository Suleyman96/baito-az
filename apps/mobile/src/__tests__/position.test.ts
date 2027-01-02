import * as Location from "expo-location";

import { findPosition } from "@/location/position";

it("never opens Android's own window about the location settings, which would come back after every no", async () => {
  await findPosition();
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith(
    expect.objectContaining({ mayShowUserSettingsDialog: false }),
  );
});
