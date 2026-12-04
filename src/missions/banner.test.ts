import { describe, expect, it } from "vitest";
import { bannerPrompt } from "./banner";

const mission = {
  title: "  Le robot se réveille ",
  story: "Le robot dort depuis longtemps. Réveille-le avec un petit air de musique !",
  objective: "Programme le robot pour qu'il joue une mélodie puis avance.",
};

describe("bannerPrompt", () => {
  it("tells the image generator what happens in this mission", () => {
    const prompt = bannerPrompt(mission);
    expect(prompt).toContain("« Le robot se réveille »");
    expect(prompt).toContain(mission.story);
    expect(prompt).toContain(`Goal: ${mission.objective}`);
  });

  it("asks for his own mBot2, in the same style and frame every time", () => {
    const prompt = bannerPrompt(mission);
    expect(prompt).toMatch(/^A 16:9 landscape illustration/);
    expect(prompt).toContain("Makeblock mBot2");
    expect(prompt).toContain("No arms, no legs");
    expect(prompt).toContain("No text, letters, numbers or logos");
    expect(prompt).toContain("the top and bottom are sometimes cropped");
  });

  it("leaves the goal out when there is none yet", () => {
    const prompt = bannerPrompt({ ...mission, objective: "  " });
    expect(prompt).not.toContain("Goal:");
    expect(prompt).toContain("Show the robot in the middle of this mission.");
  });
});
