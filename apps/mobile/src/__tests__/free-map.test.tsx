import type { JobPin } from "@baito/contracts";
import { examples } from "@baito/contracts/examples";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { createQueryClient } from "@/api/query-client";
import { FreeMap } from "@/components/free-map";
import { circleAround, withLocalNames } from "@/map/free-map-style";

// Tests run as an iPhone, which has Apple's map. This is the one of Android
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

const style = {
  version: 8 as const,
  sources: {},
  layers: [
    { id: "land", type: "background" as const },
    { id: "town", type: "symbol" as const, source: "x", layout: { "text-field": ["get", "name_en"] as ["get", string] } },
    { id: "arrow", type: "symbol" as const, source: "x", layout: { "icon-image": "arrow" } },
  ],
};
const region = { latitude: 41.2, longitude: 47.17, latitudeDelta: 0.2, longitudeDelta: 0.2 };
const pin = (id: string, latitude: number, approximate: boolean): JobPin => ({
  ...examples.getJobsMap.items[0]!,
  id,
  title: id,
  position: { latitude, longitude: 47.17, approximate },
});

/** The map itself is hidden from screen readers, which get buttons of their own */
const hidden = { includeHiddenElements: true };

const answer = jest.fn();
const client = createQueryClient();
afterEach(() => client.clear());
beforeEach(() => {
  answer.mockReset().mockImplementation(async () => ({ ok: true, json: async () => style }));
  jest.spyOn(globalThis, "fetch").mockImplementation(async (address) => {
    if (String(address).includes("openfreemap")) return answer();
    throw new TypeError("Network request failed");
  });
});

async function open(props: Partial<React.ComponentProps<typeof FreeMap>> = {}) {
  await render(
    <QueryClientProvider client={client}>
      <FreeMap initialRegion={region} pins={[pin("Kassir", 41.2, true), pin("Satıcı", 41.28, false)]} {...props} />
    </QueryClientProvider>,
  );
}

it("shows the pay, a circle only where the place is not exact, and who made the map", async () => {
  const onPressGroup = jest.fn();
  await open({ onPressGroup });
  expect(await screen.findAllByTestId("marker", hidden)).toHaveLength(2);
  expect(screen.getByTestId("areas", hidden).props.data.features).toHaveLength(1);
  expect(screen.getByText(/OpenFreeMap © OpenMapTiles © OpenStreetMap/)).toBeOnTheScreen();
  const stopPropagation = jest.fn();
  await fireEvent.press(screen.getAllByTestId("marker", hidden)[0]!, { stopPropagation });
  expect(stopPropagation).toHaveBeenCalled();
  expect(onPressGroup).toHaveBeenLastCalledWith(expect.objectContaining({ id: "Kassir" }));
});

it("gives screen readers a button for every pin that the map shows, in its place", async () => {
  const onPressGroup = jest.fn();
  await open({ onPressGroup, pins: [pin("Kassir", 41.2, true), pin("Uzaq", 45, false)] });
  const button = await screen.findByLabelText(/^Kassir.*Yer təxminidir$/);
  expect(screen.queryByLabelText(/^Uzaq/)).toBeNull();
  const { left, top } = StyleSheet.flatten(button.props.style) as { left: string; top: string };
  expect(parseFloat(left)).toBeCloseTo(50, 1);
  expect(parseFloat(top)).toBeCloseTo(50, 0);
  expect(button.props.accessibilityRole).toBe("button");
});

it("tells the screen which area it shows after a move", async () => {
  const onRegionChange = jest.fn();
  await open({ onRegionChange });
  await fireEvent(await screen.findByTestId("map", hidden), "regionDidChange", { nativeEvent: { bounds: [47, 41, 48, 42] } });
  expect(onRegionChange).toHaveBeenCalledWith({ latitude: 41.5, longitude: 47.5, latitudeDelta: 1, longitudeDelta: 1 });
});

it("can be tried again when the map does not load", async () => {
  jest.useFakeTimers();
  answer.mockImplementation(async () => ({ ok: false, status: 503 }));
  await open({ onPressGroup: jest.fn() });
  await act(() => jest.advanceTimersByTimeAsync(5000));
  expect(screen.getByText("Yükləmək olmadı")).toBeOnTheScreen();
  answer.mockImplementation(async () => ({ ok: true, json: async () => style }));
  await fireEvent.press(screen.getByText("Yenidən yoxla"));
  await act(() => jest.advanceTimersByTimeAsync(100));
  expect(screen.getByTestId("map", hidden)).toBeOnTheScreen();
  jest.useRealTimers();
});

it("writes places in Azerbaijani, and readably when dark", () => {
  const [land, town, arrow] = withLocalNames(style, "dark").layers;
  expect(land).toBe(style.layers[0]);
  expect(arrow).toBe(style.layers[2]);
  expect(town).toMatchObject({
    layout: { "text-field": ["coalesce", ["get", "name:az"], ["get", "name"]] },
    paint: { "text-color": expect.stringMatching(/^#/) },
  });
});

it("draws a closed circle of the right size", () => {
  const [ring] = circleAround({ latitude: 41.2, longitude: 47.17 }, 1000).geometry.coordinates;
  const latitudes = ring!.map(([, latitude]) => latitude!);
  expect(ring![0]![0]).toBeCloseTo(ring!.at(-1)![0]!);
  expect((Math.max(...latitudes) - Math.min(...latitudes)) * 111_320).toBeCloseTo(2000, 0);
});
