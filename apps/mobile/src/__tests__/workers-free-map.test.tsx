import type { WorkerPin } from "@baito/contracts";
import { examples } from "@baito/contracts/examples";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";

import { createQueryClient } from "@/api/query-client";
import { FreeMap } from "@/components/free-map";

// The map of Android, as in free-map.test.tsx, here with people who look for work
jest.mock("@maplibre/maplibre-react-native", () => {
  const { createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  const part = (testID: string) => (props: object) => createElement(View, { testID, ...props });
  return {
    Map: part("map"),
    Camera: part("camera"),
    GeoJSONSource: ({ id, ...props }: { id: string }) => createElement(View, { testID: id, ...props }),
    Layer: () => null,
    Marker: part("marker"),
  };
});

const hidden = { includeHiddenElements: true };
const region = { latitude: 41.2, longitude: 47.17, latitudeDelta: 0.3, longitudeDelta: 0.3 };
const pin = (id: string, latitude: number): WorkerPin => ({
  ...examples.getWorkersMap.items[0]!,
  id,
  position: { latitude, longitude: 47.17, approximate: true },
});
const client = createQueryClient();
afterEach(() => client.clear());

it("shows professions instead of pay, and promises no exact area", async () => {
  jest.spyOn(globalThis, "fetch").mockImplementation(async (address) => {
    if (!String(address).includes("openfreemap")) throw new TypeError("Network request failed");
    return { ok: true, json: async () => ({ version: 8, sources: {}, layers: [] }) } as Response;
  });
  await render(
    <QueryClientProvider client={client}>
      <FreeMap initialRegion={region} pins={[pin("a", 41.1), pin("b", 41.3), pin("c", 41.3)]} />
    </QueryClientProvider>,
  );
  expect(await screen.findAllByTestId("marker", hidden)).toHaveLength(2);
  expect(screen.getByText(/^≈ /, hidden)).toBeOnTheScreen();
  expect(screen.getByText(/ \+1$/, hidden)).toBeOnTheScreen();
  expect(screen.queryByTestId("areas", hidden)?.props.data.features ?? []).toHaveLength(0);
});
