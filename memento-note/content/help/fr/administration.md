# Administration

Pour la personne qui a installé Memento : comptes, IA, e-mail.

Le premier compte créé est l’administrateur. Cliquez sur votre initiale en bas de la barre latérale, puis sur **Administration**.

<p>
  <img src="../../../public/help/admin.webp" width="720" alt="Le tableau de bord de l’administration">
</p>

## Comptes

**Utilisateurs** donne la liste des comptes. **Ajouter un utilisateur** en crée un.

<p>
  <img src="../../../public/help/admin-users.webp" width="720" alt="La page Utilisateurs">
</p>

Sur chaque ligne, trois boutons : donner un nouveau mot de passe, nommer la personne administrateur, supprimer le compte. Supprimer un compte supprime aussi ses notes.

## Fermer les inscriptions

Dans **Paramètres**, désactivez **Autoriser l'inscription publique**. Seul un administrateur peut alors ajouter des personnes.

<p>
  <img src="../../../public/help/admin-settings.webp" width="720" alt="Les paramètres de l’administration">
</p>

## Choisir l’IA

Dans **Paramètres → Configuration IA**, choisissez un fournisseur, une clé et un modèle pour chaque usage :

- **Étiquettes :** les étiquettes, les titres et les petites tâches.
- **Embeddings :** la recherche par le sens et Memory Echo.
- **Chat :** l’assistant et les agents.
- **Slides :** les présentations.

Pour tout garder sur votre propre machine, choisissez _Ollama_ ou _LM Studio_. Les étapes sont dans le README du projet, sous _Ajouter l’IA_.

Si vous changez plus tard le modèle d’Embeddings, chaque personne doit cliquer sur **Recalculer l’index** dans **Paramètres → Données**. Quand le nouveau modèle a une taille différente, Memento affiche d’abord **Migrer & Ré-indexer** : cliquez dessus.

- **Fournisseur de secours (optionnel) :** un deuxième fournisseur, utilisé automatiquement quand le premier est en échec.
- **Ouvrir le panneau de test IA :** envoie une petite demande à chaque fournisseur et affiche sa réponse.

**Gestion IA** active ou désactive des fonctionnalités pour tout le monde.

## Recherche web

Dans **Paramètres → Outils Agents**, choisissez ce que les agents et l’assistant utilisent pour chercher sur le web : votre propre serveur SearXNG, Brave Search ou les deux. Une clé Jina est facultative : elle augmente le nombre de pages que les agents peuvent lire.

## Connexion Google et Google Calendar

1. Dans la console Google Cloud, créez un client OAuth de type « Application Web ». Pour l’agenda, activez aussi l’API Google Calendar.
2. Donnez-lui ces adresses de redirection, à la suite de l’adresse de votre Memento : `/api/auth/callback/google` et `/api/integrations/calendar/callback`.
3. Écrivez son identifiant et son secret dans le fichier `.env`, dans `AUTH_GOOGLE_ID` et `AUTH_GOOGLE_SECRET`, puis redémarrez Memento.

**Continuer avec Google** apparaît alors sur la page de connexion, et chacun peut connecter Google Calendar depuis **Paramètres → Intégrations**.

## Suivre le coût

**Dépense IA** compte chaque appel à un modèle et son prix, mois par mois. Le texte des notes n’y est jamais enregistré. Quand le prix d’un modèle n’est pas connu, saisissez-le dans le tableau.

<p>
  <img src="../../../public/help/admin-ai-spend.webp" width="720" alt="La page Dépense IA">
</p>

## E-mail

**Paramètres → Configuration e-mail** accepte Resend ou un serveur SMTP. Sans cela, Memento fonctionne, mais il ne peut pas envoyer par e-mail les résultats d’un agent ni un lien pour réinitialiser un mot de passe. Pour un mot de passe perdu, donnez-en un nouveau depuis **Utilisateurs**.

## Pages publiées

**Pages publiées** donne la liste de ce que les personnes ont rendu public sur votre serveur, et vous permet de mettre une page hors ligne. Les pages que des lecteurs ont signalées y sont marquées.

## Mettre à jour, sauvegarder, restaurer

Cela se fait en ligne de commande. Voir le README du projet.
