import { describe, expect, it } from "vitest";
import az from "@/i18n/dictionaries/az.json";
import { groupWorkers, toWorkerPinViews, workersRegion, type WorkerPin } from "../map/workers";

const size = { width: 390, height: 600 };
const worker = (id: string, profession: string, latitude = 41.63, longitude = 46.64): WorkerPin => ({ id, profession, place: "Danaçı, Zaqatala", position: { latitude, longitude, approximate: true } });
const views = (pins: WorkerPin[], lit: string[] = []) => toWorkerPinViews(groupWorkers(pins, workersRegion(pins), size), lit, az);

describe("the map of workers", () => {
  it("writes the profession on a pin, and the place for screen readers", () => {
    expect(views([worker("a", "Ofisiant")])).toMatchObject([{ id: "a", text: "Ofisiant", look: "approximate", label: "Ofisiant, Danaçı, Zaqatala, təxmini yer", chosen: false }]);
  });

  it("joins the people of one village and still names a profession", () => {
    const [group, ...more] = views([worker("a", "Ofisiant"), worker("b", "Aşpaz"), worker("c", "Aşpaz")], ["b"]);
    expect(more).toEqual([]);
    expect(group).toMatchObject({ text: "Ofisiant +2", look: "group", label: "3 işçi: Ofisiant, Aşpaz", chosen: true });
  });

  it("opens with everyone in sight, and not too close to one village", () => {
    expect(workersRegion([worker("a", "Aşpaz")])).toMatchObject({ latitude: 41.63, longitude: 46.64, latitudeDelta: 0.3 });
    const region = workersRegion([worker("a", "Aşpaz"), worker("b", "Aşpaz", 40.4, 49.8)]);
    expect(region.longitude + region.longitudeDelta / 2).toBeGreaterThan(49.8);
    expect(region.latitude - region.latitudeDelta / 2).toBeLessThan(40.4);
  });
});
