# Suivi de livraison Limitrum

## Périmètre confirmé

La base publiée est le commit `346a10190a204fd606f8c6f612da7df3d91c9528` sur `release/limitrum-0.2.0-rc.1`. Le produit vise l’auto-hébergement, sans abonnement ni infrastructure payante ajoutée. Sustainnov vend les prestations sur devis et facture. Les montants et l’adresse de contact figurent dans la [grille commerciale](COMMERCIAL_BOUNDARY.md).

La préparation de 0.2.0 suit les décisions Limitrum de la mission de finalisation. Les pièces relatives à Mind Work vivent en dehors de ce dépôt. La [matrice de sécurité](ASSURANCE.md) et les [preuves de mise en service](RELEASE_OPERATIONS.md) restent les références de la candidate publique.

## Candidat 0.2.0

- Les manifests des quatre packages, la CLI, le serveur HTTP/MCP et le kit portent la version 0.2.0. La branche publique, npm, Firebase et les archives de recherche gardent leur état publié jusqu’à autorisation.
- Le kit inclut la sauvegarde, la restauration, les modèles de Labs, le rapport JSON de décisions et l’exemple SDK exécutable. Labs ouvre le rapport sur l’appareil et peut toujours produire un éditeur autonome.
- Utiliser [les procédures de recette](STABLE_ACCEPTANCE.md) pour enregistrer les résultats Windows/macOS et autoriser une publication à partir de l’archive exacte.

## Recette et preuves

| Domaine | Preuve disponible | Limite ou condition de clôture |
| --- | --- | --- |
| Noyau, SDK, CLI et HTTP | `pnpm test:unit`, `pnpm validate:runtime`, installation du ZIP en consommateur indépendant | Les applications doivent faire appliquer les décisions du noyau |
| Intégrations IA et agents | Preuve Qwen3 existante avec lecture du fichier public via le connecteur. Recette HTTP et MCP depuis le kit. `pnpm validate:microsoft` pour AgentMesh | La génération réelle chez les fournisseurs distants dépend de leurs comptes et crédits autorisés |
| Sécurité et confidentialité | Contrôles de séparation, révocation, audit et quotas décrits dans [ASSURANCE.md](ASSURANCE.md). Sauvegarde locale sans copie des clés, vérification de l’intégrité et restauration avec rotation | Un audit indépendant et les responsabilités propres à chaque exploitant nécessitent leurs preuves |
| Fiabilité et performance | `pnpm validate:distributed`, 28 requêtes concurrentes, 3 vérifications après remplacement de processus et 24 entrées liées. Mesures locales documentées dans [RELEASE_OPERATIONS.md](RELEASE_OPERATIONS.md) | Un hôte Linux et un système de fichiers local |
| UX, visuel et modèles | Recette Chromium sur 11 largeurs de 320 à 1920 px. Parcours Labs, recherche, devis et téléchargements. Deux modèles de politique utilisables dans Labs et dans le kit | Réception du courrier commercial et appareils physiques à confirmer |
| Stockage et installation | Installation depuis ZIP, sauvegarde, rejet d’une sauvegarde altérée, restauration et journal vérifiés sur Linux. Passage depuis le ZIP public vérifié. Procédures de désinstallation et de retour arrière dans le [guide du kit](../distribution/README.md) | Les essais sur machines physiques et avec données réelles restent propres à chaque installation |
| Compatibilité | [Recette CI](../.github/workflows/self-hosted.yml) avec exactement le même ZIP sur Linux, macOS et Windows, sous Node.js 24 | Succès observé sur Linux x64. Résultats CI des autres OS à collecter avant de les déclarer validés |
| Documentation, licences et distribution | Guide opérateur, MIT, notices des paquets, archive avec lockfile et SHA-256, recette consommateur | Vérifier l’identité du ZIP lors d’une publication |
| Recherche et évaluation | Protocoles reproductibles dans [GOVERNANCE_RELEASE.md](GOVERNANCE_RELEASE.md) et [RELEASE_OPERATIONS.md](RELEASE_OPERATIONS.md). Mesures du burst HTTP isolées de l’inférence | L’échantillon local ne mesure ni les performances multi-hôtes ni les performances des modèles distants |
| Commerce | Grille validée, devis par courriel confirmé dans le navigateur, facturation manuelle | Réception du courriel à faire constater par Sustainnov |

## Reprendre

1. Comparer le commit actuel à la branche de livraison. Ce document conserve la base publique et les limites de preuve. Ajouter les résultats Linux, macOS, Windows et appareils réels pour le commit exact qui sera livré.
2. Construire le kit avec `pnpm hosting:prepare`, puis exécuter `pnpm validate:distribution`. Dans Codex Cloud, définir `NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1` pour les appels HTTPS de recette.
3. Rapprocher les exigences officielles des preuves. Reporter les références et les essais manquants ici avant de clôturer un environnement ou de promouvoir une version stable.
