/**
 * The recipe for a mission's picture (its banner): the same robot and the
 * same style for every mission, so the briefing folder always holds a
 * "surveillance photo" of his own mBot2, never a humanoid robot with a
 * laser. Thomas copies the prompt from the mission form into an image
 * generator (ChatGPT, Gemini…), then drops the picture into the form.
 *
 * In English, which image generators follow best; the mission itself stays
 * in French.
 */
export interface BannerSubject {
  title: string;
  story: string;
  objective: string;
}

/** What the real robot looks like, so the picture shows his mBot2. */
export const BANNER_ROBOT =
  "The hero is a Makeblock mBot2, a small educational robot the size of a shoebox: a low, rounded blue aluminium chassis on two black rubber wheels; at the front, a dark ultrasonic sensor with two round silver sensors that look like big friendly eyes; on top, a small CyberPi board with a little colour screen and a row of tiny coloured lights. No arms, no legs, no separate head, no weapons.";

/** Where it happens: his world, at the robot's height. */
export const BANNER_SETTING =
  "Setting: the floor of a cosy family home or garden, with everyday objects at the robot's scale (cups, cardboard boxes, books, coloured tape on the floor), seen from low down, at the robot's height.";

/**
 * One look for every mission, framed for where it's shown: 16:9 on the
 * mission card, but only a strip across the middle in the mission book.
 */
export const BANNER_STYLE =
  "Style: bright, friendly 3D cartoon, like a still from an animated film. Soft daylight, warm colours with touches of cyan and yellow. Frame it wide, with the whole robot and the action in a band across the middle and some room above and below it: the top and bottom are sometimes cropped. No text, letters, numbers or logos. No people's faces.";

/** The prompt for one mission's banner, ready to paste. */
export function bannerPrompt({ title, story, objective }: BannerSubject): string {
  const mission = [
    `Mission (in French): « ${title.trim()} ».`,
    story.trim(),
    objective.trim() && `Goal: ${objective.trim()}`,
  ]
    .filter(Boolean)
    .join(" ");
  return [
    "A 16:9 landscape illustration for a children's robot-coding mission.",
    `${mission} Show the robot in the middle of this mission.`,
    BANNER_ROBOT,
    BANNER_SETTING,
    BANNER_STYLE,
  ].join("\n\n");
}
