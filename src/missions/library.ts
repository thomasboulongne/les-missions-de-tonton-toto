/**
 * Ready-made missions, in the order the nephew should get them: 6
 * chapters, from the first program to complete games. Each one follows
 * the writing rules in ./guide.ts, and every block quoted in its hints and
 * constraints exists in mBlock (checked by library.test.ts).
 */
import type { Difficulty } from "../types";
import type { ChapterId, SkillId } from "./guide";

export interface MissionIdea {
  /** Stable id, for the admin's "already used" check and React keys. */
  slug: string;
  chapter: ChapterId;
  title: string;
  difficulty: Difficulty;
  /** What the mission practises; the first one is the new notion. */
  skills: SkillId[];
  /** Time for the nephew, setup included. */
  minutes: number;
  /** What to prepare, for Thomas. */
  materials: string[];
  story: string;
  objective: string;
  constraints: string[];
  success_criteria: string[];
  hint1: string;
  hint2: string;
  /** For Thomas only: setup tips, the usual trap, a bonus idea. */
  tonton_note: string;
}

export const MISSION_LIBRARY: MissionIdea[] = [
  // -------------------------------------------------------------------
  // Chapitre 1 : Premiers pas
  {
    slug: "le-robot-se-reveille",
    chapter: "premiers-pas",
    title: "Le robot se réveille",
    difficulty: "easy",
    skills: ["evenements", "ecran", "led"],
    minutes: 20,
    materials: ["Le robot chargé et l'ordinateur ou la tablette avec mBlock"],
    story:
      "Chut… le robot de Tonton Toto dort dans son carton depuis des mois ! Pour le réveiller, il faut lui envoyer ton tout premier programme. Et quand il se réveille, il a très envie de dire bonjour.",
    objective:
      "Programme le robot pour que, quand tu appuies sur son bouton A, il affiche \"Bonjour !\" sur son écran et allume ses lumières en vert.",
    constraints: [
      "Le programme commence par le bloc « lorsque le bouton A est pressé ».",
      "Envoie le programme dans le robot avec « Téléverser » : il doit marcher tout seul, sans l'ordinateur.",
    ],
    success_criteria: [
      "Quand on appuie sur A, l'écran affiche \"Bonjour !\".",
      "Les 5 lumières du robot s'allument en vert.",
      "Ça marche encore quand le robot n'est plus relié à l'ordinateur.",
    ],
    hint1:
      "Les blocs qui commencent par « lorsque… » sont dans la catégorie Évènements : ils disent QUAND le programme démarre. Ensuite, regarde dans les catégories Affichage et LED.",
    hint2:
      "Emboîte trois blocs l'un sous l'autre : « lorsque le bouton A est pressé », puis « afficher le texte bonjour », puis « mettre la LED tous en vert ». Change le texte, et clique sur la couleur pour choisir le vert.",
    tonton_note:
      "Première fois : aide-le à relier le robot (câble USB ou Bluetooth), à choisir l'appareil CyberPi et à ajouter l'extension mBot2 dans mBlock. Montre-lui la différence entre « En direct » (le robot reste relié) et « Téléverser » (le programme part dans le robot). Bonus : le bouton B dit \"Bonne nuit !\" et éteint les lumières.",
  },
  {
    slug: "l-aller-retour",
    chapter: "premiers-pas",
    title: "L'aller-retour",
    difficulty: "easy",
    skills: ["deplacement", "sequence", "attendre"],
    minutes: 20,
    materials: [
      "Un morceau de scotch pour la ligne de départ",
      "Une boîte à chaussures (la boîte aux lettres)",
      "Un mètre ou une règle",
    ],
    story:
      "Le facteur est passé ! La boîte aux lettres de Tonton Toto est un peu plus loin dans le couloir. Le robot va chercher le courrier, attend qu'on le pose sur lui, puis revient à sa place.",
    objective:
      "Programme le robot pour qu'il avance de 50 cm, attende 2 secondes, puis revienne à son point de départ en reculant.",
    constraints: [
      "Marque le départ avec du scotch au sol, et pose la boîte aux lettres à 60 cm devant le robot.",
      "Utilise des blocs qui comptent des centimètres, pas des secondes.",
    ],
    success_criteria: [
      "Le robot s'arrête devant la boîte aux lettres sans la toucher.",
      "Il attend 2 secondes avant de repartir.",
      "Il revient sur la ligne de départ, à une main près.",
    ],
    hint1:
      "Dans les blocs du mBot2, certains font rouler le robot pendant des secondes, d'autres pendant des centimètres. Lesquels sont les plus précis pour aller pile devant la boîte ?",
    hint2:
      "Sous « lorsque le bouton A est pressé », il te faut 3 blocs : « avancer 50 cm jusqu'à la fin », « attendre 2 secs », puis le même bloc qu'au début, en choisissant reculer dans son menu.",
    tonton_note:
      "Si le robot ne revient pas exactement au départ, c'est normal : les roues glissent un peu. Profites-en pour comparer le carrelage et le tapis avec lui. Bonus : ses lumières clignotent en rouge pendant qu'il attend.",
  },
  {
    slug: "le-carre-du-jardin",
    chapter: "premiers-pas",
    title: "Le carré du jardin",
    difficulty: "easy",
    skills: ["angles", "deplacement", "sequence"],
    minutes: 30,
    materials: [
      "Un petit jouet pour faire la fleur (un Lego, une figurine)",
      "Un morceau de scotch",
    ],
    story:
      "Tonton Toto a planté une fleur au milieu du salon (enfin, une fleur en Lego !). Le robot jardinier doit faire le tour de la fleur pour la surveiller, en dessinant un carré tout autour, sans jamais la toucher.",
    objective:
      "Programme le robot pour qu'il fasse un carré de 50 cm de côté autour d'un jouet, et revienne à son point de départ.",
    constraints: [
      "Pose un petit jouet au milieu du carré, à 25 cm de chaque côté : c'est la fleur.",
      "Marque le point de départ avec un morceau de scotch.",
    ],
    success_criteria: [
      "Le robot fait 4 côtés et tourne 4 fois dans le même sens.",
      "Il ne touche jamais la fleur.",
      "Il finit sur son point de départ, à une main près, tourné dans le même sens qu'au début.",
    ],
    hint1:
      "Un carré, c'est 4 côtés pareils et 4 coins. À chaque coin, le robot fait un quart de tour. Combien de degrés fait un quart de tour ?",
    hint2:
      "Un côté, c'est « avancer 50 cm jusqu'à la fin » puis « tourner à droite 90 ° jusqu'à la fin ». Mets ces deux blocs 4 fois l'un sous l'autre (clic droit puis Dupliquer, pour aller plus vite).",
    tonton_note:
      "Si le carré tourne de travers, le robot tourne un peu trop ou pas assez : fais-lui essayer 88 ou 92 degrés et parles-en avec lui, c'est de la vraie robotique ! Garde cette mission en tête : au chapitre des boucles, il refait ce carré en 4 blocs au lieu de 9. Bonus : un carré dans l'autre sens.",
  },
  {
    slug: "la-carte-au-tresor",
    chapter: "premiers-pas",
    title: "La carte au trésor",
    difficulty: "tricky",
    skills: ["sequence", "deplacement", "angles", "led"],
    minutes: 40,
    materials: [
      "Un mètre",
      "Du scotch pour faire une croix au sol",
      "Un trésor : une pièce en chocolat ou un jouet",
    ],
    story:
      "Un pirate a caché un trésor dans le salon de Tonton Toto ! Sur sa vieille carte, le chemin est écrit en cases : 1 case = 20 centimètres. Le robot doit suivre la carte jusqu'à la croix, puis fêter sa découverte.",
    objective:
      "Programme le robot pour qu'il suive le chemin de la carte jusqu'au trésor, puis joue une animation de lumière pour fêter ça.",
    constraints: [
      "Le chemin de la carte : 3 cases tout droit, tourner à droite, 2 cases, tourner à gauche, 1 case.",
      "Mesure le chemin avec un mètre, fais une croix en scotch au bout et pose le trésor juste à côté.",
    ],
    success_criteria: [
      "Le robot s'arrête sur la croix, à une main près.",
      "Il tourne une fois à droite et une fois à gauche, dans le bon ordre.",
      "À l'arrivée, il joue une animation de lumière.",
    ],
    hint1:
      "Commence par transformer les cases en centimètres : 3 cases, ça fait combien ? Puis écris le chemin dans l'ordre : une étape de la carte = un bloc.",
    hint2:
      "Les blocs du chemin : « avancer 20 cm jusqu'à la fin » (change les centimètres à chaque fois), « tourner à droite 90 ° jusqu'à la fin » et « tourner à gauche 90 ° jusqu'à la fin ». Il en faut 5 en tout. Pour fêter : « jouer l'animation LED Arc-en-ciel jusqu'à la fin ».",
    tonton_note:
      "C'est la version sans capteur de La Carte au Trésor : seulement des déplacements. Laisse-le mesurer et poser la croix lui-même. Bonus : il dessine sa propre carte, et c'est toi qui programmes le chemin !",
  },

  // -------------------------------------------------------------------
  // Chapitre 2 : Lumières et musique
  {
    slug: "le-feu-tricolore",
    chapter: "lumieres-sons",
    title: "Le feu tricolore",
    difficulty: "easy",
    skills: ["led", "attendre", "deplacement"],
    minutes: 25,
    materials: ["Un morceau de scotch pour la ligne d'arrêt"],
    story:
      "Au carrefour devant chez Tonton Toto, le feu tricolore est en panne ! Le robot propose de faire le feu lui-même avec ses lumières… et de montrer l'exemple en ne traversant qu'au vert.",
    objective:
      "Programme le robot pour qu'il s'allume en rouge, puis en orange, puis en vert, et qu'il avance de 30 cm seulement quand il est vert.",
    constraints: [
      "Chaque couleur reste allumée au moins 2 secondes.",
      "Le robot attend derrière une ligne de scotch tant que le feu n'est pas vert.",
    ],
    success_criteria: [
      "On voit les 3 couleurs dans le bon ordre : rouge, orange, vert.",
      "Le robot ne bouge pas pendant le rouge et l'orange.",
      "Au vert, il avance d'environ 30 cm, puis s'arrête.",
    ],
    hint1:
      "Pour qu'une lumière reste allumée un moment, le programme doit attendre avant de passer à la couleur suivante. Cherche dans la catégorie LED un bloc qui allume pendant un certain temps.",
    hint2:
      "Utilise « mettre la LED tous en rouge pendant 1 secondes » deux fois (une fois en rouge, une fois en orange, avec plus de secondes), puis « mettre la LED tous en vert » et « avancer 30 cm jusqu'à la fin ».",
    tonton_note:
      "Le bloc « … pendant … secondes » attend tout seul : plus simple que « attendre ». L'orange des LED ressemble un peu à du jaune, c'est normal. Bonus : le feu repasse au rouge quand le robot est arrivé, avec un bip.",
  },
  {
    slug: "le-robot-musicien",
    chapter: "lumieres-sons",
    title: "Le robot musicien",
    difficulty: "easy",
    skills: ["son", "sequence"],
    minutes: 25,
    materials: [],
    story:
      "Le robot a trouvé une vieille partition dans le grenier de Tonton Toto : c'est « Au clair de la lune » ! Il aimerait tellement la jouer… mais il faut lui apprendre les notes une par une.",
    objective:
      "Programme le robot pour qu'il joue le début d'« Au clair de la lune » quand on appuie sur son bouton A.",
    constraints: [
      "La partition : 60, 60, 60, 62, puis 64 et 62 plus longues, puis 60, 64, 62, 62, et 60 très longue pour finir.",
      "60 = do, 62 = ré, 64 = mi.",
    ],
    success_criteria: [
      "On reconnaît « Au clair de la lune ».",
      "Il y a les 11 notes, dans le bon ordre.",
      "Les notes longues durent plus longtemps que les autres.",
    ],
    hint1:
      "Dans la catégorie Audio, un bloc joue une note pendant un certain temps. Une note de la partition = un bloc. Combien de blocs te faut-il ?",
    hint2:
      "Sous « lorsque le bouton A est pressé », mets 11 blocs « jouer la note 60 pendant 0.25 temps ». Change le numéro de chaque note, puis mets 0.5 temps pour les notes courtes, 1 pour les longues et 2 pour la dernière.",
    tonton_note:
      "Le numéro d'une note, c'est sa hauteur : 60 = do, 62 = ré, 64 = mi, 65 = fa, 67 = sol, 69 = la, 71 = si, 72 = do aigu. Bonus : « Joyeux anniversaire » (67 67 69 67 72 71, puis 67 67 69 67 74 72), ou une couleur de LED par note.",
  },
  {
    slug: "les-humeurs-du-robot",
    chapter: "lumieres-sons",
    title: "Les humeurs du robot",
    difficulty: "easy",
    skills: ["evenements", "led", "son", "ecran"],
    minutes: 25,
    materials: [],
    story:
      "Le robot de Tonton Toto a des émotions, comme nous ! Quand on appuie sur ses boutons, il change d'humeur : content, triste ou endormi. Ses lumières, son écran et sa voix le montrent.",
    objective:
      "Programme 3 humeurs : une pour le bouton A, une pour le bouton B et une pour le joystick appuyé au milieu.",
    constraints: [
      "Chaque humeur a sa couleur de lumière et son propre son.",
      "L'écran affiche le nom de l'humeur : \"Content\", \"Triste\" ou \"Dodo\".",
    ],
    success_criteria: [
      "A, B et le joystick donnent 3 humeurs différentes.",
      "Chaque humeur change la couleur des lumières et le texte de l'écran, et joue un son.",
      "On peut passer d'une humeur à l'autre autant de fois qu'on veut.",
    ],
    hint1:
      "Un programme peut avoir plusieurs départs ! Chaque bloc « lorsque… » de la catégorie Évènements démarre son propre petit programme.",
    hint2:
      "Prends 3 blocs de départ : « lorsque le bouton A est pressé », « lorsque le bouton B est pressé » et « quand joystick milieu appuyé ». Sous chacun : « effacer l'écran », « afficher le texte Content », « mettre la LED tous en vert » et « lire le son salut jusqu'à la fin » (choisis un autre son dans le menu).",
    tonton_note:
      "Plusieurs « lorsque… » dans le même programme, c'est une grande idée : le robot écoute plusieurs choses à la fois. Bonus : ses yeux bleus aussi peuvent montrer une émotion, avec « capteur ultrason 2 1 affiche l'émotion … ».",
  },
  {
    slug: "la-telecommande",
    chapter: "lumieres-sons",
    title: "La télécommande",
    difficulty: "easy",
    skills: ["evenements", "deplacement", "son"],
    minutes: 30,
    materials: ["Une boîte en carton couchée sur le côté (le garage)"],
    story:
      "La petite voiture de Tonton Toto a perdu sa télécommande. Le robot propose de la remplacer : avec le joystick de son CyberPi, tu vas pouvoir le piloter pas à pas jusqu'au garage, comme une voiture télécommandée.",
    objective:
      "Programme le joystick pour piloter le robot en avant, en arrière, à gauche et à droite, puis conduis-le jusqu'au garage.",
    constraints: [
      "Une poussée sur le joystick = un petit déplacement : 10 cm, ou un quart de tour.",
      "Le garage est une boîte couchée, à au moins 1 mètre, et pas en face du départ : il faut tourner pour y arriver.",
    ],
    success_criteria: [
      "Les 4 directions du joystick marchent.",
      "Le robot entre dans le garage sans le renverser.",
      "Le bouton A fait klaxonner le robot.",
    ],
    hint1:
      "C'est comme la mission des humeurs, mais avec des mouvements : un départ « quand joystick… » pour chaque direction.",
    hint2:
      "Prends 4 blocs « quand joystick tiré↑ » et choisis une direction différente dans le menu de chacun. Sous tiré↑ : « avancer 10 cm jusqu'à la fin ». Sous tiré← : « tourner à gauche 90 ° jusqu'à la fin ». À toi de deviner les deux autres !",
    tonton_note:
      "En mode « En direct », on peut aussi piloter avec les flèches du clavier (catégorie Évènements, « quand la touche … est pressée »). Bonus : une course chronométrée jusqu'au garage, Tonton contre neveu.",
  },

  // -------------------------------------------------------------------
  // Chapitre 3 : Les boucles
  {
    slug: "le-carre-en-plus-court",
    chapter: "boucles",
    title: "Le carré, en plus court",
    difficulty: "easy",
    skills: ["repeter", "angles"],
    minutes: 20,
    materials: ["Le petit jouet du carré du jardin"],
    story:
      "Le robot jardinier a remarqué une chose bizarre : pour faire le tour de la fleur, son programme répète 4 fois la même chose ! Il existe un bloc magique qui répète pour lui. Avec lui, le programme devient tout petit.",
    objective:
      "Refais le carré de 50 cm autour de la fleur, mais avec un programme de 4 blocs au maximum.",
    constraints: [
      "Le programme a 4 blocs au maximum, en comptant le bloc de départ.",
      "Envoie aussi une photo de ton programme.",
    ],
    success_criteria: [
      "Le robot fait un carré complet et revient à son point de départ, à une main près.",
      "Il ne touche pas la fleur.",
      "Le programme tient en 4 blocs.",
    ],
    hint1:
      "Dans la catégorie Contrôle, cherche un bloc en forme de C : il peut contenir d'autres blocs et répète ce qu'il y a dedans.",
    hint2:
      "Mets « avancer 50 cm jusqu'à la fin » et « tourner à droite 90 ° jusqu'à la fin » à l'intérieur de « répéter 10 ». Combien de fois faut-il répéter pour faire un carré ?",
    tonton_note:
      "C'est le moment de dire le mot « boucle ». Demande-lui de compter les blocs avant (9 avec le départ) et après (4). Bonus : un carré deux fois plus grand en ne changeant qu'un seul nombre.",
  },
  {
    slug: "le-gyrophare-des-pompiers",
    chapter: "boucles",
    title: "Le gyrophare des pompiers",
    difficulty: "easy",
    skills: ["pour-toujours", "led", "son"],
    minutes: 20,
    materials: [],
    story:
      "Pin-pon ! Le chat de Tonton Toto est coincé en haut de l'armoire. Le robot se transforme en camion de pompiers : son gyrophare clignote et sa sirène hurle sans s'arrêter, jusqu'à ce que le chat soit sauvé.",
    objective:
      "Programme le robot pour que ses lumières clignotent en bleu et en rouge avec une sirène, sans jamais s'arrêter, jusqu'à ce qu'on appuie sur B.",
    constraints: [
      "Le gyrophare ne s'arrête jamais tout seul, sans copier les mêmes blocs des dizaines de fois.",
      "Le bouton B arrête tout.",
    ],
    success_criteria: [
      "Les lumières passent du bleu au rouge, encore et encore.",
      "La sirène fait deux sons, un aigu et un plus grave, comme un vrai camion de pompiers.",
      "Le gyrophare continue au moins 20 secondes, et s'arrête quand on appuie sur B.",
    ],
    hint1:
      "Il te faut une boucle qui ne s'arrête jamais. Regarde dans la catégorie Contrôle, à côté de « répéter 10 ».",
    hint2:
      "Dans « pour toujours » : « mettre la LED tous en bleu », « jouer la fréquence 700 Hz pendant 0.5 secondes », puis la même chose en rouge avec une fréquence plus aiguë. Pour arrêter : « lorsque le bouton B est pressé » puis « arrêt tout ».",
    tonton_note:
      "La fréquence, c'est la hauteur du son : plus le nombre est grand, plus c'est aigu. Pense à « régler le volume à 30 % » pour les oreilles de la maison ! Bonus : le camion avance et recule pendant que le gyrophare tourne.",
  },
  {
    slug: "le-robot-danseur",
    chapter: "boucles",
    title: "Le robot danseur",
    difficulty: "tricky",
    skills: ["repeter", "deplacement", "son", "led"],
    minutes: 35,
    materials: [],
    story:
      "C'est la grande fête du jardin, et le robot veut gagner le concours de danse ! Il a inventé une chorégraphie, mais pour impressionner le jury, il doit la répéter plusieurs fois sans jamais se tromper.",
    objective:
      "Invente une danse d'au moins 3 mouvements différents, et programme le robot pour qu'il la répète 4 fois en musique.",
    constraints: [
      "La danse se répète grâce à une boucle, pas en copiant les blocs.",
      "Il y a de la musique ou des lumières pendant la danse.",
      "Le robot danse sur place : il ne part pas à l'autre bout de la pièce.",
    ],
    success_criteria: [
      "On voit au moins 3 mouvements différents.",
      "La danse est répétée 4 fois, toujours pareil.",
      "À la fin, le robot est revenu près de son point de départ.",
    ],
    hint1:
      "Écris d'abord la danse une seule fois et teste-la. Quand elle te plaît, mets-la dans une boucle. Astuce : si le robot avance, il doit aussi reculer pour rester sur place.",
    hint2:
      "Dans « répéter 4 », mets par exemple « tourner à gauche à 50 tr/min pendant 1 secondes », « tourner à droite à 50 tr/min pendant 1 secondes », « avancer à 50 tr/min pendant 1 secondes », « reculer à 50 tr/min pendant 1 secondes » et « jouer la note 60 pendant 0.25 temps ».",
    tonton_note:
      "Mission costaud : il combine boucle, mouvements et son. Laisse-le filmer la danse avec sa musique préférée en fond. Bonus : un grand final après la boucle (un tour complet et l'animation Arc-en-ciel).",
  },
  {
    slug: "les-formes-secretes",
    chapter: "boucles",
    title: "Les formes secrètes",
    difficulty: "tricky",
    skills: ["angles", "repeter"],
    minutes: 35,
    materials: ["Un morceau de scotch pour marquer le départ"],
    story:
      "Tonton Toto a trouvé un vieux livre de magie : on y parle de formes secrètes que seul un robot peut dessiner au sol, le triangle et l'hexagone. Le secret pour les réussir est caché dans les angles. Sauras-tu le trouver ?",
    objective:
      "Programme le robot pour qu'il fasse un triangle, puis un hexagone (6 côtés), en revenant à chaque fois à son point de départ.",
    constraints: [
      "Chaque forme est faite avec une boucle « répéter 10 » (change le nombre !).",
      "Les côtés du triangle et de l'hexagone font 30 cm.",
    ],
    success_criteria: [
      "Le triangle a 3 côtés pareils et revient au départ, à une main près.",
      "L'hexagone a 6 côtés pareils et revient au départ, à une main près.",
      "Dans ton message, tu expliques comment tu as trouvé les angles.",
    ],
    hint1:
      "Pour le carré, le robot tournait 4 fois de 90°, et 4 × 90 = 360 : un tour complet. Pour revenir à son point de départ, le robot doit toujours faire un tour complet en tout.",
    hint2:
      "Pour le triangle : « répéter 3 » avec « avancer 30 cm jusqu'à la fin » et « tourner à droite 90 ° jusqu'à la fin ». Mais 90 n'est pas le bon angle : 360 divisé par 3, ça fait combien ? Et pour 6 côtés ?",
    tonton_note:
      "Les bons angles : 120° pour le triangle, 60° pour l'hexagone, la règle « 360 divisé par le nombre de côtés ». C'est l'angle dont le robot tourne, pas l'angle de la forme : normal qu'il soit surpris ! Bonus : une étoile à 5 branches (répéter 5, tourner de 144°).",
  },

  // -------------------------------------------------------------------
  // Chapitre 4 : Les yeux du robot
  {
    slug: "le-radar",
    chapter: "ultrason",
    title: "Le radar",
    difficulty: "easy",
    skills: ["ultrason", "ecran", "pour-toujours"],
    minutes: 20,
    materials: ["Un mètre ou une règle", "Un gros livre"],
    story:
      "Le robot a des yeux… qui mesurent ! Son capteur ultrason envoie un petit cri qu'on n'entend pas et écoute l'écho, comme une chauve-souris. Tonton Toto veut savoir si le robot mesure vraiment bien les distances.",
    objective:
      "Programme le robot pour qu'il affiche sans arrêt, sur son écran, la distance de l'objet devant lui.",
    constraints: [
      "La distance se met à jour toute seule quand on bouge un livre devant le robot.",
      "Vérifie avec un mètre : pose le livre à 10 cm, à 30 cm puis à 50 cm.",
    ],
    success_criteria: [
      "Le nombre change quand on approche ou qu'on éloigne le livre.",
      "À 10, 30 et 50 cm, le robot affiche à peu près la bonne distance.",
      "Dans ton message, tu dis ce que le robot affiche quand il n'y a rien devant lui.",
    ],
    hint1:
      "Le bloc qui mesure la distance est rond : il donne un nombre, et on peut le glisser dans un bloc d'affichage. Et pour que l'écran se mette à jour tout le temps ?",
    hint2:
      "Dans « pour toujours » : « effacer l'écran », « afficher le texte bonjour » avec le bloc « capteur ultrason 1 : distance jusqu'à l'objet (cm) » glissé à la place de bonjour, puis « attendre 0.2 secs ».",
    tonton_note:
      "Sans « attendre », l'écran clignote trop vite pour être lu. Quand il ne voit rien (plus de 3 mètres), le capteur répond 300. Bonus : tester un coussin ou une peluche : les objets mous renvoient mal le son, le robot les voit mal.",
  },
  {
    slug: "stop-avant-le-mur",
    chapter: "ultrason",
    title: "Stop avant le mur !",
    difficulty: "tricky",
    skills: ["ultrason", "attendre", "comparaison", "deplacement"],
    minutes: 30,
    materials: ["Une grosse boîte en carton ou des livres empilés (le mur)"],
    story:
      "Le robot de Tonton Toto roule toujours la tête dans les nuages, et BOUM, il se cogne partout ! Il doit apprendre à regarder devant lui et à freiner tout seul avant le mur, où que soit le mur.",
    objective:
      "Programme le robot pour qu'il roule tout droit et s'arrête tout seul à environ 15 cm du mur, quelle que soit la distance de départ.",
    constraints: [
      "Interdit de donner un nombre de centimètres pour avancer : c'est le capteur qui décide quand s'arrêter.",
      "Teste avec le mur à 3 distances différentes, par exemple 50 cm, 1 m et 2 m.",
    ],
    success_criteria: [
      "Le robot ne touche jamais le mur.",
      "Il s'arrête à peu près à 15 cm du mur, à chaque essai.",
      "Ça marche pour les 3 distances de départ.",
    ],
    hint1:
      "Le robot doit avancer sans s'arrêter… jusqu'à ce que le mur soit proche. Cherche dans Contrôle un bloc qui attend qu'une condition soit vraie, et dans Opérateurs un bloc qui compare deux nombres.",
    hint2:
      "« avancer à 50 tr/min » (celui qui roule sans fin), puis « attendre jusqu'à » avec, dedans, « capteur ultrason 1 : distance jusqu'à l'objet (cm) » « < » 15, puis « arrêter le moteur encodeur tout ».",
    tonton_note:
      "Le piège classique : « avancer 100 cm jusqu'à la fin » bloque le programme, le robot ne regarde pas son capteur pendant qu'il roule. Il faut le bloc qui roule sans fin, puis attendre. S'il s'arrête trop tard, il roule trop vite : fais-lui essayer 30 tr/min. Bonus : il recule de 10 cm et fait demi-tour.",
  },
  {
    slug: "le-gardien-du-gateau",
    chapter: "ultrason",
    title: "Le gardien du gâteau",
    difficulty: "tricky",
    skills: ["condition", "ultrason", "pour-toujours", "led", "son"],
    minutes: 30,
    materials: ["Un gâteau… ou une boîte qui fait semblant d'en être un"],
    story:
      "Tonton Toto a fait un gâteau au chocolat pour le goûter, mais quelqu'un en mange en cachette ! Le robot monte la garde devant le gâteau : si une main s'approche, il donne l'alarme.",
    objective:
      "Programme le robot pour qu'il surveille sans arrêt devant lui : lumières vertes quand tout va bien, lumières rouges et alarme quand quelque chose approche à moins de 20 cm.",
    constraints: [
      "Le robot ne bouge pas : il surveille.",
      "La surveillance ne s'arrête jamais, tant qu'on n'éteint pas le robot.",
    ],
    success_criteria: [
      "Quand rien n'est proche, les lumières sont vertes et il n'y a pas de bruit.",
      "Quand une main passe à moins de 20 cm, les lumières deviennent rouges et l'alarme sonne.",
      "Quand la main repart, tout redevient vert tout seul.",
    ],
    hint1:
      "Le robot doit choisir entre deux choses : SI quelque chose est proche, ALORS alarme, SINON tout va bien. Et il doit se poser la question encore et encore.",
    hint2:
      "Dans « pour toujours », mets « si alors sinon ». Comme condition : « capteur ultrason 1 : distance jusqu'à l'objet (cm) » « < » 20. Dans le si : « mettre la LED tous en rouge » et « jouer la fréquence 700 Hz pendant 0.2 secondes ». Dans le sinon : « mettre la LED tous en vert ».",
    tonton_note:
      "Première condition « si … sinon » : demande-lui de dire la règle à voix haute avant de programmer, puis essaie de voler le gâteau ! Bonus : l'écran affiche \"Pas touche !\" pendant l'alarme.",
  },
  {
    slug: "l-explorateur",
    chapter: "ultrason",
    title: "L'explorateur qui ne se cogne jamais",
    difficulty: "tricky",
    skills: ["condition", "ultrason", "pour-toujours", "deplacement"],
    minutes: 35,
    materials: ["Des boîtes en carton et des livres pour faire une arène"],
    story:
      "Le robot veut explorer toute la maison de Tonton Toto. Mais attention, il y a des meubles partout ! Un vrai explorateur ne se cogne jamais : quand il voit un obstacle, il change de direction.",
    objective:
      "Programme le robot pour qu'il se promène tout seul pendant 1 minute, en tournant chaque fois qu'un obstacle est à moins de 20 cm.",
    constraints: [
      "Construis une arène avec des boîtes et des livres (pas de coussins : le capteur les voit mal).",
      "Pendant la minute, personne ne touche le robot.",
    ],
    success_criteria: [
      "Le robot roule pendant au moins 1 minute sans se cogner.",
      "Il tourne quand il arrive près d'un obstacle, puis repart.",
      "Il ne reste jamais coincé plus de 5 secondes.",
    ],
    hint1:
      "C'est presque le gardien du gâteau, mais en roulant : SI un obstacle est proche, ALORS je tourne, SINON j'avance. Et ça, pour toujours.",
    hint2:
      "Dans « pour toujours », un « si alors sinon » avec « capteur ultrason 1 : distance jusqu'à l'objet (cm) » « < » 20. Dans le si : « tourner à droite 90 ° jusqu'à la fin ». Dans le sinon : « avancer à 50 tr/min ».",
    tonton_note:
      "S'il reste coincé dans un coin, il peut d'abord reculer un peu (« reculer à 50 tr/min pendant 1 secondes ») avant de tourner. Le capteur ne voit que droit devant : un pied de chaise fin ou un obstacle très bas lui échappe. Bonus : tourner à gauche ou à droite au hasard avec « choisir au hasard entre 1 et 2 ».",
  },
  {
    slug: "le-robot-chien",
    chapter: "ultrason",
    title: "Le robot chien",
    difficulty: "expert",
    skills: ["condition", "ultrason", "comparaison", "deplacement"],
    minutes: 40,
    materials: ["Un grand livre ou un carton à tenir dans les mains"],
    story:
      "Le robot rêve d'être un chien ! Un bon chien suit son maître partout, sans lui marcher sur les pieds : quand le maître s'éloigne, il le suit, quand le maître s'approche, il recule, et sinon, il attend sagement.",
    objective:
      "Programme le robot pour qu'il suive un livre que tu tiens devant lui, en restant toujours à environ 20 cm.",
    constraints: [
      "Tiens un grand livre bien droit devant le capteur, à la hauteur des yeux du robot.",
      "Il y a 3 cas à programmer : trop loin, trop près, ou à la bonne distance.",
    ],
    success_criteria: [
      "Quand tu éloignes le livre, le robot avance pour le suivre.",
      "Quand tu rapproches le livre, le robot recule.",
      "Quand tu ne bouges plus, le robot s'arrête à environ 20 cm.",
    ],
    hint1:
      "Il y a 3 cas : plus de 25 cm (trop loin), moins de 15 cm (trop près), et entre les deux (parfait). Avec un « si … alors » à l'intérieur d'un autre, tu peux faire 3 cas !",
    hint2:
      "Dans « pour toujours » : « si alors sinon » avec la distance « > » 25, alors « avancer à 50 tr/min ». Dans le sinon, un deuxième « si alors sinon » avec la distance « < » 15, alors « reculer à 50 tr/min », et sinon « arrêter le moteur encodeur tout ».",
    tonton_note:
      "Première fois qu'il met un « si » dans un « si » : dessine avec lui les 3 cas sur papier avant de programmer. Si le robot tremble devant le livre, l'écart entre 15 et 25 est trop petit. Bonus : un petit bip joyeux (il remue la queue) quand il est à la bonne distance.",
  },

  // -------------------------------------------------------------------
  // Chapitre 5 : Lignes et couleurs
  {
    slug: "le-passage-pieton",
    chapter: "lignes-couleurs",
    title: "Le passage piéton",
    difficulty: "tricky",
    skills: ["ligne", "attendre", "deplacement"],
    minutes: 30,
    materials: [
      "Du scotch noir (ou de l'adhésif d'électricien) d'environ 2 cm de large",
      "Un sol clair",
    ],
    story:
      "Le robot passe son permis de conduire ! Pour réussir l'examen, il doit s'arrêter tout seul au passage piéton, regarder à gauche, puis à droite, et seulement ensuite traverser.",
    objective:
      "Programme le robot pour qu'il roule, s'arrête tout seul sur une ligne noire, regarde à gauche et à droite, puis reparte.",
    constraints: [
      "Colle une bande de scotch noir en travers du chemin, à au moins 50 cm du départ.",
      "C'est le capteur de couleurs sous le robot qui trouve la ligne, pas un nombre de centimètres.",
    ],
    success_criteria: [
      "Le robot s'arrête sur la ligne noire (ou juste après).",
      "Il tourne un peu à gauche, puis à droite, comme s'il regardait.",
      "Il repart tout droit et traverse.",
    ],
    hint1:
      "Tu te souviens comment le robot s'arrêtait avant le mur ? C'est pareil, mais cette fois avec le capteur quad RGB, qui regarde le sol sous le robot.",
    hint2:
      "« avancer à 30 tr/min », puis « attendre jusqu'à » avec « capteur quad RGB 1 sonde (1) R2 détecte ligne ? », puis « arrêter le moteur encodeur tout ». Pour regarder : « tourner à gauche 45 ° jusqu'à la fin », puis à droite de 90 °, puis à gauche de 45 °.",
    tonton_note:
      "Si le robot ne voit pas la ligne, apprends-la au capteur : appui double sur le bouton du capteur quad RGB, puis balance le robot au-dessus de la ligne pendant 2 ou 3 secondes. Il faut rouler doucement (30 tr/min) : trop vite, il la dépasse. Bonus : une deuxième ligne plus loin, où il s'arrête pour de bon avec un klaxon.",
  },
  {
    slug: "le-detective-des-couleurs",
    chapter: "lignes-couleurs",
    title: "Le détective des couleurs",
    difficulty: "tricky",
    skills: ["couleurs", "condition", "pour-toujours", "led"],
    minutes: 30,
    materials: ["Des feuilles de couleur : rouge, verte et bleue"],
    story:
      "Le perroquet de Tonton Toto a mélangé toutes les feuilles de couleur de la maison ! Le robot détective va l'aider à les trier : il regarde la feuille sous lui, et ses lumières prennent la même couleur.",
    objective:
      "Programme le robot pour que ses lumières prennent la couleur de la feuille posée sous lui : rouge, vert ou bleu.",
    constraints: [
      "Tu poses le robot sur chaque feuille à la main : il n'a pas besoin de rouler.",
      "Les lumières changent dès qu'on le pose sur une autre feuille, sans relancer le programme.",
    ],
    success_criteria: [
      "Sur la feuille rouge, les lumières deviennent rouges.",
      "Sur la verte, elles deviennent vertes, et sur la bleue, bleues.",
      "Sur le sol, les lumières s'éteignent.",
    ],
    hint1:
      "Le capteur quad RGB reconnaît les couleurs, pas seulement les lignes. Il faut lui poser une question par couleur : est-ce que tu vois du rouge ? du vert ? du bleu ?",
    hint2:
      "Dans « pour toujours », mets « si alors sinon » avec « capteur quad RGB 1 sonde (1) R2 détecte rouge ? » (choisis rouge dans le menu) et « mettre la LED tous en rouge ». Dans le sinon, recommence avec le vert, puis le bleu, et tout à la fin « éteindre la LED tous ».",
    tonton_note:
      "Les couleurs vives et mates marchent le mieux (papier de couleur, pas brillant). Si une couleur n'est pas reconnue, le capteur est peut-être trop loin de la feuille (il doit être à 1 cm environ). Bonus : il écrit aussi le nom de la couleur sur l'écran.",
  },
  {
    slug: "la-route-des-couleurs",
    chapter: "lignes-couleurs",
    title: "La route des couleurs",
    difficulty: "expert",
    skills: ["couleurs", "condition", "deplacement", "pour-toujours"],
    minutes: 40,
    materials: [
      "Des feuilles de couleur : rouge, verte et bleue",
      "Du scotch pour les coller au sol",
    ],
    story:
      "Tonton Toto a inventé un code secret pour les robots : rouge veut dire stop, vert veut dire c'est la fête, bleu veut dire demi-tour. Le robot doit traverser le couloir en obéissant au code des couleurs.",
    objective:
      "Programme le robot pour qu'il roule et obéisse aux couleurs du sol : rouge = s'arrêter 3 secondes, vert = faire un tour complet sur lui-même, bleu = faire demi-tour.",
    constraints: [
      "Scotche au moins une feuille de chaque couleur sur le chemin du robot.",
      "Quand il n'est sur aucune couleur, le robot roule tout droit.",
    ],
    success_criteria: [
      "Sur le rouge, le robot s'arrête environ 3 secondes, puis repart.",
      "Sur le vert, il fait un tour complet, puis repart.",
      "Sur le bleu, il fait demi-tour et repart dans l'autre sens.",
    ],
    hint1:
      "Fais d'abord une liste : quelle couleur, quelle action ? Puis teste une seule couleur à la fois. Attention : après son action, le robot est encore sur la feuille… il faut l'aider à en sortir !",
    hint2:
      "Dans « pour toujours », un « si alors sinon » par couleur, chacun dans le sinon du précédent. Rouge : « arrêter le moteur encodeur tout » puis « attendre 3 secs ». Vert : « tourner à droite 360 ° jusqu'à la fin ». Bleu : « tourner à droite 180 ° jusqu'à la fin ». Après chaque action, « avancer 20 cm jusqu'à la fin » pour sortir de la feuille. Dans le dernier sinon : « avancer à 50 tr/min ».",
    tonton_note:
      "La plus longue mission du chapitre : fais-la en deux fois si besoin (d'abord le rouge seul). Sortir de la feuille est le vrai piège : sinon le robot recommence son action à l'infini. Bonus : une couleur de plus, avec une action inventée par lui.",
  },
  {
    slug: "le-petit-train",
    chapter: "lignes-couleurs",
    title: "Le petit train",
    difficulty: "expert",
    skills: ["ligne", "condition", "comparaison", "pour-toujours"],
    minutes: 45,
    materials: [
      "3 à 4 mètres de scotch noir d'environ 2 cm de large",
      "Un sol clair et lisse",
    ],
    story:
      "Tonton Toto a construit un circuit de train dans le salon, avec du scotch noir. Le robot veut devenir une locomotive ! Il doit suivre les rails tout seul, même dans les virages, sans jamais dérailler.",
    objective:
      "Programme le robot pour qu'il suive une ligne noire qui fait une grande boucle, pendant au moins un tour complet.",
    constraints: [
      "Le circuit est une grande boucle de scotch noir avec des virages doux (pas d'angle droit).",
      "Le robot tourne tout seul grâce au capteur quad RGB.",
    ],
    success_criteria: [
      "Le robot fait au moins un tour complet sans sortir des rails.",
      "Il corrige sa direction tout seul dans les virages.",
      "Il ne s'arrête pas en route.",
    ],
    hint1:
      "Regarde les deux sondes du milieu, L1 (à gauche) et R1 (à droite). Si seule la sonde de gauche voit la ligne, le robot doit aller à gauche. Si seule celle de droite la voit, à droite. Sinon, tout droit !",
    hint2:
      "Dans « pour toujours » : « si alors sinon » avec « capteur quad RGB 1 sonde (3) L1 détecte ligne ? » « et » « pas » « capteur quad RGB 1 sonde (2) R1 détecte ligne ? », alors « tourner à gauche à 30 tr/min ». Dans le sinon, la même chose dans l'autre sens pour tourner à droite. Et dans le dernier sinon : « avancer à 30 tr/min ».",
    tonton_note:
      "Le suivi de ligne, c'est LE grand classique des robots. Commence par une ligne droite, puis un grand rond. S'il zigzague trop, baisse la vitesse ; s'il sort dans les virages, ils sont trop serrés. Pour aller plus loin : « capteur quad RGB 1 écart mesuré (-100~100) » dit de combien le robot est décalé. Bonus : une gare (feuille rouge) où le train s'arrête 3 secondes.",
  },

  // -------------------------------------------------------------------
  // Chapitre 6 : Le robot malin
  {
    slug: "le-robot-qui-a-peur-du-noir",
    chapter: "robot-malin",
    title: "Le robot qui a peur du noir",
    difficulty: "tricky",
    skills: ["lumiere", "condition", "pour-toujours", "led"],
    minutes: 30,
    materials: ["Une lampe de poche", "Un torchon pour couvrir le robot"],
    story:
      "Le robot de Tonton Toto a un secret : il a peur du noir ! Quand la lumière s'éteint, il allume vite toutes ses lumières et appelle à l'aide. Quand la lumière revient, il est tout content.",
    objective:
      "Programme le robot pour qu'il allume ses lumières et fasse un bruit quand il fait sombre, et qu'il les éteigne quand il fait clair.",
    constraints: [
      "Mesure d'abord la lumière : affiche-la sur l'écran dans le clair, puis dans le noir, pour choisir ton nombre.",
      "Pour faire le noir : éteins la lumière de la pièce, ou couvre le robot avec un torchon.",
    ],
    success_criteria: [
      "Dans le noir, les lumières du robot s'allument et il fait un bruit.",
      "Quand la lumière revient, ses lumières s'éteignent et le bruit s'arrête.",
      "Dans ton message, tu dis quel nombre tu as choisi, et pourquoi.",
    ],
    hint1:
      "Le CyberPi a un capteur de lumière qui donne un nombre, de 0 (tout noir) à 100 (très clair). Commence par afficher ce nombre sur l'écran, comme pour le radar.",
    hint2:
      "Dans « pour toujours » : « si alors sinon » avec « intensité de la lumière ambiante » « < » 10 (ou le nombre que tu as trouvé). Dans le si : « mettre la LED tous en blanc » et « jouer la note 72 pendant 0.25 temps ». Dans le sinon : « éteindre la LED tous ».",
    tonton_note:
      "La lumière de la pièce change selon l'heure : c'est pour ça qu'il faut mesurer avant de choisir le nombre. Attention, les LED du robot éclairent un peu son propre capteur ! Bonus : avec la lampe de poche, plus il fait clair, plus le son est grave.",
  },
  {
    slug: "le-de-magique",
    chapter: "robot-malin",
    title: "Le dé magique",
    difficulty: "tricky",
    skills: ["variable", "hasard", "repeter", "ecran"],
    minutes: 30,
    materials: ["Un jeu de société avec un dé, pour jouer après !"],
    story:
      "Tonton Toto a perdu le dé des petits chevaux ! Le robot propose de le remplacer : quand on appuie sur son bouton A, il tire un nombre au hasard de 1 à 6, l'affiche, et le montre aussi en clignotant.",
    objective:
      "Programme le robot pour qu'il tire un nombre au hasard de 1 à 6 quand on appuie sur A, l'affiche sur l'écran, puis clignote autant de fois que ce nombre.",
    constraints: [
      "Crée une variable appelée dé pour garder le nombre tiré.",
      "On peut relancer le dé autant de fois qu'on veut.",
    ],
    success_criteria: [
      "Chaque appui sur A affiche un nombre entre 1 et 6.",
      "Le nombre change d'un lancer à l'autre.",
      "Les lumières clignotent exactement autant de fois que le nombre affiché.",
    ],
    hint1:
      "Si tu tires un nombre au hasard pour l'écran, puis un autre pour les lumières, ils ne seront pas pareils ! Il faut ranger le nombre dans une boîte avec une étiquette : c'est ça, une variable.",
    hint2:
      "Dans Variables, clique sur « Créer une variable » et appelle-la dé. Puis : « définir dé à 0 » avec « choisir au hasard entre 1 et 6 » à la place du 0, « effacer l'écran », « afficher le texte bonjour » avec la variable dé à la place de bonjour, et « répéter 10 » avec la variable dé à la place du 10.",
    tonton_note:
      "Une variable, c'est une boîte avec une étiquette, où le robot range un nombre pour s'en resservir. Le piège : utiliser deux fois « choisir au hasard » au lieu de la variable. Bonus : lancer le dé en secouant le robot, avec « force de secousse ».",
  },
  {
    slug: "le-compteur-d-applaudissements",
    chapter: "robot-malin",
    title: "Le compteur d'applaudissements",
    difficulty: "expert",
    skills: ["micro", "variable", "attendre", "comparaison"],
    minutes: 40,
    materials: [],
    story:
      "Le robot fait un spectacle et veut savoir s'il a du succès ! Il compte les applaudissements du public : à chaque clap, il gagne un point. Au bout de 5 claps, il salue le public avec une petite danse.",
    objective:
      "Programme le robot pour qu'il compte les claps de mains, affiche le score, et fasse une danse quand il arrive à 5.",
    constraints: [
      "Utilise une variable score qui commence à 0.",
      "Un clap = 1 point, même si le bruit dure un peu.",
    ],
    success_criteria: [
      "Le score augmente de 1 à chaque clap.",
      "L'écran montre le nouveau score à chaque fois.",
      "Au 5e clap, le robot danse, puis le score repart à 0.",
    ],
    hint1:
      "Le micro donne le « volume sonore » : un nombre plus grand quand il y a du bruit. Pour compter UN clap : attendre que ce soit bruyant, compter, puis attendre que ce soit redevenu calme.",
    hint2:
      "« définir score à 0 », puis « pour toujours » avec : « attendre jusqu'à » « volume sonore » « > » 50, « ajouter 1 à score », afficher le score, puis « attendre jusqu'à » « volume sonore » « < » 20. Pour la danse : « si alors » avec la variable score « = » 5.",
    tonton_note:
      "Les nombres 50 et 20 dépendent de la pièce : fais-lui d'abord afficher le « volume sonore » pour voir ce que donne un clap. Sans le deuxième « attendre jusqu'à », un seul clap compte 10 points ! Bonus : une couleur de lumière différente pour chaque score.",
  },
  {
    slug: "le-jeu-des-reflexes",
    chapter: "robot-malin",
    title: "Le jeu des réflexes",
    difficulty: "expert",
    skills: ["minuterie", "hasard", "attendre", "evenements"],
    minutes: 40,
    materials: [],
    story:
      "Tonton Toto prétend qu'il est le plus rapide de la famille. Prouve-lui le contraire avec un jeu de réflexes ! Le robot attend un moment au hasard puis s'allume en vert : il faut appuyer sur A le plus vite possible.",
    objective:
      "Programme un jeu : après une attente au hasard, les lumières deviennent vertes, et le robot mesure et affiche le temps qu'il a fallu pour appuyer sur A.",
    constraints: [
      "L'attente avant le vert dure entre 2 et 5 secondes, au hasard, pour qu'on ne puisse pas deviner.",
      "Le bouton B lance une nouvelle partie.",
    ],
    success_criteria: [
      "Le vert arrive à des moments différents à chaque partie.",
      "Le robot affiche le temps de réaction juste après l'appui sur A.",
      "Dans ton message, tu donnes ton meilleur temps… et celui de Tonton !",
    ],
    hint1:
      "Le CyberPi a un chronomètre, la « minuterie (s) ». Il faut le remettre à zéro au moment où le vert s'allume, et le lire au moment où on appuie.",
    hint2:
      "Sous « lorsque le bouton B est pressé » : « attendre 1 secs » avec « choisir au hasard entre 2 et 5 » à la place du 1, « mettre la LED tous en vert », « réinitialiser le chronomètre », « attendre jusqu'à » « bouton A pressé ? », puis « afficher le texte bonjour » avec « minuterie (s) » à la place de bonjour.",
    tonton_note:
      "La minuterie compte en secondes, avec des virgules : 0,35 s, c'est très rapide ! Bonus : afficher \"Trop tôt !\" si on appuie avant le vert, et garder le record dans une variable.",
  },
  {
    slug: "ta-mission-a-toi",
    chapter: "robot-malin",
    title: "Ta mission à toi",
    difficulty: "expert",
    skills: ["condition", "pour-toujours", "sequence"],
    minutes: 60,
    materials: ["Tout ce qu'il veut dans la maison"],
    story:
      "Tu as tellement progressé que c'est à ton tour d'inventer une mission… pour Tonton Toto ! Tu choisis l'histoire, le défi et les règles, puis tu programmes la solution pour prouver que c'est possible.",
    objective:
      "Invente une mission pour le robot avec une histoire, un objectif et 2 critères de réussite, puis programme-la et filme le résultat.",
    constraints: [
      "Ta mission utilise au moins un capteur : ultrason, couleurs, lumière ou micro.",
      "Écris ta mission dans ton message : l'histoire, l'objectif et les critères.",
    ],
    success_criteria: [
      "La mission a une histoire, un objectif et au moins 2 critères de réussite.",
      "Sur la vidéo, le robot réussit ta mission.",
      "Tonton Toto peut la refaire en suivant tes explications.",
    ],
    hint1:
      "Repense à tes missions préférées : qu'est-ce qui t'a le plus amusé ? Tu peux mélanger deux idées, comme le gardien du gâteau et la route des couleurs.",
    hint2:
      "Commence petit : une seule règle, avec « pour toujours » et « si alors sinon ». Quand elle marche, ajoute une deuxième règle. Les grands programmes sont faits de petits morceaux qui marchent.",
    tonton_note:
      "La mission finale : il devient le maître du jeu. Fais vraiment sa mission, et envoie-lui une vidéo de toi qui essaies ! Tu peux ensuite l'ajouter dans l'appli comme une vraie mission.",
  },
];
