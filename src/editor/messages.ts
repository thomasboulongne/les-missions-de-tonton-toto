/**
 * mBlock's French for Scratch's own blocks, where it differs from Scratch's
 * French: « pour toujours », not « répéter indéfiniment ». Blockly message
 * keys; %1, %2 are the slots. Copied from ide.mblock.cc in French,
 * December 2026.
 */
export const MBLOCK_MESSAGES: Readonly<Record<string, string>> = {
  CONTROL_WAIT: "attendre %1 secs",
  CONTROL_REPEAT: "répéter %1",
  CONTROL_FOREVER: "pour toujours",
  CONTROL_IF: "si %1 alors",
  CONTROL_ELSE: "sinon",
  CONTROL_WAITUNTIL: "attendre jusqu’à %1",
  CONTROL_REPEATUNTIL: "répéter jusqu’à %1",
  CONTROL_STOP: "arrêt",
  CONTROL_STOP_ALL: "tout",
  CONTROL_STOP_THIS: "ce programme",
  CONTROL_STOP_OTHER: "autres programmes de l'objet",
  EVENT_WHENBROADCASTRECEIVED: "lorsque je reçois %1",
  EVENT_BROADCAST: "diffuser %1",
  OPERATORS_RANDOM: "choisir au hasard entre %1 et %2",
  OPERATORS_GT: "%1 > %2",
  OPERATORS_LT: "%1 < %2",
  OPERATORS_EQUALS: "%1 = %2",
  OPERATORS_AND: "%1 et %2",
  OPERATORS_OR: "%1 ou %2",
  OPERATORS_NOT: "pas %1",
  DATA_SETVARIABLETO: "définir %1 à %2",
  DATA_CHANGEVARIABLEBY: "ajouter %2 à %1",
  DATA_SHOWVARIABLE: "montrer la variable %1",
  DATA_HIDEVARIABLE: "cacher la variable %1",
  NEW_VARIABLE: "Créer une variable",
  DEFAULT_BROADCAST_MESSAGE_NAME: "message",
};

/** mBlock's own loop, Python's `while`: « pendant la répétition de ». */
export const IF_REPEAT_MESSAGE = "pendant la répétition de %1";
