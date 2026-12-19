# AtlasCore

Atlas helps me use the web on purpose. It adds a little space between wanting
to visit a site and spending the next hour there.

## How it works, and why

The idea is simple: decide what you want easy access to when you're thinking
clearly, then let those decisions guide your browsing.

- **Whitelist:** sites you can open freely.
- **Blacklist:** sites you've chosen to block.
- **Greylist:** everything else. Wait, then explicitly start a limited period
  of access. The deadline doesn't keep moving as you browse.
- **Vault:** a waiting period and confirmation for adding permissions or
  changing protected settings. Removing an existing Whitelist permission can
  take effect after review without waiting.

Journeys let normal sign-in redirects work without permanently allowing every
site involved. Pins, bookmarks and themes make things easier to use; they don't
grant access. AtlasCore makes the decisions, and the Firefox extension carries
them out. It's a tool for keeping your own intentions, not a replacement for
Firefox's security or a way to control someone else's browsing.

In the development build, **Sites → Add site** starts one wait per submission.
Open **Vault** to confirm a ready site or several at once. Settings have a
separate confirmation. **Temporary access** handles short visits.
See the [workflow and upgrade notes](docs/independent-vault.md) and
[Firefox examples](docs/evidence/independent-vault/README.md).

## Get it for Firefox

Follow the short [Firefox setup guide](extension/README.md#build-and-load) to
build Atlas and load it through Firefox's **Load Temporary Add-on** option.
Temporary installs last until Firefox closes. For everyday use, install a
Mozilla-signed `.xpi` supplied by the project maintainer.

## Start here to change the UI

On Windows, double-click [Preview Atlas.cmd](<Preview Atlas.cmd>) in the repository
root. It rebuilds the current checkout and opens Home with Oppenheimer selected
in a fresh Firefox profile. Leave the console open while you explore. Close the
preview Firefox window to discard the session, then double-click again after
editing. No signature or changes to your everyday profile are needed.

For a new checkout, use a current Node 24 (24.4 or newer) and Firefox 140+
and run the two [dependency installation commands](extension/README.md#build-and-load)
once. The launcher uses the project's local `web-ext`.

Follow [Add site from its label to its handler](docs/ui-editing.md) or
[look up a control](docs/ui-map.md). The [interactive preview](extension/preview/README.md)
uses the production controls at desktop and narrow widths. See the
[design rules](docs/ui-design.md) and [Firefox comparisons](docs/evidence/ui-clarity/README.md).

## How it's made

This project is developed mostly with Codex. I provide the direction, test it
in daily use, and shape the philosophy and design of the application.

Browse the [screenshots and Parchment artwork](docs/screenshots/README.md). For code and build commands, start with the [developer guide](docs/README.md).
