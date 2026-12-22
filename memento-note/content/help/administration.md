# Administration

For the person who installed Memento: accounts, AI, email.

The first account created is the administrator. Click your initial at the bottom of the sidebar, then **Admin Dashboard**.

<p>
  <img src="../../public/help/admin.webp" width="720" alt="The administration dashboard">
</p>

## Accounts

**Users** lists the accounts. **Add User** creates one.

<p>
  <img src="../../public/help/admin-users.webp" width="720" alt="The Users page">
</p>

On each row, three buttons: give a new password, make the person an administrator, delete the account. Deleting an account also deletes its notes.

## Close registration

In **Settings**, turn off **Allow Public Registration**. Only an administrator can then add people.

<p>
  <img src="../../public/help/admin-settings.webp" width="720" alt="The administration settings">
</p>

## Choose the AI

In **Settings → AI Configuration**, choose a provider, a key and a model for each use:

- **Tags:** labels, titles and small tasks.
- **Embeddings:** search by meaning and Memory Echo.
- **Chat:** the assistant and the agents.
- **Slides:** presentations.

To keep everything on your own machine, choose _Ollama_ or _LM Studio_. The steps are in the README of the project, under _Add AI_.

If you change the Embeddings model later, each person must click **Recalculate index** in **Settings → Data**.

**AI Management** turns features on or off for everyone.

## Follow the cost

**AI spend** counts every call to a model and its price, month by month. The text of the notes is never recorded there.

<p>
  <img src="../../public/help/admin-ai-spend.webp" width="720" alt="The AI spend page">
</p>

## Email

**Settings → Email Configuration** accepts Resend or an SMTP server. Without it, Memento works, but it cannot email the results of an agent or a link to reset a password. For a lost password, give a new one from **Users**.

## Published pages

**Published pages** lists what people have made public on your server, and lets you take a page offline.

## Update, back up, restore

These are done from the command line. See the README of the project.
