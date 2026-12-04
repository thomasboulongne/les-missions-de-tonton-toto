import { describe, expect, it } from "vitest";
import {
  ALL_BLOCKS,
  CHAPTERS,
  MISSION_LIBRARY,
  SKILLS,
  blockReference,
  chapterById,
  draftUnknownBlocks,
  isKnownBlock,
  nextIdea,
  normalizeTitle,
  quotedBlocks,
  readableBlock,
  unknownBlocks,
  usedIdeas,
} from ".";

const DIFFICULTY_ORDER = { easy: 0, tricky: 1, expert: 2 };

describe("mBlock block labels", () => {
  it.each([
    "lorsque le bouton A est pressé",
    "lorsque le bouton B est pressé",
    "avancer 50 cm jusqu'à la fin",
    "reculer 20 cm jusqu'à la fin",
    "tourner à droite 90 ° jusqu'à la fin",
    "tourner à gauche à 30 tr/min",
    "avancer à 50 tr/min pendant 1 secondes",
    "si alors sinon",
    "si … alors",
    "attendre jusqu'à",
    "attendre 0.2 secs",
    "bouton A pressé ?",
    "bouton A pressé?",
    "capteur ultrason 1 : distance jusqu'à l'objet (cm)",
    "capteur quad RGB 1 sonde (3) L1 détecte ligne ?",
    "mettre la LED tous en rouge pendant 1 secondes",
    "jouer l’animation LED Arc-en-ciel jusqu'à la fin",
    "<",
    "définir dé à 0",
    "Créer une variable",
    "lorsque…",
    "quand joystick…",
    "… jusqu'à la fin",
  ])("knows « %s »", (label) => {
    expect(isKnownBlock(label)).toBe(true);
  });

  it.each([
    "avancer de 30 cm",
    "tourner de 90 degrés",
    "avancer pendant 2 secondes",
    "capteur de distance",
    "quand le drapeau vert est cliqué",
    "capteur quad RGB 1 sonde (5) M détecte ligne ?",
    "bouton C pressé ?",
    "foncer…",
    "…",
  ])("rejects « %s »", (label) => {
    expect(isKnownBlock(label)).toBe(false);
  });

  it("finds the quoted blocks in a text", () => {
    const text =
      "Mets « avancer 10 cm jusqu'à la fin » dans « répéter 4 » puis « foncer tout droit ».";
    expect(quotedBlocks(text)).toEqual([
      "avancer 10 cm jusqu'à la fin",
      "répéter 4",
      "foncer tout droit",
    ]);
    expect(unknownBlocks(text)).toEqual(["foncer tout droit"]);
  });

  it("describes every block for the AI, menus included", () => {
    expect(readableBlock("tourner à {gauche|droite} [90] ° jusqu'à la fin")).toBe(
      "tourner à gauche (90) ° jusqu'à la fin",
    );
    const reference = blockReference();
    expect(reference).toContain(
      "« tourner à gauche (90) ° jusqu'à la fin » (menu : gauche, droite)",
    );
    expect(reference.match(/^- « /gm)).toHaveLength(ALL_BLOCKS.length);
  });
});

describe("the ready-made missions", () => {
  it("have unique slugs and titles", () => {
    const slugs = MISSION_LIBRARY.map((m) => m.slug);
    const titles = MISSION_LIBRARY.map((m) => normalizeTitle(m.title));
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("go through the chapters in order, each one getting harder", () => {
    const numbers = MISSION_LIBRARY.map((m) => chapterById(m.chapter)!.number);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    for (const chapter of CHAPTERS) {
      const levels = MISSION_LIBRARY.filter((m) => m.chapter === chapter.id).map(
        (m) => DIFFICULTY_ORDER[m.difficulty],
      );
      expect(levels.length, chapter.title).toBeGreaterThanOrEqual(3);
      expect(levels, chapter.title).toEqual([...levels].sort((a, b) => a - b));
    }
    expect(MISSION_LIBRARY[0].difficulty).toBe("easy");
  });

  it.each(MISSION_LIBRARY.map((m) => [m.title, m] as const))(
    "%s follows the writing rules",
    (_title, mission) => {
      expect(mission.title.length).toBeLessThanOrEqual(40);
      expect(mission.story.length).toBeLessThanOrEqual(300);
      expect(mission.objective.length).toBeLessThanOrEqual(220);
      expect(mission.constraints.length).toBeGreaterThanOrEqual(1);
      expect(mission.constraints.length).toBeLessThanOrEqual(3);
      expect(mission.success_criteria.length).toBeGreaterThanOrEqual(2);
      expect(mission.success_criteria.length).toBeLessThanOrEqual(4);
      for (const text of [
        mission.story,
        mission.objective,
        mission.hint1,
        mission.hint2,
        mission.tonton_note,
        ...mission.constraints,
        ...mission.success_criteria,
      ]) {
        expect(text.trim()).toBe(text);
        expect(text.length).toBeGreaterThan(10);
        // What the missions API accepts for list items.
        expect(text.length).toBeLessThanOrEqual(1000);
      }
      expect(mission.minutes).toBeGreaterThanOrEqual(15);
      expect(mission.minutes).toBeLessThanOrEqual(60);
      expect(mission.skills.length).toBeGreaterThan(0);
      for (const skill of mission.skills) expect(SKILLS[skill]).toBeDefined();
      expect(draftUnknownBlocks(mission)).toEqual([]);
      // The note is for Thomas, who the admin calls "tu" everywhere.
      const formal = (mission.tonton_note.match(/\p{L}+ez\b|\bvous\b/giu) ?? [])
        .filter((word) => !["assez", "chez"].includes(word.toLowerCase()));
      expect(formal).toEqual([]);
    },
  );
});

describe("next mission to suggest", () => {
  it("starts at the beginning, skipping missions already in the app", () => {
    expect(nextIdea([])?.slug).toBe("le-robot-se-reveille");
    // The live mission has the same title as chapter 1's last one.
    const missions = [{ title: "La Carte au Trésor" }];
    expect([...usedIdeas(missions)]).toEqual(["la-carte-au-tresor"]);
    expect(nextIdea(missions)?.slug).toBe("le-robot-se-reveille");
    expect(
      nextIdea([{ title: "Le robot se réveille !" }, { title: "L'aller retour" }])
        ?.slug,
    ).toBe("le-carre-du-jardin");
  });

  it("has nothing left once every mission is used", () => {
    expect(nextIdea(MISSION_LIBRARY)).toBeUndefined();
  });
});
