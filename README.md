# Les missions de Tonton Toto 🤖

Une application web "Mission Control" pour un jeu de programmation mBot2 destiné aux enfants de 8 ans et plus.

## Fonctionnalités

- **Page d'accueil** : Affiche la mission en cours avec histoire, objectif, contraintes et critères de réussite
- **Indices progressifs** : Deux indices cachés que l'enfant peut révéler progressivement ; Tonton Toto voit combien il en a ouvert avant d'envoyer sa mission
- **Progression et autocollants** : sur l'accueil, « Mission 3 sur 5 » avec un autocollant par mission réussie ; chaque validation fait gagner un autocollant, que l'enfant retrouve dans sa collection aux archives
- **Atelier** : les blocs mBlock du mBot2 en français et le Python qu'ils donnent ; ouvert depuis la mission (« Programmer ma mission »), il garde un programme par mission sur l'appareil. « Envoyer » met le programme dans le robot par Bluetooth, comme le mode « Téléverser » de mBlock : dans les apps, ou dans Chrome sur ordinateur et Android
- **Soumission de mission** : Formulaire pour décrire comment s'est passée la mission ; le programme de l'atelier part avec elle, à la place de la capture d'écran
- **Feedback en temps réel** : Carte de feedback quand Tonton Toto approuve ou demande des ajustements
- **Notifications push dans les deux sens** : l'enfant est prévenu quand sa mission est revue ou qu'une nouvelle mission l'attend, et Tonton Toto est prévenu quand une mission lui est envoyée (même si l'app est fermée)
- **Archives** : les missions déjà atteintes avec leurs soumissions (vidéo, programme et capture affichés dans la page) et leurs statuts ; les suivantes restent une surprise
- **Ordre des missions et brouillons** : Tonton Toto range les prochaines missions avec des flèches (l'enfant les fait dans cet ordre) et peut préparer une mission en brouillon, invisible pour l'enfant jusqu'à ce qu'il la publie
- **Administration** : création de missions, soumissions à valider en premier, review avec les blocs du programme envoyé (en grand ou en Python), « Approuver » / « À retravailler » + message personnalisé, et pour chaque action la confirmation que l'enfant a été prévenu (ou l'erreur)
- **Idées de missions** : à la création d'une mission, 26 missions prêtes en 6 chapitres avec la prochaine étape conseillée, ou une mission inventée par l'IA d'après ce que l'enfant a déjà réussi ; l'idée choisie remplit le formulaire, à relire avant de créer la mission (voir [Idées de missions](#idées-de-missions))
- **Apps Android et iPhone** : le même site dans une app, avec les notifications natives et l'appareil photo (voir [docs/applications-mobiles.md](docs/applications-mobiles.md))

## Stack technique

- React (Vite) + TypeScript
- React Router v7
- Radix UI + Radix Themes
- CSS Modules
- Netlify Functions
- Neon (PostgreSQL serverless)
- Capacitor (apps Android et iOS)

## Développement local

```bash
# Installation des dépendances
npm install

# Lancer le serveur de développement
npm run dev

# Lancer avec Netlify CLI (pour tester les fonctions)
npx netlify dev
```

## Configuration de la base de données

1. Créer une base de données Neon sur [neon.tech](https://neon.tech)
2. Copier la connection string dans les variables d'environnement Netlify (`DATABASE_URL`). Avec Netlify DB, la variable `NETLIFY_DATABASE_URL` qu'il crée suffit.
3. Exécuter le script SQL dans `db/schema.sql` pour créer les tables

Une base créée avec une ancienne version du script reçoit les nouvelles colonnes toute seule au premier appel des fonctions (`netlify/lib/schema.ts` pour l'ordre et les brouillons des missions, le nombre d'indices et le programme des soumissions, `netlify/lib/push.ts` pour le rôle des appareils). Les missions existantes gardent l'ordre dans lequel elles ont été créées.

## Accès et mots de passe

Par défaut, il n'y a ni code ni mot de passe : toute personne qui a le lien du site peut voir les missions et utiliser `/admin`. Pour protéger le site, ajouter l'une des variables suivantes ou les deux dans les variables d'environnement Netlify (Site configuration > Environment variables), puis redéployer :

- `ADMIN_PASSWORD` (optionnel) : le mot de passe de Tonton Toto pour `/admin` (créer et modifier les missions, valider les soumissions). Sans cette variable, l'administration est aussi ouverte que le côté enfant.
- `FAMILY_CODE` (optionnel) : le code secret que l'enfant tape une fois sur sa tablette. Il protège les missions, les soumissions, les photos et les vidéos. Les majuscules et les espaces autour sont ignorés. Choisir au moins 6 caractères. Sans cette variable, le côté enfant est ouvert à toute personne qui a le lien.
- `SESSION_SECRET` (optionnel) : clé qui signe les cookies de connexion. Si elle est absente, une clé aléatoire est générée une fois et gardée dans Netlify Blobs.

Changer `ADMIN_PASSWORD` ou `FAMILY_CODE` déconnecte tous les appareils qui utilisaient l'ancienne valeur. Après 10 essais ratés en 15 minutes, une adresse IP doit attendre avant de réessayer.

Avec ou sans codes, le site demande aux moteurs de recherche de ne pas l'indexer (en-tête `X-Robots-Tag: noindex` et balise `<meta name="robots">`), photos et vidéos comprises.

## Photos et vidéos

Les fonctions Netlify acceptent au plus ~4,5 Mo par requête et renvoient au plus 6 Mo. Pour que les vidéos de téléphone passent :

- les grosses photos sont réduites dans le navigateur (2000 px max) avant l'envoi, puis converties en WebP par le serveur (avec l'orientation de l'appareil photo) ;
- les vidéos (jusqu'à 200 Mo) sont envoyées par morceaux de 4 Mo, 3 à la fois, avec nouvel essai en cas d'échec, et stockées en morceaux dans Netlify Blobs ;
- les vidéos sont relues par plages d'octets (`Range`), comme le demandent les lecteurs vidéo (Safari sur iPhone/iPad n'affiche pas une vidéo sans cela).

Le bouton « Envoyer ! » reste désactivé tant qu'un envoi est en cours.

Les photos redimensionnées n'existent qu'en quelques largeurs (de 160 à 1920 px, la taille demandée est arrondie au-dessus), et seules les copies que l'app demande elle-même sont gardées en cache : quelques dizaines par photo au plus, quoi qu'on demande à `/images`.

## Idées de missions

L'onglet « Nouvelle mission » de `/admin` propose deux sources d'idées. Elles remplissent le formulaire sans rien enregistrer : Tonton Toto relit, change ce qu'il veut, ajoute une image s'il le souhaite, puis crée la mission (en brouillon ou non).

- **📚 Missions prêtes** (gratuit, sans IA) : 26 missions en 6 chapitres, du premier programme aux capteurs et aux variables (`src/missions/library.ts`), avec pour chacune le matériel et une note pour Tonton Toto. La prochaine étape conseillée est la première mission du parcours qui n'est pas déjà dans l'appli (même titre).
- **✨ Inventer avec l'IA** : Claude invente la mission suivante d'après les missions déjà données, le souhait de Tonton Toto (thème, difficulté, chapitre) et les mêmes règles que les missions prêtes. Les blocs mBlock qu'elle cite et qui ne sont pas dans la liste des blocs connus sont signalés, à vérifier dans mBlock avant de donner la mission.

Les règles d'écriture, la progression, ce que le robot sait faire, les pièges qui rendent une mission impossible et le nom exact des blocs mBlock en français sont dans `src/missions/` (`guide.ts`, `blocks.ts`). Les tests (`src/missions/library.test.ts`) vérifient que chaque mission prête les respecte.

Ce qui est envoyé à l'IA : le titre, la difficulté et l'état de chaque mission (réussie, à retravailler…), le nombre d'indices ouverts et ce que l'enfant a écrit dans « Qu'est-ce qui a été difficile ? » (300 caractères au plus), et le souhait de Tonton Toto. Ni photo, ni vidéo, ni prénom.

L'IA tourne dans une fonction d'arrière-plan (`mission-ideas-background`) ; une mission arrive en général en moins d'une minute. Le coût de chaque mission et la dépense du mois s'affichent sous le bouton. Variables d'environnement, toutes optionnelles :

- `ANTHROPIC_API_KEY` : une clé de la [Claude Console](https://platform.claude.com), facturée par Anthropic. Sans elle, sur un plan Netlify à crédits (Free, Personal, Pro), [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/) fournit l'accès tout seul et facture en crédits Netlify (180 crédits par dollar), si les fonctions IA de l'équipe sont activées (Team settings > AI enablement). Sinon, l'admin explique comment brancher l'IA. Redéployer après avoir changé l'un ou l'autre.
- `MISSION_AI_MONTHLY_BUDGET_USD` : la dépense maximale par mois, en dollars ; `0` coupe l'IA. Par défaut 0,50 $ avec Netlify AI Gateway (90 crédits, soit quelques missions) et 1 $ avec sa propre clé. Les crédits Netlify paient aussi les déploiements de production (15 crédits chacun, 300 crédits par mois sur le plan gratuit), et quand ils sont épuisés, Netlify met en pause tous les sites de l'équipe jusqu'au mois suivant.
- `MISSION_AI_MODEL` (par défaut `claude-opus-5-5`) et `MISSION_AI_EFFORT` (`low`, `medium` par défaut, `high`, `xhigh`, `max` : plus d'effort, c'est une mission plus réfléchie mais plus chère).

Sans `ADMIN_PASSWORD`, toute personne qui a le lien du site peut utiliser l'IA et dépenser ce budget.

## Configuration des notifications push

Qui reçoit quoi :

| Événement                                   | Prévenu        | Ouvre     |
| ------------------------------------------- | -------------- | --------- |
| L'enfant envoie une mission                 | Tonton Toto    | `/admin`  |
| Mission validée ou « à retravailler »       | l'enfant       | `/`       |
| Nouveau message sur une mission déjà revue  | l'enfant       | `/`       |
| Nouvelle mission ou brouillon publié (si c'est la mission en cours et que la case est cochée) | l'enfant | `/` |

Le site les envoie par Web Push. Les apps Android et iPhone passent par Google (Firebase) et Apple (APNs), avec leurs propres réglages : voir [docs/applications-mobiles.md](docs/applications-mobiles.md).

Chaque appareil reçoit les notifications de la personne qui les a activées : le bouton de la page admin l'inscrit pour celles de Tonton Toto, ceux du côté enfant pour celles de l'enfant. L'appareil s'en souvient, sans connexion. Si `ADMIN_PASSWORD` est configuré, seul un appareil connecté en admin peut recevoir celles de Tonton Toto. L'app ajoute elle-même la colonne `role` à la table `push_subscriptions` la première fois (les appareils déjà inscrits restent ceux de l'enfant).

1. Générer les clés VAPID :

   ```bash
   npx web-push generate-vapid-keys
   ```

2. Ajouter les variables d'environnement dans Netlify :

   - `VAPID_PUBLIC_KEY` : la clé publique générée
   - `VAPID_PRIVATE_KEY` : la clé privée générée
   - `VAPID_SUBJECT` : une URL mailto (ex: `mailto:tonton@example.com`)

   Sans ces trois variables, l'app ne propose pas les notifications, et la page admin le signale.

3. Activer les notifications sur chaque appareil :

   - **Enfant** : bouton « 🔔 Préviens-moi… » sur l'écran d'attente, ou juste après avoir envoyé une mission.
   - **Tonton Toto** : carte « 🔔 Notifications » en haut de la page admin. Elle indique aussi si l'enfant les a activées.
   - **iPhone / iPad** : Safari n'envoie des notifications qu'aux apps ajoutées à l'écran d'accueil (Partager puis « Sur l'écran d'accueil »), ouvertes depuis l'icône. L'app l'explique quand c'est le cas. Si un code famille est configuré, il faut le ressaisir dans l'app installée. L'app iPhone n'a pas besoin de ce détour.

Après chaque validation, la page admin indique si l'enfant a bien été prévenu.

## Tests

```bash
npm run lint      # ESLint
npm run build     # vérification des types + build de production
npm test          # tests unitaires (Vitest) : authentification, validation, contrôle d'accès, notifications
npm run test:e2e  # tests Playwright sur le build de production, avec une API simulée
```

Les tests de base de données (`netlify/tests/database.test.ts`) font tourner les fonctions sur un vrai PostgreSQL. Ils ne s'exécutent que si `TEST_DATABASE_URL` pointe vers une base de test, dont ils effacent les tables :

```bash
TEST_DATABASE_URL=postgres://postgres@localhost:5432/tonton_test npm test
```

La CI GitHub Actions lance tout cela sur chaque pull request, avec un service PostgreSQL pour les tests de base de données. Le workflow « Apps » construit en plus les apps Android et iOS quand elles changent.

## Applications Android et iPhone

Les apps ouvrent le site déployé : un déploiement Netlify les met à jour. Les comptes Apple et Google, les clés de notification et l'installation sur les appareils sont décrits dans [docs/applications-mobiles.md](docs/applications-mobiles.md).

```bash
npx cap sync          # copie la configuration dans android/ et ios/ (Node 24)
npx cap open android  # Android Studio
npx cap open ios      # Xcode
ios/testflight.sh     # envoie l'app iPhone sur TestFlight (Mac, compte Apple payant)
```

## Déploiement sur Netlify

1. Connecter le repo à Netlify
2. Activer l'intégration Neon dans le dashboard Netlify
3. Les déploiements se font automatiquement à chaque push

## Structure du projet

```
src/
├── components/
│   ├── Auth/               # Code famille et mot de passe admin (optionnels), session
│   ├── DifficultyBadge/
│   ├── FeedbackCard/       # Carte de feedback après review
│   ├── HintsSection/
│   ├── MediaUpload/        # Envoi de photos et vidéos avec progression
│   ├── MissionCard/
│   ├── MissionForm/        # Créer ou modifier une mission (rempli par une idée choisie)
│   ├── MissionIdeas/       # Missions prêtes, mission inventée par l'IA, règles d'écriture
│   ├── NativeApp/          # Dans les apps : « Qui utilise cette app ? », notifications touchées
│   ├── NotificationToggle/ # Bouton 🔔 et état des notifications
│   ├── ProgramView/        # Un programme de l'atelier en lecture seule : aperçu, plein écran, Python
│   ├── SendToRobot/        # « Envoyer » : le programme au robot, ses étapes et ses erreurs
│   └── SubmissionDialog/
├── editor/             # L'atelier : blocs, Python, programme gardé par mission, aperçu en lecture seule
├── hooks/
│   └── useHomeAnimations.ts
├── lib/
│   ├── api.ts                # Client API
│   ├── appUser.ts            # Qui utilise l'app (enfant ou Tonton Toto)
│   ├── atelier.ts            # Le lien d'une mission vers son atelier
│   ├── auth.ts               # Connexion / déconnexion
│   ├── missionIdeas.ts       # Demander une mission à l'IA et attendre le résultat
│   ├── nativeApp.ts          # Plugins natifs, chargés seulement dans les apps
│   ├── notificationResult.ts # « Ton neveu a été prévenu » côté admin
│   ├── platform.ts           # Site ou app Android / iOS ?
│   ├── pushNotifications.ts  # Abonnement aux notifications sur l'appareil
│   └── upload.ts             # Envoi des fichiers (morceaux, réduction des photos)
├── routes/
│   ├── Home.tsx        # Page d'accueil (mission en cours + feedback)
│   ├── Archives.tsx    # Archives des missions
│   ├── Editor.tsx      # L'atelier de blocs
│   └── Admin.tsx       # Administration (missions, reviews, notifications)
├── missions/           # Missions prêtes, règles d'écriture, blocs mBlock en français
├── robot/              # Le CyberPi par Bluetooth : trames de mBlock, envoi et redémarrage
├── styles/
│   └── global.css
└── types.ts

netlify/
├── functions/
│   ├── auth.ts               # Connexion, session
│   ├── images.ts             # Lecture des photos et vidéos (redimensionnement, Range)
│   ├── missions.ts           # API missions
│   ├── mission-ideas.ts      # IA : disponibilité, budget, lancement et suivi d'une mission
│   ├── mission-ideas-background.ts # IA : la mission inventée par Claude (arrière-plan)
│   ├── submissions.ts        # API soumissions + notifications
│   ├── upload.ts             # Envoi des fichiers dans Netlify Blobs
│   ├── push-config.ts        # Services de notification configurés
│   ├── push-subscriptions.ts # Appareils inscrits aux notifications
│   └── vapid-public-key.ts   # Clé publique VAPID
├── lib/                      # Code partagé : auth, validation, médias, notifications (Web Push, APNs, FCM)
└── tests/                    # Contrôle d'accès, tests sur PostgreSQL

e2e/                    # Tests Playwright

public/
└── custom-sw.js        # Service worker : notifications push

db/
└── schema.sql          # Schéma de la base de données

capacitor.config.ts     # Apps Android et iOS : site ouvert, plugins
android/, ios/          # Projets natifs (Android Studio, Xcode)
native/                 # Page hors connexion des apps, sources de l'icône
docs/                   # Guide des apps mobiles
```

## Routes

| Route       | Description                        |
| ----------- | ---------------------------------- |
| `/`         | Mission en cours                   |
| `/missions` | Archives de toutes les missions    |
| `/admin`    | Administration (création + review) |
| `/atelier`  | Atelier de blocs (`?mission=<id>` : le programme de cette mission) |

## API Endpoints

| Endpoint                                               | Méthode | Description                                                   |
| ------------------------------------------------------ | ------- | ------------------------------------------------------------- |
| `/.netlify/functions/missions`                         | GET     | Liste des missions publiées, dans l'ordre                     |
| `/.netlify/functions/missions?drafts=true`             | GET     | La même liste avec les brouillons (admin)                     |
| `/.netlify/functions/missions?current=true`            | GET     | Mission en cours                                              |
| `/.netlify/functions/missions?progress=true`           | GET     | Progression : chaque mission publiée, réussie, en cours ou à venir (sans le titre des suivantes) |
| `/.netlify/functions/missions`                         | POST    | Créer une mission, à la fin de l'ordre (`is_draft`, `notify_kid`) |
| `/.netlify/functions/missions`                         | PATCH   | Modifier ou publier une mission (`is_draft: false`)           |
| `/.netlify/functions/missions`                         | PUT     | Changer l'ordre (`order` : tous les ids, dans l'ordre)        |
| `/.netlify/functions/missions`                         | DELETE  | Supprimer une mission                                         |
| `/.netlify/functions/mission-ideas`                    | GET     | L'IA est-elle disponible, et la dépense du mois (admin)       |
| `/.netlify/functions/mission-ideas`                    | POST    | Demander une mission à l'IA (`difficulty`, `chapter`, `wish`, `avoid`), renvoie un `job` (admin) |
| `/.netlify/functions/mission-ideas-background`         | POST    | Faire tourner la demande (`job`) en arrière-plan (admin)      |
| `/.netlify/functions/mission-ideas?job=<id>`           | GET     | Où en est la demande, et la mission une fois prête (admin)    |
| `/.netlify/functions/submissions`                      | GET     | Liste des soumissions                                         |
| `/.netlify/functions/submissions?reviewed_since=<ISO>` | GET     | Soumissions revues depuis une date                            |
| `/.netlify/functions/submissions`                      | POST    | Créer une soumission (`hints_used` : indices ouverts, 0 à 2 ; `program` : le programme de l'atelier) |
| `/.netlify/functions/submissions`                      | PATCH   | Reviewer une soumission (status: pending/approved/needs_work) |
| `/.netlify/functions/upload`                           | POST    | Envoyer un petit fichier (multipart, champ `file`)            |
| `/.netlify/functions/upload?step=start`                | POST    | Commencer un envoi par morceaux (`contentType`, `size`)       |
| `/.netlify/functions/upload?step=chunk`                | PUT     | Envoyer un morceau (`uploadId`, `index`)                      |
| `/.netlify/functions/upload?step=complete`             | POST    | Terminer l'envoi (`uploadId`), renvoie l'URL                  |
| `/images/<clé>`                                        | GET     | Lire une image (options `w`, `h`, `q`, `f`, `fit`) ou une vidéo |
| `/.netlify/functions/push-subscriptions`               | GET     | Nombre d'appareils inscrits, par rôle (admin)                 |
| `/.netlify/functions/push-subscriptions`               | POST    | S'abonner aux notifications (`role` : kid ou admin ; navigateur : `endpoint`, `keys` ; app : `platform`, `token`) |
| `/.netlify/functions/push-subscriptions`               | DELETE  | Se désabonner (`endpoint` ou `token`)                         |
| `/.netlify/functions/push-config`                      | GET     | Services de notification configurés (`web`, `ios`, `android`) |
| `/.netlify/functions/vapid-public-key`                 | GET     | Obtenir la clé publique VAPID                                 |
| `/.netlify/functions/auth`                             | GET     | Qui est connecté (enfant, admin, personne)                    |
| `/.netlify/functions/auth`                             | POST    | Se connecter avec le code famille ou le mot de passe admin    |
| `/.netlify/functions/auth`                             | DELETE  | Se déconnecter                                                |

Quand `FAMILY_CODE` est configuré, les lectures, les soumissions et l'envoi de fichiers demandent le code famille (ou la connexion admin). Quand `ADMIN_PASSWORD` est configuré, créer, modifier, ranger ou supprimer une mission, voir les brouillons, valider une soumission et recevoir les notifications de Tonton Toto demandent la connexion admin. Sans ces variables, tout est ouvert.

## Licence

Projet personnel pour usage familial.
