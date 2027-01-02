import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as Maps from "react-native-maps";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { createQueryClient } from "@/api/query-client";
import { PinMap } from "@/components/pin-map";
import type { Point } from "@/map/areas";
import { setLocation, setUpApp } from "@/test/app";

const available = { hasMap: true };
jest.mock("@/map/available", () => ({
  get hasMap() {
    return available.hasMap;
  },
}));

setUpApp();

const { animateToRegion } = Maps as unknown as { animateToRegion: jest.Mock };
const sheki = { latitude: 41.1919, longitude: 47.1706 };
const onChange = jest.fn();
const client = createQueryClient();
afterEach(() => client.clear());
beforeEach(() => {
  available.hasMap = true;
  onChange.mockReset();
  animateToRegion.mockClear();
});

function Field({ value: first, ...props }: { value: Point | null; start: Point | null; removable?: boolean }) {
  const [value, setValue] = useState(first);
  return (
    <PinMap
      {...props}
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

const open = (props: React.ComponentProps<typeof Field>) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={client}>
        <Field {...props} />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
const press = async (name: string) => fireEvent.press(await screen.findByRole("button", { name }));
const moveMap = (point: Point) => fireEvent(screen.getByTestId("map"), "regionChangeComplete", { ...point, latitudeDelta: 0.01, longitudeDelta: 0.01 });

it("puts the pin in the middle of the moved map", async () => {
  await open({ value: null, start: sheki });
  expect(screen.getByText("Nişan hələ qoyulmayıb.")).toBeOnTheScreen();
  await press("Nişanı xəritəyə qoy");
  await moveMap({ latitude: 41.20481234, longitude: 47.17090004 });
  expect(onChange).not.toHaveBeenCalled();
  await press("Nişanı bura qoy");
  expect(onChange).toHaveBeenCalledWith({ latitude: 41.204812, longitude: 47.1709 });
  expect(await screen.findByText("Nişan qoyulub: Şəki yaxınlığında.")).toBeOnTheScreen();
});

it("keeps a pin that was not moved exactly as it was, and a closed map changes nothing", async () => {
  const value = { latitude: 41.2048, longitude: 47.1709 };
  await open({ value, start: sheki });
  await press("Nişanın yerini dəyiş");
  await moveMap({ latitude: 41.2048021, longitude: 47.1708987 });
  await press("Nişanı bura qoy");
  expect(onChange).toHaveBeenCalledWith(value);
  onChange.mockReset();
  await press("Nişanın yerini dəyiş");
  await moveMap(sheki);
  await press("Bağla");
  expect(onChange).not.toHaveBeenCalled();
});

it("can be used without seeing the map: the place's centre and the own position", async () => {
  setLocation("granted");
  await open({ value: null, start: sheki });
  await press("Nişanı xəritəyə qoy");
  await press("Mənim yerim");
  await act(async () => undefined);
  expect(animateToRegion).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 41.635, longitude: 46.643 }), 350);
  await press("Nişanı bura qoy");
  expect(onChange).toHaveBeenLastCalledWith({ latitude: 41.635, longitude: 46.643 });
  await press("Nişanın yerini dəyiş");
  await press("Yerin mərkəzi");
  await press("Nişanı bura qoy");
  expect(onChange).toHaveBeenLastCalledWith(sheki);
});

it("says what the position is for before the phone asks", async () => {
  setLocation("ask");
  await open({ value: null, start: null });
  await press("Nişanı xəritəyə qoy");
  expect(screen.queryByRole("button", { name: "Yerin mərkəzi" })).toBeNull();
  await press("Mənim yerim");
  expect(await screen.findByText("Nişanı olduğun yerə qoy")).toBeOnTheScreen();
  expect(screen.getByText(/Yalnız qoyduğun nişan saxlanılır/)).toBeOnTheScreen();
});

it("offers the two places without a map, and can take the pin away", async () => {
  available.hasMap = false;
  await open({ value: null, start: sheki, removable: true });
  expect(screen.queryByRole("button", { name: "Nişanı xəritəyə qoy" })).toBeNull();
  await press("Yerin mərkəzi");
  expect(onChange).toHaveBeenLastCalledWith(sheki);
  await press("Nişanı sil");
  expect(onChange).toHaveBeenLastCalledWith(null);
});
