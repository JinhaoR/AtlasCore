# Firefox UI foundation comparison

Each pair shows the retained 0.3.3 add-on and the development build in Firefox 161.0 with isolated profiles and synthetic sites. Both runs use the same site workflow and request a 1440 × 1000 desktop window.

| Screen | Parchment | Celestial |
| --- | --- | --- |
| Add Site | [Before](before/add-parchment.png) · [After](after/add-parchment.png) | [Before](before/add-celestial.png) · [After](after/add-celestial.png) |
| Review | [Before](before/review-parchment.png) · [After](after/review-parchment.png) | [Before](before/review-celestial.png) · [After](after/review-celestial.png) |
| Vault, waiting | [Before](before/vault-parchment.png) · [After](after/vault-parchment.png) | [Before](before/vault-celestial.png) · [After](after/vault-celestial.png) |
| Settings, Appearance | [Before](before/settings-parchment.png) · [After](after/settings-parchment.png) | [Before](before/settings-celestial.png) · [After](after/settings-celestial.png) |

## What was exercised

- Opening Add Site focused Website. Name, Category, Pin to Home and Access were visible. Advanced addresses started closed. A pasted link produced a hostname-only edit that could be kept, reopened and reviewed.
- A protected site change stayed in All Sites for Review and Vault. Its old access stayed in effect through a real wait. Explicit confirmation applied it. Cancelling a second change left its site out of the allowed list.
- The Vault workflow survived reload and browser Back/Forward. The narrow, 200% zoom check kept its controls reachable. The timing workflow used the same Vault within Settings.
- Separate native theme checks covered a failed preference save and retry, cross-window changes and restart. Compass checks covered both themes at 140% desktop zoom, ordinary 1080p desktop sizing and document scrolling in a narrow viewport.

See the [UI conventions](../../ui-design.md) for sizing and the [development guide](../../development.md) for the Firefox commands.
