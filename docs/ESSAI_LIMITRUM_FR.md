# Tester Limitrum

## Installer le kit auto-hébergé

[Téléchargez le kit vérifié](https://limitrum.com/#download) et décompressez-le dans un dossier privé. Installez Node.js 24 LTS avec npm. Dans le dossier du kit, lancez les commandes suivantes.

```sh
npm ci --ignore-scripts
node limitrum.mjs setup
node limitrum.mjs start
```

Les dépendances sont téléchargées depuis npm à l’installation. La passerelle écoute sur `127.0.0.1:8788`. Dans un second terminal, depuis le même dossier, exécutez séparément les commandes suivantes.

```sh
node limitrum.mjs fetch https://limitrum.com/robots.txt
node limitrum.mjs fetch https://example.org/
node limitrum.mjs verify
node limitrum.mjs report
```

La première commande lit un fichier réel. La politique initiale refuse la seconde requête avant toute connexion à ce domaine. La troisième commande vérifie le journal. Ouvrez le fichier privé `.limitrum/report.html` pour consulter les décisions. Relancez la dernière commande pour actualiser ce rapport.

## Utiliser sa propre politique

Dans [Labs](https://limitrum.com/lab) ou dans `limitrum-lab.html`, définissez les domaines, le débit et les plafonds en dollars. Les sous-domaines sont inclus. Avec les deux montants à zéro, la passerelle refuse toute action dont le coût déclaré est positif. Le budget est calculé sur les autorisations accordées depuis minuit UTC. L’application doit fournir les coûts et imposer les décisions de la passerelle avant toute action.

Téléchargez `limitrum.policy.json` dans le dossier du kit. Arrêtez la passerelle et exécutez `node limitrum.mjs setup limitrum.policy.json`, puis `node limitrum.mjs start`. Conservez l’identifiant de l’agent pour réutiliser son historique. Gardez le dossier `.limitrum` et sa clé privés.

Le [guide du kit](../distribution/README.md) explique comment relier un client MCP au connecteur de lecture HTTPS et configurer les sources approuvées. Seuls les appels qui transitent par Limitrum sont contrôlés. L’hébergement et les services externes restent à la charge de l’exploitant.

## Vérifier le dépôt source

Pour reproduire l’expérience complète, ouvrez le dossier source avec Node 24 et pnpm 10.23.0, puis lancez chaque commande séparément.

```sh
pnpm install --frozen-lockfile
pnpm validate:runtime
pnpm validate:microsoft
pnpm validate:tenants
pnpm validate:distributed
pnpm model:install
pnpm validate:local
```

Les deux dernières commandes installent puis exécutent le petit modèle Qwen3 sur CPU. Comptez environ 2 Go d’espace disponible pour les paquets, le cache et le modèle. Les poids ne sont pas dans l’archive. Le premier téléchargement passe par le registre npm officiel.

Le modèle propose un appel de fonction. L’application vérifie le nom et les arguments, fixe le montant et interroge la passerelle avec la clé du client. Microsoft AgentMesh vérifie l’identité et la capacité de l’agent. Limitrum lit la politique du client, contrôle le budget et inscrit la décision dans sa base. Seul un accord déclenche le calcul du devis.

| Demande au modèle | Résultat attendu sur une base neuve |
| --- | --- |
| 2 unités | Devis de 2 dollars, aucun paiement |
| 60 unités | Refus pour dépassement du budget quotidien de 50 dollars |

Pour reconstruire le site, l’éditeur et le kit, lancez `pnpm hosting:prepare` puis `pnpm validate:distribution`. La validation installe une copie isolée et réalise de vrais appels à limitrum.com.

## Brancher Gemini sans dépense

1. Dans [Google AI Studio](https://aistudio.google.com/apikey), choisissez une clé d’un projet où la facturation est désactivée. Restreignez-la à l’API Generative Language. Vérifiez le [quota gratuit](https://ai.google.dev/gemini-api/docs/pricing) du modèle.
2. Dans les paramètres de l’environnement Limitrum de Codex Cloud, ouvrez les secrets personnels. Saisissez la valeur dans **GEMINI_API_KEY**. Le domaine de destination doit être **generativelanguage.googleapis.com**. Gardez la valeur hors du dépôt, des conversations et des journaux.
3. Enregistrez et publiez la configuration de l’environnement. Vérifiez que la session dispose aussi des fichiers de cette version de Limitrum. La publication de la configuration ne publie aucun changement Git.
4. Lancez `pnpm gemini:models` pour consulter le catalogue sans demander de génération. Renseignez `GEMINI_MODEL` avec le nom court d’un modèle gratuit compatible avec les fonctions.
5. Lancez `pnpm validate:gemini`. Le test envoie une demande synthétique de devis de deux unités. Le programme ne réessaie pas automatiquement. Une erreur de quota, de réseau ou de clé interrompt l’essai.

Le plafond de 50 dollars concerne les actions de la démonstration. Il ne régit pas la facturation de Google. Un succès sur Gemini ne garantit pas qu’un autre fournisseur accepte les mêmes outils.

## Essayer les passerelles redondantes

`pnpm validate:distributed` lance deux processus sur le même hôte. Une série de 28 requêtes simultanées vérifie les plafonds et quotas de trois clients. Trois contrôles supplémentaires vérifient la persistance après l’arrêt et le remplacement d’un processus. Le [guide d’exploitation](RELEASE_OPERATIONS.md) décrit aussi le test HTTPS entre conteneurs et les conditions de reprise. Le [dossier de sécurité](ASSURANCE.md) sert de point de départ à un auditeur indépendant.

## Ce que les tests établissent

- Le test à deux clients utilise deux clés et deux bases. Les identifiants d’agent sont identiques. Les budgets, les journaux et les sessions MCP restent séparés. Les décisions subsistent après le redémarrage du serveur.
- Les profils HTTP sont vérifiés avec des réponses synthétiques. La validation Qwen3 utilise des poids réels. Consignez à part chaque essai chez un fournisseur distant.
- En mode multi-tenant, les outils MCP intégrés restent en prévisualisation. Un service public doit aussi gérer les comptes, les secrets, le chiffrement, les sauvegardes, les limites de trafic et l’isolation des processus.
- Pour une publication scientifique, séparez les critères de conformité, les essais du modèle et les mesures de performance. Les deux exemples ne mesurent ni la précision générale du modèle ni la résistance globale aux attaques.

Consultez [le guide des fournisseurs et des clients](MODELS_AND_TENANTS.md) et [le protocole de validation](GOVERNANCE_RELEASE.md) pour les versions, l’architecture, les commandes et les limites.
