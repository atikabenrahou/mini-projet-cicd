# Mini-projet CI/CD

Application simple **Next.js** : interface **React** (dossier `app/`) et backend sous forme de routes API Next.js (`app/api/`), Node.js 22, image Docker publiée sur GHCR et déploiement EC2 déclenché manuellement avec un SHA précis.

## 1. Prérequis et commandes locales

Prérequis : Node.js 22+ et npm. Pour installer les dépendances et lancer les tests :

```bash
npm ci
npm test
```

Structure :

- `app/page.jsx`, `app/TaskApp.jsx` : frontend React (liste de tâches).
- `app/api/health`, `app/api/version`, `app/api/tasks` : backend (Route Handlers Next.js).
- `lib/tasks.js` : stockage en mémoire et validation des tâches.
- `test/app.test.js` : tests Node natifs qui démarrent le serveur Next.js de production.

En développement, un seul terminal suffit (frontend et API sur le même serveur) :

```bash
npm run dev
```

Ouvre `http://localhost:3000`. Pour lancer la version de production : `npm run build`, puis `npm start` (serveur Next.js autonome, identique à celui de l’image Docker).

L’application permet d’ajouter, terminer et supprimer des tâches. L’API écoute sur le port 3000 :

```bash
curl -i http://localhost:3000/api/health
curl -i http://localhost:3000/api/version
curl -i http://localhost:3000/api/tasks
```

`/api/health` renvoie HTTP 200 et `{"status":"ok"}`. `/api/version` renvoie `{"version":"..."}`. `/api/tasks` expose l’API de gestion des tâches. Les tâches sont conservées en mémoire et sont réinitialisées au redémarrage du serveur. En local, la version vaut `dev` ; dans l’image publiée, elle est fixée au SHA complet du commit lors du build.

Pour construire et essayer localement l’image destinée à Ubuntu x86-64, dans **Git Bash** avec Docker installé :

```bash
docker build --platform linux/amd64 --build-arg APP_VERSION=dev -t mini-ci-cd-app:local .
docker run --rm -p 3000:3000 mini-ci-cd-app:local
```

Dans un deuxième terminal Git Bash, relancer les deux commandes `curl` ci-dessus.

## 2. CI et publication GHCR

Le workflow [ci.yml](.github/workflows/ci.yml) se déclenche sur chaque push vers `dev` ou `main`.

- Le job de tests utilise Node.js 22, installe les dépendances avec `npm ci` et exécute `npm test` (build Next.js puis tests Node natifs).
- Seul un push sur `main`, après réussite des tests, peut lancer le job de publication.
- La publication construit une image `linux/amd64` et lui donne le tag SHA complet du commit. Le même SHA est inscrit dans `APP_VERSION`.
- Le job de publication utilise le `GITHUB_TOKEN` fourni par Actions avec `packages: write`. Il n’y a pas de jeton à placer dans les fichiers.

Dans GitHub, le dépôt doit autoriser les Actions et la création de packages. Une publication n’entraîne aucun déploiement : le workflow de déploiement n’a qu’un déclencheur `workflow_dispatch`.

## 3. Préparer EC2 et GitHub

L’instance indiquée pour ce projet est démarrée et Docker est installé. **L’instance `vm1` utilise Ubuntu Linux x86-64. Docker et le runner GitHub `ec2-deploy` y ont été installés et vérifiés. L’image est construite pour `linux/amd64`.** La configuration ci-dessous attend un runner Linux x86-64 portant l’étiquette `ec2-deploy`, et l’image est construite pour `linux/amd64`.

### Accès réseau et runner

Le workflow manuel utilise un runner GitHub auto-hébergé sur EC2. Ainsi, aucun runner hébergé par GitHub ne doit ouvrir une connexion SSH vers l’instance : les adresses de ces runners changent et la règle AWS « My IP » ne les autorise pas. L’instance doit pouvoir sortir vers Internet en HTTPS (port 443) pour joindre GitHub et GHCR.

1. Dans AWS, vérifie l’OS et l’architecture de l’instance, puis vérifie que le port 3000 est disponible et que Docker peut lancer le conteneur.
2. Dans GitHub, ouvre **Settings > Actions > Runners > New self-hosted runner**, choisis Linux x64 et suis les instructions affichées sur EC2. Ajoute l’étiquette `ec2-deploy` et installe le runner comme service.
3. Configure le service avec un compte dédié ayant les droits Docker nécessaires. L’accès au groupe Docker est puissant ; n’exécute pas de workflows de branches ou de contributions non fiables sur ce runner. Le workflow de déploiement ne s’exécute que depuis `main`.
4. Pour administrer EC2, garde SSH limité à l’adresse de ton PC (« My IP »). Pour tester l’API depuis ton PC, autorise TCP/3000 depuis ton adresse IP seulement. N’ouvre pas SSH aux plages changeantes de GitHub Actions.

L’installation du runner n’est pas effectuée par ce projet : il faut d’abord confirmer l’OS/architecture. Aucun nouvel élément AWS n’est créé ici.

### GHCR : image publique ou privée

- **Image publique :** après la première publication, dans GitHub, ouvre le package associé au dépôt, puis **Package settings** et change sa visibilité en public si nécessaire. Les utilisateurs pourront la télécharger sans authentification.
- **Image privée :** dans les paramètres du package, donne au dépôt le droit d’accès en lecture pour GitHub Actions (ou relie le package au dépôt et règle son accès). Le workflow utilise `GITHUB_TOKEN` avec `packages: read` pour télécharger l’image sur EC2. Si GitHub refuse l’accès, vérifie d’abord cette autorisation du package ; ne copie pas un jeton dans le dépôt.

Avec le runner auto-hébergé et les permissions configurées, aucun secret SSH ni clé d’hôte n’est requis. Le jeton intégré `GITHUB_TOKEN` est transmis à Docker sans être affiché dans les logs, puis la session Docker est fermée.

## 4. Déploiement manuel et retour arrière

Le workflow [deploy.yml](.github/workflows/deploy.yml) se lance dans l’interface **GitHub > Actions > Manual EC2 deployment > Run workflow**. Il demande obligatoirement le tag SHA complet (40 caractères hexadécimaux), et vérifie que le workflow est lancé depuis `main`. Les exécutions partagent une même règle `concurrency`, donc un seul déploiement à la fois sur cette instance.

Le script [deploy.sh](scripts/deploy.sh) télécharge l’image avant d’arrêter le conteneur existant, démarre la version demandée et vérifie la réponse HTTP de santé ainsi que la version exacte. En cas d’échec de démarrage ou de vérification, il tente de restaurer le conteneur précédent. Le workflow échoue si une vérification échoue. Les logs affichent le code HTTP et le corps de la réponse de version.

### Preuves à produire, dans cet ordre

1. **Déployer A :** publie un commit A sur `main`, copie son SHA complet depuis le run CI ou le package GHCR, puis lance le workflow manuel avec ce tag. Garde le lien du run et une capture des logs montrant `Health HTTP: 200` et la version A. Vérifie aussi `http://ADRESSE_EC2:3000/api/version` depuis ton PC.
2. **Publier B sans déployer :** pousse un commit B sur `main`. Garde le run CI réussi et la page GHCR montrant le tag B. Sans lancer le workflow manuel, vérifie que l’API répond toujours avec A ; cela prouve qu’une publication n’est pas un déploiement.
3. **Déployer B :** lance le workflow manuel avec le SHA de B. Garde la capture et le lien du run affichant HTTP 200 et le tag B.
4. **Restaurer A :** relance exactement le même workflow manuel avec l’ancien SHA de A. Garde la preuve qu’HTTP 200 et A sont de nouveau renvoyés.
5. **Montrer l’échec de CI :** uniquement sur le dépôt d’examen et après accord du binôme, modifie temporairement une assertion de test pour la rendre fausse et pousse ce commit sur `main`. Garde le run où le test échoue et où le job `publish` est ignoré. Corrige ensuite le test, pousse la correction sur `main` et garde le run réussi. Ne laisse pas le test volontairement faux sur `main`.

Pour le rapport commun de **5 à 8 pages**, garde des captures lisibles des deux réponses API, du run CI réussi qui publie A puis B, de l’état GHCR (tags SHA), des runs manuels A → B → A, et du run de test échoué suivi de sa correction. Ajoute les liens GitHub des exécutions et indique sous chaque capture ce qu’elle prouve. Masque les informations sensibles et évite les captures de jetons ou de clés.

## 5. Explication courte pour l’oral : Jenkins

« Le `Jenkinsfile` décrit le pipeline sous forme de code versionné avec le projet. Il définit les étapes, par exemple checkout, tests, build et déploiement. L’`agent` désigne la machine ou l’exécuteur Jenkins qui réalise ces étapes et doit posséder les outils nécessaires. Un déploiement manuel paramétré demande une valeur, ici le SHA de l’image, puis déploie cette version et contrôle le résultat. Dans ce mini-projet, GitHub Actions réalise ces rôles : le workflow `ci.yml` teste et publie, tandis que `deploy.yml` est indépendant et lancé manuellement avec le tag choisi. »
Sur la branche `dev`, le job `test` s’exécute à chaque push et le job `publish` est ignoré.
