# Developer guide

Start with [development.md](development.md) for commands, code ownership and
which tests to run. [AGENTS.md](../AGENTS.md) gives the working rules for Codex.

| Topic | Read |
| --- | --- |
| Product rules and Core | [Foundation](foundation.md), [architecture](architecture.md) |
| Firefox integration | [Extension guide](../extension/README.md), [adapter](firefox-adapter.md) |
| Where to edit a Firefox UI element | [Editing guide](ui-editing.md), [UI map](ui-map.md), [design rules](ui-design.md), [architecture](ui-architecture.md), [gallery](../extension/preview/README.md) |
| Sites, drafts and Vault | [Draft editing](destination-polish.md), [scope rules](whitelist-scopes.md), [removals](whitelist-removal.md) |
| Home and bookmarks | [Home](home-organization.md), [everyday controls](everyday-controls.md) |
| Screenshots and original artwork | [Image gallery](screenshots/README.md) |
| Storage and recovery | [Reliability](firefox-storage-reliability.md), [backup](firefox-backup.md) |
| Colors, compass and your backgrounds | [Theme folder guide](../themes/README.md), [theme contract](themes.md) |
| Releases | [Version history](version-history.md), [release procedure](firefox-private-release.md) |

Core lives in `packages/core/`. Firefox integration, UI and tests live in
`extension/`. Shipped palettes, fonts and compass assets live in `themes/`.
`docs/evidence/` holds technical results used by the contracts and release tools.
The [version history](version-history.md) tracks releases.
