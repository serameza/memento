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

If you change the Embeddings model later, each person must click **Recalculate index** in **Settings → Data**. When the new model has a different size, Memento first shows you **Migrate & Re-index**: click it.

- **Fallback provider (optional):** a second provider, used by itself when the first one fails.
- **Open AI Test Panel:** sends a small request to each provider and shows its answer.

**AI Management** turns features on or off for everyone.

## Web search

In **Settings → Agent Tools**, choose what the agents and the assistant use to search the web: your own SearXNG server, Brave Search, or both. A Jina key is optional: it raises the number of pages agents can read.

## Google sign-in and Google Calendar

1. In the Google Cloud console, create an OAuth client of the “Web application” type. For the calendar, also enable the Google Calendar API.
2. Give it these redirect addresses, after the address of your Memento: `/api/auth/callback/google` and `/api/integrations/calendar/callback`.
3. Write its identifier and its secret in the `.env` file, in `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`, then restart Memento.

**Continue with Google** then appears on the sign-in page, and people can connect Google Calendar from **Settings → Integrations**.

## Follow the cost

**AI spend** counts every call to a model and its price, month by month. The text of the notes is never recorded there. When the price of a model is not known, type it in the table.

<p>
  <img src="../../public/help/admin-ai-spend.webp" width="720" alt="The AI spend page">
</p>

## Email

**Settings → Email Configuration** accepts Resend or an SMTP server. Without it, Memento works, but it cannot email the results of an agent or a link to reset a password. For a lost password, give a new one from **Users**.

## Published pages

**Published pages** lists what people have made public on your server, and lets you take a page offline. The pages that readers have reported are marked there.

## Update, back up, restore

These are done from the command line. See the README of the project.
