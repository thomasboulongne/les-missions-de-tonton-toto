# Applications Android et iPhone

Les apps Android et iOS sont de petites coquilles natives ([Capacitor](https://capacitorjs.com)) autour du site : elles ouvrent `https://les-missions-de-tonton-toto.netlify.app` (`server.url` dans `capacitor.config.ts`). Chaque déploiement Netlify met donc les apps à jour, sans nouvelle version à installer.

Ce que les apps ajoutent au site :

- **Notifications natives** : par Apple (APNs) sur iPhone et iPad, par Google (Firebase Cloud Messaging) sur Android. Plus besoin d'ajouter le site à l'écran d'accueil sur iPhone.
- **Appareil photo** : boutons « 📸 Prendre une photo » et « 🎬 Filmer » dans le formulaire de mission.
- **Bluetooth** : « Envoyer » dans l'atelier met le programme dans le mBot2 (plugin `@capacitor-community/bluetooth-le`). Le site le fait aussi dans Chrome, sur ordinateur ou Android, mais ni Safari ni Firefox. À la première fois, l'app demande l'autorisation d'utiliser le Bluetooth ; sur Android elle ne demande pas la localisation (Android 12 et plus).
- **Une vraie icône** (la mascotte, le mBot2 en agent secret) et un écran de démarrage bleu nuit.
- **Au premier lancement**, l'app demande qui l'utilise : l'enfant (missions) ou Tonton Toto (l'app s'ouvre alors sur `/admin`, puisqu'une app n'a pas de barre d'adresse). On peut changer avec « 📱 Changer d'utilisateur » en bas de la page.

Sans connexion, les apps affichent une page « Pas de connexion » qui réessaie toute seule dès que le réseau revient.

## Ce que toi seul peux faire

Tout le code est prêt et la CI construit les deux apps (workflow « Apps »). Il reste les comptes, les clés et l'installation sur les appareils.

### Android

1. **Firebase** (gratuit), pour les notifications :
   1. Sur [console.firebase.google.com](https://console.firebase.google.com), créer un projet (Google Analytics inutile).
   2. Ajouter une app **Android** avec le nom de package `com.thomasboulongne.tontontoto`, puis télécharger `google-services.json`.
   3. Dans GitHub, **Settings > Secrets and variables > Actions**, créer le secret `GOOGLE_SERVICES_JSON` avec tout le contenu de ce fichier.
   4. Dans Firebase, **Paramètres du projet > Comptes de service > Générer une nouvelle clé privée**. Dans Netlify, créer la variable `FIREBASE_SERVICE_ACCOUNT` avec tout le contenu du fichier JSON téléchargé (ou ce contenu en base64).

   Sans `google-services.json`, l'app Android fonctionne mais ne propose pas les notifications.

2. **Clé de signature** (une seule fois). Elle permet d'installer chaque nouvelle version par-dessus la précédente. À créer hors du dépôt, qui est public (git ignore de toute façon les fichiers `.jks`, `.keystore`, `.p8`, `google-services.json` et les clés de compte de service Firebase) :

   ```bash
   mkdir -p ~/tonton-toto-cles && cd ~/tonton-toto-cles
   keytool -genkeypair -v -keystore tonton-toto.jks -alias tonton-toto \
     -keyalg RSA -keysize 4096 -validity 10000
   base64 -i tonton-toto.jks | pbcopy   # macOS ; sous Linux : base64 -w0 tonton-toto.jks
   ```

   Puis créer les secrets GitHub `ANDROID_KEYSTORE_BASE64` (le fichier en base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`tonton-toto`) et `ANDROID_KEY_PASSWORD`. Garde `tonton-toto.jks` et ses mots de passe en lieu sûr : sans eux, impossible de mettre l'app à jour (il faudrait la désinstaller).

3. **Construire l'app** : GitHub, onglet **Actions > Apps > Run workflow** sur `main` (le workflow tourne aussi tout seul quand les apps changent).

4. **Installer** : dans le run terminé, section **Artifacts**, télécharger `tonton-toto-android`, en sortir `app-release.apk` et l'ouvrir sur le téléphone (par Google Drive, un câble ou un e-mail). Android demande d'autoriser l'installation depuis cette source la première fois.

   L'artefact `tonton-toto-android-debug` (construit à chaque fois, même sans clé) sert à essayer : signé avec une clé jetable, il ne s'installe pas par-dessus une autre version.

   Google demandera à terme que les apps installées hors Play Store viennent d'un développeur vérifié ([vérification des développeurs Android](https://developer.android.com/developer-verification)) : un compte gratuit de « distribution limitée » suffit alors pour quelques appareils. Le Play Store (25 $ une fois, piste « Tests internes ») reste possible avec le fichier `app-release.aab` du même artefact.

### iPhone et iPad

1. **Apple Developer Program** (99 € par an) sur [developer.apple.com/programs](https://developer.apple.com/programs/). Indispensable pour les notifications : un compte Apple gratuit ne peut pas en recevoir, et ses apps expirent au bout de 7 jours (voir plus bas la version d'essai).

2. **Clé APNs**, pour que Netlify puisse envoyer les notifications :
   1. [Certificates, Identifiers & Profiles > Keys](https://developer.apple.com/account/resources/authkeys/list), bouton **+**.
   2. Cocher **Apple Push Notifications service (APNs)**, **Configure**, choisir l'environnement **Sandbox & Production** et le type **Team Scoped**.
   3. Télécharger le fichier `AuthKey_XXXXXXXXXX.p8` (une seule fois possible).
   4. Dans Netlify, créer :
      - `APNS_KEY_ID` : l'identifiant de la clé (les 10 caractères du nom du fichier) ;
      - `APNS_TEAM_ID` : le Team ID (en haut à droite de la page du compte, ou dans **Membership details**) ;
      - `APNS_PRIVATE_KEY` : tout le contenu du fichier `.p8` (sur plusieurs lignes, ou en base64).

3. **Installer depuis un Mac** avec Xcode 27 et Node 24 :

   ```bash
   npm ci
   npx cap sync ios
   npx cap open ios
   ```

   L'équipe Apple se règle dans `ios/App/Local.xcconfig`, un fichier ignoré par git (plutôt que dans **Signing & Capabilities**, qui modifierait le projet) :

   ```
   DEVELOPMENT_TEAM = TON_TEAM_ID
   ```

   La capacité **Push Notifications** apparaît alors dans **Signing & Capabilities**. Brancher l'iPhone ou l'iPad (sur l'appareil, activer **Réglages > Confidentialité et sécurité > Mode développeur**), le choisir en haut de la fenêtre, puis **Run** (▶). L'app reste installée un an.

   Pour installer sans câble, et sur les appareils de la famille : [TestFlight](#testflight), juste en dessous.

#### TestFlight

TestFlight installe l'app sans câble, sur ton iPhone comme chez la famille. Chaque version reste 90 jours.

**Envoyer une version**, depuis un Mac où Xcode est connecté au compte payant, avec Node 24 et `ios/App/Local.xcconfig` réglé comme plus haut :

```bash
ios/testflight.sh
```

Le script installe les dépendances, construit l'app pour l'App Store (l'archive reste dans **Xcode > Window > Organizer**) et l'envoie à App Store Connect, signée par Apple pour ton équipe, avec un numéro de build au-dessus du précédent. Apple la traite en 5 à 30 minutes. La question sur le chiffrement est déjà réglée (`ITSAppUsesNonExemptEncryption` dans `Info.plist`).

**La première fois**, tant que l'app n'existe pas dans App Store Connect, l'envoi échoue. Dans **Window > Organizer**, choisir l'archive « Tonton Toto », puis **Distribute App > App Store Connect** : Xcode demande un nom et un SKU, crée l'app et l'envoie. Ou la créer dans [App Store Connect](https://appstoreconnect.apple.com/apps) (**+ > New App** : iOS, nom « Tonton Toto » ou un autre s'il est pris, langue French, identifiant de bundle `com.thomasboulongne.tontontoto`, SKU `tonton-toto`), puis relancer le script.

**Installer** : dans App Store Connect, l'app > **TestFlight** > **Internal Testing** > **+**, créer un groupe (« Famille »), t'y ajouter et garder la distribution automatique, pour recevoir chaque nouvelle version. Sur l'iPhone, installer [TestFlight](https://apps.apple.com/app/testflight/id899247664), puis l'app depuis TestFlight. Supprimer l'ancienne app installée depuis Xcode si elle y est encore.

**Pour d'autres personnes** (hors de ton équipe Apple) : **External Testing** > **+**, ajouter leurs adresses e-mail ou créer un lien public. La première version d'un groupe externe passe par la relecture d'Apple (en général moins d'un jour), une fois rempli **Test Information** (description, e-mail de contact).

**Renvoyer une version** seulement quand l'app elle-même change (dossier `ios/`, plugins Capacitor, icône), ou avant les 90 jours. Comme sur Android, les changements du site arrivent dans l'app sans nouvelle version.

#### En attendant l'abonnement : version d'essai avec un compte Apple gratuit

Un compte Apple gratuit (« Personal Team » dans Xcode) peut installer l'app sur ton propre iPhone, sans notifications, pour 7 jours à chaque fois. `ios/App/Local.xcconfig` :

```
DEVELOPMENT_TEAM = TEAM_ID_DE_LA_PERSONAL_TEAM
CODE_SIGN_ENTITLEMENTS = App/FreeTeam.entitlements
PRODUCT_BUNDLE_IDENTIFIER = com.thomasboulongne.tontontoto.free
```

- Le Team ID de la Personal Team : ajouter ton identifiant Apple dans **Xcode > Réglages > Comptes**, puis `security find-certificate -c "Apple Development" -p | openssl x509 -noout -subject` l'affiche après `OU=`.
- `FreeTeam.entitlements` retire les notifications, qu'Apple refuse aux comptes gratuits.
- L'identifiant `….free` laisse le vrai (`com.thomasboulongne.tontontoto`) libre pour l'abonnement : un identifiant déjà utilisé par un compte gratuit ne peut plus être enregistré par un compte payant.
- Puis comme plus haut : `npm ci`, `npx cap sync ios`, `npx cap open ios`, iPhone branché, **Run**. Au premier lancement, iOS refuse un « développeur non approuvé » : **Réglages > Général > VPN et gestion de l'appareil**, toucher ton compte, puis **Faire confiance**.
- Au bout de 7 jours, l'app ne s'ouvre plus : rebrancher l'iPhone et refaire **Run**.

Le jour de l'abonnement : un compte individuel garde le Team ID de sa Personal Team. Ne garder que `DEVELOPMENT_TEAM` dans `Local.xcconfig`, faire l'étape 2 (clé APNs), puis **Run** ou [TestFlight](#testflight). Supprimer ensuite l'app d'essai de l'iPhone. Si Xcode répond que l'identifiant `com.thomasboulongne.tontontoto` n'est pas disponible (une version d'essai l'a utilisé), attendre quelques jours qu'il expire, ou mettre un autre `PRODUCT_BUNDLE_IDENTIFIER` dans `Local.xcconfig` et la même valeur dans la variable Netlify `APNS_BUNDLE_ID`.

### Netlify

Récapitulatif des variables, à créer dans les **Environment variables** du projet Netlify. Elles ne sont prises en compte qu'au déploiement suivant (**Deploys > Trigger deploy**).

| Variable                   | Pour                  | Contenu                                                    |
| -------------------------- | --------------------- | ---------------------------------------------------------- |
| `FIREBASE_SERVICE_ACCOUNT` | Android               | Clé du compte de service Firebase (JSON ou base64)         |
| `APNS_KEY_ID`              | iPhone, iPad          | Identifiant de la clé APNs                                 |
| `APNS_TEAM_ID`             | iPhone, iPad          | Team ID Apple                                              |
| `APNS_PRIVATE_KEY`         | iPhone, iPad          | Contenu du fichier `.p8`                                   |
| `APNS_BUNDLE_ID`           | iPhone, iPad (option) | Seulement si l'identifiant de l'app change                 |

Les apps ne proposent les notifications que quand le service de leur plateforme est configuré. La page admin dit ce qui manque.

## Premier lancement

1. L'app demande « Qui utilise cette app ? ». Sur le téléphone de Tonton Toto, choisir « Je suis Tonton Toto ».
2. Activer les notifications avec les mêmes boutons que sur le site : carte « 🔔 Notifications » de la page admin, « 🔔 Préviens-moi… » côté enfant. Le téléphone demande l'autorisation.
3. Si `FAMILY_CODE` ou `ADMIN_PASSWORD` sont configurés, il faut se connecter une fois dans l'app (elle ne partage pas la connexion du navigateur).

Toucher une notification ouvre la bonne page. Si les notifications sont coupées dans les réglages du téléphone, l'app le remarque à l'ouverture et l'appareil n'est plus compté sur la page admin.

## Comment ça marche

- **Quand faut-il une nouvelle version des apps ?** Seulement quand `android/`, `ios/`, `native/`, `capacitor.config.ts` ou les plugins Capacitor changent. Tout ce qui est dans `src/` et `netlify/` arrive dans les apps au prochain déploiement.
- **Détection** : le site sait qu'il tourne dans une app grâce au pont natif que Capacitor ajoute à la page (`src/lib/platform.ts`). Le code natif (`src/lib/nativeApp.ts`) n'est téléchargé que dans les apps. Dans les apps, le site n'installe pas de service worker.
- **Notifications** : chaque app s'inscrit avec un jeton Apple ou Google, enregistré dans la table `native_push_tokens` (créée automatiquement) avec le rôle de l'appareil (`kid` ou `admin`), comme les abonnements web dans `push_subscriptions`. Les apps installées depuis Xcode utilisent l'environnement « sandbox » d'Apple, celles de TestFlight ou de l'App Store la « production » : le serveur essaie l'une puis l'autre et retient celle qui marche (`netlify/lib/apns.ts`). Sur Android, elles arrivent dans le canal « Missions » (`netlify/lib/fcm.ts`).
- **Tester une autre version du site** dans les apps : `CAP_SERVER_URL=https://deploy-preview-12--les-missions-de-tonton-toto.netlify.app npx cap sync`, puis reconstruire.
- **Développement** : la CLI Capacitor demande Node 24 (le site se construit toujours avec la version de `.nvmrc`). `npx cap sync` copie la page hors connexion (`native/www`) et la configuration dans les projets natifs, `npx cap open android` ou `npx cap open ios` ouvre Android Studio ou Xcode.
- **Icône et écran de démarrage** : tous dessinés depuis la mascotte (`public/robot.svg`, le même dessin que `src/components/Mascot`). Le premier script écrit les icônes du site dans `public/`, l'icône des notifications Android et les sources de `native/assets`, d'où la deuxième commande tire toutes les tailles pour Android et iOS :

  ```bash
  node native/make-icon-sources.mjs
  npx @capacitor/assets@4 generate --android --ios --assetPath native/assets \
    --iconBackgroundColor '#1a1a2e' --iconBackgroundColorDark '#1a1a2e' \
    --splashBackgroundColor '#1a1a2e' --splashBackgroundColorDark '#1a1a2e'
  git checkout android/app/src/main/AndroidManifest.xml
  ```

  La dernière ligne annule la mise en forme que le générateur impose au manifeste Android, sans rien y changer d'autre.

## Pas encore fait

- **Publication sur l'App Store et le Play Store** : il faudrait des fiches (captures, politique de confidentialité) et la validation d'Apple, qui refuse parfois les apps qui affichent surtout un site. Pour la famille, TestFlight ou l'installation directe suffisent.
- **Envoi automatique sur TestFlight depuis GitHub** : possible plus tard (clé API App Store Connect et certificats en secrets), si tu n'as pas de Mac sous la main.
- **« Ouvrir en grand »** une photo dans l'admin : sur iPhone elle s'ouvre dans Safari, sur Android dans l'app (bouton retour pour revenir).
