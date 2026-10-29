import { describe, expect, it } from "vitest";
import { gridCluster, type ScreenPoint } from "@/components/map/clustering/grid-cluster";

describe("raggruppamento a griglia", () => {
  it("conserva come capo il primo punto della cella", () => {
    expect([
      ...gridCluster([
        { id: "priority", x: 1, y: 1 },
        { id: "hidden", x: 39, y: 39 },
        { id: "boundary", x: 40, y: 0 },
        { id: "negative", x: -1, y: -1 },
      ]),
    ]).toEqual([
      ["priority", ["hidden"]],
      ["boundary", []],
      ["negative", []],
    ]);
  });

  it("rispetta la dimensione personalizzata della cella", () => {
    expect([
      ...gridCluster(
        [
          { id: "one", x: 1, y: 1 },
          { id: "two", x: 20, y: 1 },
        ],
        20,
      ),
    ]).toEqual([
      ["one", []],
      ["two", []],
    ]);
  });

  for (const count of [500, 1000]) {
    it(`non perde o duplica punti con ${count} segnalibri`, () => {
      const points: ScreenPoint[] = Array.from({ length: count }, (_, i) => ({
        id: String(i),
        x: (i * 37) % 1280,
        y: (i * 53) % 800,
      }));
      const groups = gridCluster(points);
      const flattened = [...groups].flatMap(([leader, hidden]) => [leader, ...hidden]);
      expect(flattened).toHaveLength(count);
      expect(new Set(flattened)).toEqual(new Set(points.map((point) => point.id)));
    });
  }
});
