/**
 * The mBlock 5 blocks a mission can use with the mBot2 (CyberPi + the mBot2
 * extension), with their exact French labels as mBlock shows them. Checked
 * in ide.mblock.cc in French, December 2026.
 *
 * Template syntax:
 * - `[50]` a value the child types or drops in (number, text, condition).
 * - `{A|B}` a menu: the first choice is the one mBlock shows by default.
 *
 * Mission hints quote blocks between « » so the nephew can find them in
 * mBlock. `unknownBlocks()` checks every quoted block against this list, in
 * the tests for the ready-made missions and for missions the AI invents.
 */

export interface BlockGroup {
  /** Where the blocks are in mBlock. */
  category: string;
  blocks: string[];
}

export const BLOCK_GROUPS: BlockGroup[] = [
  {
    category: "mBot2 : moteurs (extension mBot2)",
    blocks: [
      "{avancer|reculer|tourner à gauche|tourner à droite} à [50] tr/min pendant [1] secondes",
      "{avancer|reculer|tourner à gauche|tourner à droite} à [50] tr/min",
      "{avancer|reculer} [100] {cm|pouces} jusqu'à la fin",
      "tourner à {gauche|droite} [90] ° jusqu'à la fin",
      "arrêter le moteur encodeur {tout|EM1|EM2}",
    ],
  },
  {
    category: "mBot2 : capteur ultrason",
    blocks: [
      "capteur ultrason [1] : distance jusqu'à l'objet (cm)",
      "capteur ultrason 2 [1] hors de portée ?",
      "capteur ultrason 2 [1] affiche l'émotion [en veille]",
    ],
  },
  {
    category: "mBot2 : capteur quad RGB (sous le robot)",
    blocks: [
      "capteur quad RGB [1] sonde {(1) R2|(2) R1|(3) L1|(4) L2} détecte {ligne|couleur de l'arrière-plan|blanc|rouge|vert|bleu|jaune|cyan|violet|noir} ?",
      "capteur quad RGB [1] écart mesuré (-100~100)",
      "capteur quad RGB [1] état de L1 et R1 en mode [ligne] (0~3)",
    ],
  },
  {
    category: "Évènements",
    blocks: [
      "lorsque CyberPi démarre",
      "lorsque le bouton {A|B} est pressé",
      "quand joystick {tiré↑|tiré↓|tiré←|tiré→|milieu appuyé}",
      "lorsque CyberPi [incliné à gauche]",
      "lorsque je reçois [message1]",
      "diffuser [message1]",
    ],
  },
  {
    category: "Contrôle",
    blocks: [
      "attendre [1] secs",
      "répéter [10]",
      "pour toujours",
      "si [condition] alors",
      "si [condition] alors sinon",
      "attendre jusqu'à [condition]",
      "répéter jusqu'à [condition]",
      "pendant la répétition de [condition]",
      "arrêt [tout]",
    ],
  },
  {
    category: "Capteurs (CyberPi)",
    blocks: [
      "bouton {A|B} pressé ?",
      "joystick {milieu appuyé|tiré↑|tiré↓|tiré←|tiré→|n'importe quelle direction} ?",
      "volume sonore",
      "intensité de la lumière ambiante",
      "minuterie (s)",
      "réinitialiser le chronomètre",
    ],
  },
  {
    category: "Détection de mouvement (CyberPi)",
    blocks: [
      "{incliné vers l'avant|incliné vers l'arrière|incliné à gauche|incliné à droite|écran vers le haut|écran vers le bas} ?",
      "force de secousse",
    ],
  },
  {
    category: "Affichage (écran du CyberPi)",
    blocks: [
      "afficher le texte [bonjour] et sauter une ligne",
      "afficher le texte [bonjour]",
      "effacer l'écran",
    ],
  },
  {
    category: "LED (les 5 lumières du CyberPi)",
    blocks: [
      "mettre la LED [tous] en [couleur] pendant [1] secondes",
      "mettre la LED [tous] en [couleur]",
      "éteindre la LED [tous]",
      "jouer l'animation LED [Arc-en-ciel] jusqu'à la fin",
    ],
  },
  {
    category: "Audio (haut-parleur du CyberPi)",
    blocks: [
      "lire le son [salut] jusqu'à la fin",
      "jouer la note [60] pendant [0.25] temps",
      "jouer la fréquence [700] Hz pendant [1] secondes",
      "régler le volume à [30] %",
    ],
  },
  {
    category: "Opérateurs",
    blocks: [
      "choisir au hasard entre [1] et [10]",
      "[a] < [b]",
      "[a] > [b]",
      "[a] = [b]",
      "[condition] et [condition]",
      "[condition] ou [condition]",
      "pas [condition]",
    ],
  },
  {
    category: "Variables (bouton « Créer une variable »)",
    blocks: [
      "définir [ma variable] à [0]",
      "ajouter [1] à [ma variable]",
      "montrer la variable [ma variable]",
      "cacher la variable [ma variable]",
    ],
  },
];

export const ALL_BLOCKS: string[] = BLOCK_GROUPS.flatMap((g) => g.blocks);

/** Not blocks, but quoted the same way in mBlock's interface. */
const INTERFACE_LABELS = ["Créer une variable", "Téléverser", "En direct"];

/**
 * Lowercase, one kind of apostrophe, single spaces, no space before ?:!
 * and no final full stop. "…" becomes "...".
 */
export function normalizeLabel(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .replace(/\s+([?:!])/g, "$1")
    .trim()
    .replace(/[,;]+$/, "")
    .replace(/(?<!\.)\.$/, "")
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

const LETTER = "[\\p{L}\\p{N}]";

/** Words as whole words: "ou" must not match inside "bouton". */
function wordsPattern(text: string): string {
  let pattern = escapeRegExp(text).replace(/ /g, "\\s+");
  if (/^[\p{L}\p{N}]/u.test(text)) pattern = `(?<!${LETTER})${pattern}`;
  if (/[\p{L}\p{N}]$/u.test(text)) pattern = `${pattern}(?!${LETTER})`;
  return pattern;
}

/**
 * A block template as a regular expression: a value slot accepts anything
 * (or nothing, as in « si … alors »), a menu accepts any of its choices.
 */
export function templateRegExp(template: string): RegExp {
  let pattern = "";
  const parts = normalizeLabel(template).split(/(\[[^\]]*\]|\{[^}]*\})/);
  for (const part of parts) {
    if (part.startsWith("[")) {
      pattern += ".*?";
    } else if (part.startsWith("{")) {
      const choices = part.slice(1, -1).split("|").map(wordsPattern);
      pattern += `\\s*(?:${choices.join("|")})\\s*`;
    } else if (part.trim()) {
      pattern += `\\s*${wordsPattern(part.trim())}\\s*`;
    }
  }
  return new RegExp(`^${pattern}$`, "u");
}

const BLOCK_PATTERNS = [...ALL_BLOCKS, ...INTERFACE_LABELS].map(
  templateRegExp,
);

/** Each block as mBlock shows it, to match quotes like « lorsque… ». */
const READABLE_BLOCKS = ALL_BLOCKS.map((template) =>
  normalizeLabel(readableBlock(template)),
);

export function isKnownBlock(quoted: string): boolean {
  const label = normalizeLabel(quoted);
  if (BLOCK_PATTERNS.some((pattern) => pattern.test(label))) return true;
  // "..." stands for the part left out: « lorsque… », « … jusqu'à la fin ».
  if (!label.includes("...") || !/\p{L}/u.test(label)) return false;
  const pattern = new RegExp(
    `^${label
      .split("...")
      .map((part) => escapeRegExp(part.trim()).replace(/ /g, "\\s+"))
      .join(".*?")}$`,
    "u",
  );
  return READABLE_BLOCKS.some((block) => pattern.test(block));
}

/** Everything written between « », in order. */
export function quotedBlocks(text: string): string[] {
  return [...text.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]);
}

/** Quoted blocks that mBlock doesn't have (or not with that label). */
export function unknownBlocks(text: string): string[] {
  return quotedBlocks(text).filter((block) => !isKnownBlock(block));
}

/** A block as people read it: (50) for values, the default menu choice. */
export function readableBlock(template: string): string {
  return template
    .replace(/\[([^\]]*)\]/g, "($1)")
    .replace(/\{([^}|]*)[^}]*\}/g, "$1");
}

/** The block list for the AI, with every menu's choices. */
export function blockReference(): string {
  return BLOCK_GROUPS.map((group) => {
    const lines = group.blocks.map((template) => {
      const menus = [...template.matchAll(/\{([^}]*)\}/g)].map((m) =>
        m[1].split("|").join(", "),
      );
      const choices = menus.length ? ` (menu : ${menus.join(" / ")})` : "";
      return `- « ${readableBlock(template)} »${choices}`;
    });
    return `${group.category}\n${lines.join("\n")}`;
  }).join("\n\n");
}
