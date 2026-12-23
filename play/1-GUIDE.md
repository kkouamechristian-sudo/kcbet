# Publier kcbet sur Google Play, étape par étape

## 1. Activer la suppression de compte (2 minutes)
Google l'exige pour toute application où l'on peut créer un compte.
1. Ouvrez votre projet sur supabase.com, puis **SQL Editor** et **New query**.
2. Collez le contenu de `suppression-compte.sql`, puis **Run**.
3. Vérifiez : créez un compte de test sur kcbet, puis touchez **Supprimer mon compte** deux fois.

## 2. Ouvrir le compte développeur
1. Allez sur https://play.google.com/console et choisissez un compte **personnel** (25 $, une seule fois).
2. Google vérifie votre identité, ce qui peut prendre quelques jours.

## 3. Fabriquer l'application
1. Allez sur https://www.pwabuilder.com et entrez `https://kkouamechristian-sudo.github.io/kcbet/`.
2. Choisissez **Package for stores**, puis **Android**, puis **Google Play**.
3. Dans les options, vérifiez surtout :
   - Package ID : `com.kcbet.app`. **Il ne pourra plus jamais changer.** S'il est déjà pris, choisissez-en un autre et prévenez-moi.
   - App name et Launcher name : `kcbet`
   - Version : `1.0.0`, code `1`
   - Signing key : **New** (nouvelle clé)
   Les autres valeurs sont dans `twa-manifest.json`.
4. Téléchargez le fichier ZIP.
5. **Gardez `signing.keystore` et `signing-key-info.txt` en deux endroits sûrs.** Ne les envoyez à personne, ni à moi, ni sur GitHub.

## 4. Créer l'application dans Play Console
1. **Créer une application**, puis recopiez `2-FICHE.md` et envoyez les images.
2. Remplissez les questionnaires avec `3-QUESTIONNAIRES.md`.
3. Dans **Tests**, puis **Test fermé**, créez une version et envoyez le fichier `.aab` du ZIP.

## 5. Relier l'application au site
Sans cette étape, une barre d'adresse s'affiche en haut de l'application.
1. Sur GitHub, créez un dépôt **public** nommé exactement `kkouamechristian-sudo.github.io`.
2. Dans Play Console, cherchez **Signature d'application** et copiez les deux empreintes **SHA-256** : clé de signature et clé d'importation. Elles sont publiques, vous pouvez me les envoyer.
3. Je les place dans `site-racine/.well-known/assetlinks.json` et je publie ce dossier dans le nouveau dépôt.
4. Le fichier doit s'ouvrir ici : https://kkouamechristian-sudo.github.io/.well-known/assetlinks.json

## 6. Test fermé, puis publication
1. Invitez **au moins 12 personnes**. Prévoyez-en 15 à 20 : celles qui se retirent ne comptent plus.
2. Elles doivent rester inscrites **14 jours de suite**.
3. Demandez ensuite l'**accès à la production**. La réponse arrive en général en 7 jours ou moins.

## Risques à connaître
- **Le nom contient « bet ».** Un examinateur peut croire à une application de paris. C'est pourquoi la fiche dit dès le début qu'aucun pari n'est pris.
- **Logos des clubs et données ESPN.** Les écussons sont des marques, et l'accès ESPN n'est pas officiel. Un club ou Google peut demander leur retrait. Je peux remplacer les logos par des initiales dans l'application.
- **Niveau Android exigé.** Une nouvelle application doit viser Android 16 (API 36). Si Play Console refuse le fichier pour cette raison, envoyez-moi le message.

## Sources
- Tests : https://support.google.com/googleplay/android-developer/answer/14151465
- Images : https://support.google.com/googleplay/android-developer/answer/9866151
- Suppression de compte : https://support.google.com/googleplay/android-developer/answer/13327111
- Jeux d'argent : https://support.google.com/googleplay/android-developer/answer/9877032
- Niveau Android : https://support.google.com/googleplay/android-developer/answer/11926878
