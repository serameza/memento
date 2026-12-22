# Import, export et autres applications

Apportez vos anciennes notes, et repartez avec tout quand vous le voulez.

<p>
  <img src="../../../public/help/settings-data.webp" width="720" alt="Les paramètres Données" title="Paramètres → Données.">
</p>

## Importer

Dans **Paramètres → Données**, cliquez sur **Choisir des fichiers** :

| Depuis   | Fichier                                              |
| -------- | ---------------------------------------------------- |
| Evernote | `.enex`                                              |
| Notion   | L’export `.zip`, au format Markdown                  |
| Autres   | Fichiers `.md` (Obsidian, Bear et beaucoup d’autres) |

Les carnets, les étiquettes, les dates et les images sont conservés. Les notes s’ajoutent à celles que vous avez déjà.

Pour importer une feuille de calcul, ouvrez un carnet, puis **… → Importer CSV**.

## Enregistrer une page web depuis votre navigateur

**Memento Web Clipper** est une extension pour Chrome. Elle garde un article, ou un passage que vous avez sélectionné, dans le carnet de votre choix.

Pour l’installer :

1. Prenez le dossier `memento-note/extension` dans le code du projet.
2. Dans Chrome, ouvrez `chrome://extensions` et activez le **Mode développeur**.
3. Cliquez sur **Charger l'extension non empaquetée** et choisissez le dossier.

Pour garder une page :

1. Connectez-vous à Memento dans le même navigateur.
2. Ouvrez la page et cliquez sur l’icône de Memento. Un panneau s’ouvre sur le côté.
3. La première fois, cliquez sur la roue dentée et indiquez l’adresse de votre Memento.
4. Choisissez un carnet, puis **Clipper cette page**, **Clipper la sélection** ou **Enregistrer le lien uniquement**.
5. Relisez le titre et le texte, puis cliquez sur **Enregistrer dans Memento**.

La note garde un lien vers la page d’origine.

## Exporter

- **Tout exporter :** un seul fichier zip avec vos notes en Markdown, leurs pièces jointes et vos brainstorms.
- **Exporter en JSON :** une copie technique que Memento peut relire avec **Importer une sauvegarde JSON**.
- **Une note :** menu **…** de la note, puis **Exporter en Markdown** ou **Exporter en PDF**.
- **Un carnet sous forme de tableau :** menu **…** du carnet, puis **Exporter CSV**.

## Dépannage

- **Recalculer l’index :** quand la recherche par le sens oublie des notes.
- **Nettoyer les liens cassés :** retire les étiquettes et les liens qui pointent vers des notes supprimées.
- **Supprimer toutes les notes :** efface tout définitivement. Exportez d’abord.

## Google Calendar et Readwise

Dans **Paramètres → Intégrations**.

<p>
  <img src="../../../public/help/settings-integrations.webp" width="720" alt="Les paramètres Intégrations">
</p>

- **Google Calendar :** affiche les événements du jour ; **+ Note** prépare une note de réunion pour chacun. L’administrateur doit d’abord donner à Memento un accès à Google : voir [Administration](./administration.md).
- **Readwise :** collez votre jeton d’accès. Chaque livre devient une note avec ses surlignages, dans un carnet _Readwise_. **Synchroniser maintenant** récupère les nouveaux.
