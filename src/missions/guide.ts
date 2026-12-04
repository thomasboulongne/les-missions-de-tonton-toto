/**
 * What makes a good mission for the nephew: the writing rules, what the
 * mBot2 can really do, the skills and the chapters of the progression.
 * Shown to Thomas in the admin, and given to the AI that invents missions.
 */
import type { Difficulty } from "../types";

export interface RuleSection {
  title: string;
  rules: string[];
}

/** The writing rules ("la charte") for every mission. */
export const WRITING_RULES: RuleSection[] = [
  {
    title: "Une mission, une nouvelle idée",
    rules: [
      "Une seule notion nouvelle par mission (une boucle, un capteur, une condition…). Tout le reste a déjà été vu dans les missions d'avant.",
      "Elle se fait en 20 à 45 minutes, installation comprise, sur le sol (jamais sur une table : le robot tomberait).",
      "Elle se termine par quelque chose qui se voit : le robot bouge, s'allume, fait du bruit ou affiche un message.",
    ],
  },
  {
    title: "L'histoire",
    rules: [
      "2 à 4 phrases courtes, en tutoyant, avec les mots d'un enfant de 8 ans. Pas de mots anglais.",
      "Elle explique pourquoi le robot doit le faire et ne contredit jamais l'objectif.",
      "Elle se passe dans l'univers de Tonton Toto : la maison, le jardin, les jouets, les animaux, les copains du robot.",
    ],
  },
  {
    title: "Objectif, contraintes et critères de réussite",
    rules: [
      "L'objectif tient en une phrase qui commence par un verbe : « Programme le robot pour qu'il… ».",
      "1 à 3 contraintes : comment faire (blocs à utiliser ou interdits, terrain, matériel). Elles ne répètent pas les critères.",
      "2 à 4 critères de réussite, chacun visible sur une vidéo de 30 secondes : quelque chose qu'on peut compter, mesurer ou entendre.",
      "Les critères laissent une marge, car les roues glissent un peu : « à une main près », « avant de toucher la boîte ».",
    ],
  },
  {
    title: "Les deux indices",
    rules: [
      "L'indice 1 donne une piste sans la solution : une question qui fait réfléchir, ou la catégorie de blocs où chercher.",
      "L'indice 2 donne les blocs exacts et comment les emboîter, sans donner tout le programme.",
      "Dans les contraintes et les indices, les guillemets « » servent seulement aux noms exacts des blocs de mBlock en français, pour qu'il les trouve avec la loupe (Rechercher). Un texte à taper s'écrit entre guillemets droits : \"Bonjour !\".",
    ],
  },
  {
    title: "Le matériel",
    rules: [
      "Seulement ce que le mBot2 a (voir la fiche du robot) : pas de caméra, de bras, de pince, de stylo ni de module en plus.",
      "Des objets de la maison : scotch noir ou de peinture, gobelets, boîtes en carton, feuilles de couleur, livres, lampe de poche, jouets.",
    ],
  },
];

export const DIFFICULTY_RULES: Record<Difficulty, string> = {
  easy: "⭐ Facile : une seule notion, avec des blocs déjà connus. Il doit presque sûrement réussir du premier coup.",
  tricky:
    "⚡ Costaud : deux notions à combiner, ou un capteur avec une condition. Il faudra sans doute un ou deux essais.",
  expert:
    "🚀 Expert : trois notions ou plus, une variable, ou un défi ouvert où il invente une partie de la solution.",
};

/** The robot, as a child-friendly reference. */
export const ROBOT_FACTS: string[] = [
  "Le mBot2 a deux roues motorisées : il avance, recule, tourne sur place, roule une distance précise en centimètres ou tourne d'un angle précis en degrés.",
  "Le capteur ultrason (les deux « yeux » à l'avant) mesure la distance d'un objet devant lui, de 3 à 300 cm. Plus loin, il répond 300. Il voit mal les objets mous (coussin, peluche) ou très fins (pied de chaise). Ses yeux ont aussi des lumières bleues qui montrent des émotions.",
  "Le capteur quad RGB est sous l'avant du robot, à 1 cm du sol. Ses 4 sondes (L2, L1, R1, R2, de gauche à droite) voient les lignes et les couleurs du sol : noir, blanc, rouge, vert, bleu, jaune, cyan, violet. Il ne voit pas devant lui.",
  "Pour suivre une ligne : du scotch noir (ou de l'adhésif d'électricien) d'environ 2 cm de large sur un sol clair et lisse. Si le capteur se trompe, on l'apprend : appui double sur son bouton, puis on balance le robot au-dessus de la ligne.",
  "Le CyberPi (la carte avec l'écran, sur le dessus) a un écran couleur, 5 LED de couleur, un haut-parleur, un micro (volume sonore de 0 à 100), un capteur de lumière (0 à 100), un gyroscope qui sent quand on l'incline ou le secoue, un joystick, deux boutons A et B et une minuterie.",
  "On le programme dans mBlock 5 avec des blocs. En mode « Téléverser », le programme part dans le robot et démarre avec un évènement (« lorsque le bouton A est pressé »). En mode « En direct », le robot reste relié à l'ordinateur.",
];

/** Mistakes that make a mission impossible or frustrating. */
export const PITFALLS: string[] = [
  "Les blocs « … jusqu'à la fin » bloquent le programme : pendant que le robot roule ses 100 cm, il ne regarde pas ses capteurs. Pour réagir à un capteur, il faut « avancer à 50 tr/min » (qui roule sans s'arrêter) et tester le capteur dans une boucle ou avec « attendre jusqu'à ».",
  "Une condition (« si … alors ») n'est testée qu'une fois : pour surveiller un capteur tout le temps, il faut la mettre dans « pour toujours ».",
  "Le robot ne voit pas les couleurs devant lui, seulement sur le sol, juste en dessous.",
  "Le micro entend le bruit (fort ou faible), pas les mots.",
  "Les distances et les angles ne sont jamais parfaits (tapis, sol qui glisse, batterie) : on demande « à peu près », jamais au centimètre près.",
  "En dessous de 3 cm, le capteur ultrason ne voit plus rien : on s'arrête à 10 ou 15 cm des obstacles.",
];

export type SkillId =
  | "sequence"
  | "deplacement"
  | "angles"
  | "evenements"
  | "led"
  | "son"
  | "ecran"
  | "attendre"
  | "repeter"
  | "pour-toujours"
  | "condition"
  | "ultrason"
  | "ligne"
  | "couleurs"
  | "lumiere"
  | "micro"
  | "mouvement"
  | "variable"
  | "hasard"
  | "minuterie"
  | "comparaison";

export const SKILLS: Record<SkillId, string> = {
  sequence: "Suites de blocs",
  deplacement: "Avancer et tourner",
  angles: "Angles et formes",
  evenements: "Évènements et boutons",
  led: "LED",
  son: "Sons et musique",
  ecran: "Écran",
  attendre: "Attendre",
  repeter: "Boucle « répéter »",
  "pour-toujours": "Boucle « pour toujours »",
  condition: "Si … alors",
  ultrason: "Capteur ultrason",
  ligne: "Suivre une ligne",
  couleurs: "Couleurs du sol",
  lumiere: "Capteur de lumière",
  micro: "Micro",
  mouvement: "Inclinaison et secousse",
  variable: "Variables",
  hasard: "Hasard",
  minuterie: "Minuterie",
  comparaison: "Comparer (<, >, et, ou)",
};

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export type ChapterId =
  | "premiers-pas"
  | "lumieres-sons"
  | "boucles"
  | "ultrason"
  | "lignes-couleurs"
  | "robot-malin";

export interface Chapter {
  id: ChapterId;
  number: number;
  title: string;
  /** What the nephew learns, for Thomas. */
  goal: string;
}

export const CHAPTERS: Chapter[] = [
  {
    id: "premiers-pas",
    number: 1,
    title: "Premiers pas",
    goal: "Envoyer un programme au robot et le faire bouger avec une suite de blocs : distances, demi-tours, angles droits.",
  },
  {
    id: "lumieres-sons",
    number: 2,
    title: "Lumières et musique",
    goal: "Les LED, les sons, l'écran et les boutons : le robot s'exprime et réagit quand on appuie.",
  },
  {
    id: "boucles",
    number: 3,
    title: "Les boucles",
    goal: "« répéter » et « pour toujours » pour ne pas tout écrire deux fois, et les angles des formes.",
  },
  {
    id: "ultrason",
    number: 4,
    title: "Les yeux du robot",
    goal: "Le capteur ultrason avec « attendre jusqu'à » et « si … alors » : le robot voit les obstacles et réagit.",
  },
  {
    id: "lignes-couleurs",
    number: 5,
    title: "Lignes et couleurs",
    goal: "Le capteur quad RGB sous le robot : s'arrêter sur une ligne, reconnaître les couleurs, suivre un chemin.",
  },
  {
    id: "robot-malin",
    number: 6,
    title: "Le robot malin",
    goal: "Lumière, bruit, secousses, hasard, minuterie et variables : des jeux complets qui combinent tout.",
  },
];

export function chapterById(id: string): Chapter | undefined {
  return CHAPTERS.find((chapter) => chapter.id === id);
}
