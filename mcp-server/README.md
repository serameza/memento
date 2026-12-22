# Memento MCP server

Lets Claude, Cursor, n8n and any other [MCP](https://modelcontextprotocol.io) client work with your
Memento notes: 37 tools, each request limited to the notes of the person who created the key.

## Connect a client

Create a key in Memento, under _Settings → MCP_. The web app serves this server at `<your address>/mcp`
(Streamable HTTP).

```bash
claude mcp add --transport http memento http://localhost:3000/mcp --header "x-api-key: YOUR_KEY"
```

`Authorization: Bearer YOUR_KEY` works too, for clients that cannot send a custom header.

For a client that only starts local commands (stdio), with the Docker installation:

```json
{
  "mcpServers": {
    "memento": {
      "command": "docker",
      "args": [
        "compose",
        "-f",
        "/path/to/memento/docker-compose.yml",
        "exec",
        "-T",
        "-e",
        "MEMENTO_API_KEY=YOUR_KEY",
        "mcp",
        "node",
        "index.js"
      ]
    }
  }
}
```

In n8n, use an **MCP Client** node: transport _Streamable HTTP_, the same address, and a header
`x-api-key`. Ready-made workflows are in [`examples/n8n`](examples/n8n).

## Tools

| Subject             | Tools                                                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Notes               | `create_note` `get_notes` `get_note` `update_note` `append_to_note` `find_and_update_note` `search_notes` `move_note` `batch_move_notes` `toggle_pin` `toggle_archive` |
| Trash               | `delete_note` `trash_note` `restore_note` `get_trash` `batch_delete_notes`                                                                                             |
| Notebooks           | `create_notebook` `get_notebooks` `get_notebook` `update_notebook` `delete_notebook` `reorder_notebooks` `get_notebook_hierarchy`                                      |
| Labels              | `create_label` `get_labels` `update_label` `delete_label` `get_notes_by_label`                                                                                         |
| Reminders           | `get_due_reminders` `get_upcoming_reminders` `update_reminder`                                                                                                         |
| Links between notes | `find_similar_notes` `get_memory_echo_insights` `dismiss_memory_echo_insight`                                                                                          |
| Everything          | `export_notes` `import_notes` `get_note_statistics`                                                                                                                    |

No tool deletes a note for good: deleted notes go to the trash. `get_note` returns a `revision`; send it
back as `expectedRevision` when you update, and a note that changed in the meantime is not overwritten.

## Settings

| Variable           | Default               | Use                                          |
| ------------------ | --------------------- | -------------------------------------------- |
| `DATABASE_URL`     | required              | The database of the Memento app              |
| `MCP_MODE`         | stdio                 | `sse` starts the HTTP server                 |
| `PORT`             | 3001                  | HTTP port                                    |
| `MCP_REQUIRE_AUTH` | true                  | Refuse requests without a key                |
| `APP_BASE_URL`     | http://localhost:3000 | Address of the Memento app                   |
| `MCP_RATE_LIMIT`   | 100                   | Requests per person and per minute           |
| `MCP_LOG_LEVEL`    | info                  | `debug`, `info`, `warn`, `error` or `silent` |

The other settings are in [`config.js`](config.js).

## Development

```bash
npm ci
npx prisma generate
MCP_LOG_LEVEL=debug npm run dev   # HTTP server
npm test
```
