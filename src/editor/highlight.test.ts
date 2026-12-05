import { describe, expect, it } from "vitest";
import { highlightPython } from "./highlight";

describe("highlightPython", () => {
  it("colours each piece of a line", () => {
    expect(highlightPython('@event.is_press("a")\n    mbot2.turn(-90)  # à gauche\n')).toEqual([
      [
        { kind: "decorator", text: "@event.is_press" },
        { kind: "plain", text: "(" },
        { kind: "string", text: '"a"' },
        { kind: "plain", text: ")" },
      ],
      [
        { kind: "plain", text: "    mbot2.turn(-" },
        { kind: "number", text: "90" },
        { kind: "plain", text: ")  " },
        { kind: "comment", text: "# à gauche" },
      ],
    ]);
  });

  it("tells keywords from names, and keeps # and quotes inside strings", () => {
    expect(highlightPython('while not x: y = "# pas un commentaire"')).toEqual([
      [
        { kind: "keyword", text: "while" },
        { kind: "plain", text: " " },
        { kind: "keyword", text: "not" },
        { kind: "plain", text: " x: y = " },
        { kind: "string", text: '"# pas un commentaire"' },
      ],
    ]);
    expect(highlightPython('"un \\"mot\\""')[0]).toEqual([
      { kind: "string", text: '"un \\"mot\\""' },
    ]);
  });

  it("keeps every character, on as many lines as the code", () => {
    const code = "import event, time, cyberpi\n\nx_2 = 3.5\n";
    const lines = highlightPython(code);
    expect(lines).toHaveLength(3);
    expect(lines.map((tokens) => tokens.map((t) => t.text).join("")).join("\n") + "\n").toBe(code);
  });
});
