# Security

Please do not open a public issue for a vulnerability. Report it privately:

- with the **Report a vulnerability** button in the Security tab of this repository, or
- by e-mail to contact@memento-note.com.

Say which version you run, what an attacker can do, and how to reproduce it.

## How secrets are stored

- Account passwords: bcrypt. MCP keys and password reset links: SHA-256.
- API keys, the SMTP password and the tokens of Google Calendar, Gmail and Readwise: AES-256-GCM, with a key derived
  from `MASTER_ENCRYPTION_KEY` in `.env` ([crypto.ts](memento-note/lib/crypto.ts)). Without this key, Memento refuses to
  save them.
- Notes and uploaded files are not encrypted.

Versions before 1.2.2 stored the keys typed in _Admin → Settings_ and the integration tokens in clear. Version 1.2.2
encrypts them at its first start. The database backups made before that still contain them: delete those backups
when you no longer need them, or change the keys.

## Supported versions

Only the latest release receives fixes. The hosted service at memento-note.com runs the same code:
please test on your own server, never on other people's accounts.
