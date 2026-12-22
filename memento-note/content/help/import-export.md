# Import, export and other apps

Bring your old notes, and leave with everything whenever you like.

<p>
  <img src="../../public/help/settings-data.webp" width="720" alt="The Data settings" title="Settings → Data.">
</p>

## Import

In **Settings → Data**, click **Choose files**:

| From     | File                                         |
| -------- | -------------------------------------------- |
| Evernote | `.enex`                                      |
| Notion   | The `.zip` export, in Markdown format        |
| Others   | `.md` files (Obsidian, Bear and many others) |

Notebooks, labels, dates and images are kept. The notes are added to those you already have.

To import a spreadsheet, open a notebook, then **… → Import CSV**.

## Save a web page from your browser

**Memento Web Clipper** is an extension for Chrome. It keeps an article, or a passage you have selected, in the notebook of your choice.

To install it:

1. Take the folder `memento-note/extension` from the code of the project.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder.

To keep a page:

1. Sign in to Memento in the same browser.
2. Open the page and click the Memento icon. A panel opens on the side.
3. The first time, click the gear and give the address of your Memento.
4. Choose a notebook, then **Clip this page**, **Clip selection** or **Save link only**.
5. Read the title and the text, then click **Save to Memento**.

The note keeps a link to the original page.

## Export

- **Export everything:** one zip file with your notes in Markdown, their attachments and your brainstorms.
- **Export as JSON:** a technical copy that Memento can read again with **Import a JSON backup**.
- **One note:** menu **…** of the note, then **Export as Markdown** or **Export as PDF**.
- **One notebook as a table:** menu **…** of the notebook, then **Export CSV**.

## Maintenance

- **Recalculate index:** when search by meaning misses some notes.
- **Clean up broken links:** removes labels and links that point to deleted notes.
- **Delete All Notes:** erases everything for good. Export first.

## Google Calendar and Readwise

In **Settings → Integrations**.

<p>
  <img src="../../public/help/settings-integrations.webp" width="720" alt="The Integrations settings">
</p>

- **Google Calendar:** shows the events of the day; **+ Note** prepares a meeting note for each. The administrator must first give Memento a Google access: see [Administration](./administration.md).
- **Readwise:** paste your access token. Each book becomes a note with its highlights, in a _Readwise_ notebook. **Sync now** brings in the new ones.
