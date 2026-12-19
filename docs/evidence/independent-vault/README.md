# Independent Vault and direct site editing

Firefox 162.0.1 on Windows, development build, disposable profiles and
synthetic data. These are native screenshots of the extension. The development
fixture uses a 30-second Vault wait and a one-minute confirmation window.
The 24-hour acceptance example runs under an explicit clock in the
[Core tests](../../../packages/core/tests/independent-vault.test.mjs).

## Try the ordinary flow

1. Open [Preview Atlas.cmd](<../../../Preview Atlas.cmd>) for a fresh Firefox session.
   In **Sites**, choose **Add site**. Paste `https://archive.example/article`,
   choose a name and submit once. Check the [editor](add-site.png) and
   [time and View Vault link in Sites](sites.png).
2. Add a second site. Check [both waits](waiting.png), then reload Vault.
   No access starts at the end of a wait.
3. For the [combined example](vault.png), also submit a protected timing
   change, wait for the first three items, then add a third site. The header
   counts **3** ready decisions. **Confirm all (2)** changes the two ready
   sites. The settings change stays ready and the third site keeps waiting.
   Compare the [verified empty list](empty-vault.png).

![Two ready sites, a ready setting and a waiting site](vault.png)

## Other views

| Check | Captures |
| --- | --- |
| Long addresses and a busy Vault | [Parchment desktop](parchment-desktop-vault.png) and [compact window](parchment-compact-vault.png) |
| 320 CSS pixels | [Celestial Vault](celestial-narrow-vault.png) and [Oppenheimer editor](oppenheimer-narrow-add.png) |
| 200% zoom and short Home | [Oppenheimer Vault](oppenheimer-zoom-vault.png) and [Home at 1100 × 560](oppenheimer-short-home.png) |
| Temporary access and Journeys | [Active visit and waiting request](active-temporary.png) and [separate Journey controls](active-journeys.png) |
| Settings | [Access & protection](settings.png) and [Appearance](oppenheimer-animation.png) |

## Reproduce

From the repository root, build the development tree and run the isolated
scenarios. Use a fresh output directory for each comparison.

```powershell
npm.cmd --prefix extension run build
python -B extension/scripts/firefox_independent_vault.py .tools/independent/example
python -B extension/scripts/firefox_independent_vault.py .tools/independent/example --only-matrix
python -B extension/scripts/firefox_independent_vault.py .tools/independent/example --navigation-only
```

The matrix measures 1440 × 900, 760 × 740, 1100 × 560, 320 × 840 CSS pixels,
and 1400 × 900 at 200% zoom. It includes a new site becoming ready after
the bulk selection starts. The navigation scenario activates Vault from the
Firefox popup document, checks Back and Forward and exercises temporary visits.
The [Settings scenario](../../../extension/scripts/firefox_settings.py) covers
active Journeys, bookmark recovery and a Firefox process restart.

For an offline clock you can advance manually, see the
[interactive gallery](../../../extension/preview/README.md). Nothing in these
captures establishes a signed upgrade, rollback or live deployment.
