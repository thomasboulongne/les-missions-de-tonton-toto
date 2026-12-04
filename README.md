# Les missions de Tonton Toto 🤖

Une application web "Mission Control" pour un jeu de programmation mBot2 destiné aux enfants de 8 ans et plus.

## Fonctionnalités

- **Page d'accueil** : Affiche la mission en cours avec histoire, objectif, contraintes et critères de réussite
- **Indices progressifs** : Deux indices cachés que l'enfant peut révéler progressivement
- **Soumission de mission** : Formulaire pour décrire comment s'est passée la mission
- **Feedback en temps réel** : Carte de feedback quand Tonton Toto approuve ou demande des ajustements
- **Notifications push** : L'enfant reçoit une notification quand sa mission est revue (même si l'app est fermée)
- **Archives** : Historique de toutes les missions avec leurs soumissions et statuts
- **Administration** : Création de missions, review avec "Approuver" / "À retravailler" + message personnalisé

## Stack technique

- React (Vite) + TypeScript
- React Router v6
- Radix UI + Radix Themes
- CSS Modules
- Netlify Functions
- Neon (PostgreSQL serverless)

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
2. Copier la connection string dans les variables d'environnement Netlify (`DATABASE_URL`)
3. Exécuter le script SQL dans `db/schema.sql` pour créer les tables

## Accès et mots de passe

Le site est protégé par deux secrets, à ajouter dans les variables d'environnement Netlify (Site configuration > Environment variables), puis redéployer :

- `ADMIN_PASSWORD` : le mot de passe de Tonton Toto pour `/admin` (créer et modifier les missions, valider les soumissions). Sans cette variable, personne ne peut se connecter à l'administration.
- `FAMILY_CODE` : le code secret que l'enfant tape une fois sur sa tablette. Il protège les missions, les soumissions, les photos et les vidéos. Les majuscules et les espaces autour sont ignorés. Choisir au moins 6 caractères. Sans cette variable, le côté enfant reste ouvert à toute personne qui a le lien (l'administration affiche un avertissement).
- `SESSION_SECRET` (optionnel) : clé qui signe les cookies de connexion. Si elle est absente, une clé aléatoire est générée une fois et gardée dans Netlify Blobs.

Changer `ADMIN_PASSWORD` ou `FAMILY_CODE` déconnecte tous les appareils qui utilisaient l'ancienne valeur. Après 10 essais ratés en 15 minutes, une adresse IP doit attendre avant de réessayer.

## Photos et vidéos

Les fonctions Netlify acceptent au plus ~4,5 Mo par requête et renvoient au plus 6 Mo. Pour que les vidéos de téléphone passent :

- les grosses photos sont réduites dans le navigateur (2000 px max) avant l'envoi, puis converties en WebP par le serveur (avec l'orientation de l'appareil photo) ;
- les vidéos (jusqu'à 200 Mo) sont envoyées par morceaux de 4 Mo, 3 à la fois, avec nouvel essai en cas d'échec, et stockées en morceaux dans Netlify Blobs ;
- les vidéos sont relues par plages d'octets (`Range`), comme le demandent les lecteurs vidéo (Safari sur iPhone/iPad n'affiche pas une vidéo sans cela).

Le bouton « Envoyer ! » reste désactivé tant qu'un envoi est en cours.

## Configuration des notifications push

Pour activer les notifications push (informer l'enfant quand sa mission est validée) :

1. Générer les clés VAPID :

   ```bash
   npx web-push generate-vapid-keys
   ```

2. Ajouter les variables d'environnement dans Netlify :

   - `VAPID_PUBLIC_KEY` : la clé publique générée
   - `VAPID_PRIVATE_KEY` : la clé privée générée
   - `VAPID_SUBJECT` : une URL mailto (ex: `mailto:tonton@example.com`)

3. Les notifications fonctionneront automatiquement sur les navigateurs compatibles (Chrome, Edge, Firefox)

## Tests

```bash
npm run lint      # ESLint
npm run build     # vérification des types + build de production
npm test          # tests unitaires (Vitest) : authentification, validation, contrôle d'accès des fonctions
npm run test:e2e  # tests Playwright sur le build de production, avec une API simulée
```

La CI GitHub Actions lance tout cela sur chaque pull request.

## Déploiement sur Netlify

1. Connecter le repo à Netlify
2. Activer l'intégration Neon dans le dashboard Netlify
3. Les déploiements se font automatiquement à chaque push

## Structure du projet

```
src/
├── components/         # Composants réutilisables
│   ├── DifficultyBadge/
│   ├── FeedbackCard/   # Carte de feedback après review
│   ├── HintsSection/
│   ├── MissionCard/
│   ├── MissionForm/
│   └── SubmissionDialog/
├── lib/
│   ├── api.ts           # Client API
│   └── pushNotifications.ts  # Helpers notifications push
├── routes/
│   ├── Home.tsx        # Page d'accueil (mission en cours + feedback)
│   ├── Archives.tsx    # Archives des missions
│   └── Admin.tsx       # Administration (approve/needs_work)
├── styles/
│   └── global.css      # Styles globaux
└── types.ts            # Types TypeScript

netlify/
└── functions/
    ├── missions.ts          # API missions
    ├── submissions.ts       # API soumissions + push notifications
    ├── push-subscriptions.ts # Gestion des abonnements push
    └── vapid-public-key.ts  # Clé publique VAPID

public/
└── custom-sw.js        # Service worker pour push notifications

db/
└── schema.sql          # Schéma de la base de données
```

## Routes

| Route       | Description                        |
| ----------- | ---------------------------------- |
| `/`         | Mission en cours                   |
| `/missions` | Archives de toutes les missions    |
| `/admin`    | Administration (création + review) |

## API Endpoints

| Endpoint                                               | Méthode | Description                                                   |
| ------------------------------------------------------ | ------- | ------------------------------------------------------------- |
| `/.netlify/functions/missions`                         | GET     | Liste des missions                                            |
| `/.netlify/functions/missions?current=true`            | GET     | Mission en cours                                              |
| `/.netlify/functions/missions`                         | POST    | Créer une mission                                             |
| `/.netlify/functions/missions`                         | PATCH   | Modifier une mission                                          |
| `/.netlify/functions/missions`                         | DELETE  | Supprimer une mission                                         |
| `/.netlify/functions/submissions`                      | GET     | Liste des soumissions                                         |
| `/.netlify/functions/submissions?reviewed_since=<ISO>` | GET     | Soumissions revues depuis une date                            |
| `/.netlify/functions/submissions`                      | POST    | Créer une soumission                                          |
| `/.netlify/functions/submissions`                      | PATCH   | Reviewer une soumission (status: pending/approved/needs_work) |
| `/.netlify/functions/upload`                           | POST    | Envoyer un petit fichier (multipart, champ `file`)            |
| `/.netlify/functions/upload?step=start`                | POST    | Commencer un envoi par morceaux (`contentType`, `size`)       |
| `/.netlify/functions/upload?step=chunk`                | PUT     | Envoyer un morceau (`uploadId`, `index`)                      |
| `/.netlify/functions/upload?step=complete`             | POST    | Terminer l'envoi (`uploadId`), renvoie l'URL                  |
| `/images/<clé>`                                        | GET     | Lire une image (options `w`, `h`, `q`, `f`, `fit`) ou une vidéo |
| `/.netlify/functions/push-subscriptions`               | POST    | S'abonner aux notifications push                              |
| `/.netlify/functions/push-subscriptions`               | DELETE  | Se désabonner des notifications push                          |
| `/.netlify/functions/vapid-public-key`                 | GET     | Obtenir la clé publique VAPID                                 |
| `/.netlify/functions/auth`                             | GET     | Qui est connecté (enfant, admin, personne)                    |
| `/.netlify/functions/auth`                             | POST    | Se connecter avec le code famille ou le mot de passe admin    |
| `/.netlify/functions/auth`                             | DELETE  | Se déconnecter                                                |

Les lectures, les soumissions et l'envoi de fichiers demandent le code famille (ou la connexion admin) ; créer, modifier ou supprimer une mission et valider une soumission demandent la connexion admin.

## Licence

Projet personnel pour usage familial.
