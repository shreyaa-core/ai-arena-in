import { describe, expect, it } from "vitest";
import { pack, unpack } from "../../godot/web/graphics.mjs";

describe("the list of graphics programs", () => {
  const programs = [
    { shaders: [[1, "#version 300 es\n#define A\n\nvoid main() {\n}\n"], [2, "x\nx\nx"]], names: [], feedback: null },
    { shaders: [[1, "#version 300 es\n#define B\n\nvoid main() {\n}\n"], [2, ""]], names: [[0, "place"]], feedback: [["out"], 7] },
  ];
  it("comes back letter for letter, or the browser would not recognise them", () => {
    expect(unpack(JSON.parse(JSON.stringify(pack(programs))))).toEqual(programs);
  });
  it("keeps what programs share only once", () => {
    const { lines } = pack(programs);
    expect(lines.filter((line) => line === "void main() {")).toHaveLength(1);
  });
});
