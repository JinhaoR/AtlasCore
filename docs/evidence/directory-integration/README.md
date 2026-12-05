# Firefox directory comparison

Each pair shows the Phase 2 directory before and after the visual pass. Both runs used Firefox 161.0.1, the bundled site collection, three staged additions and a separate unfinished edit. The temporary profiles used local fallback site icons for a consistent comparison.

The desktop viewport was 1440 × 915 CSS pixels at 100% Firefox zoom. The narrow viewport was 400 × 758 CSS pixels at 200%. Firefox captured the full page, so some narrow images extend below the fold. The directory captures show the pointer over the ChatGPT row. The menu captures show keyboard focus on **Pin to Home**. The category captures show the **AI** category and its parent navigation.

| Theme and viewport | Directory and pending edits | Site menu | Open category |
| --- | --- | --- | --- |
| Parchment · desktop | [Before](before/parchment-desktop-directory.png) · [After](after/parchment-desktop-directory.png) | [Before](before/parchment-desktop-menu.png) · [After](after/parchment-desktop-menu.png) | [Before](before/parchment-desktop-category.png) · [After](after/parchment-desktop-category.png) |
| Parchment · narrow | [Before](before/parchment-narrow-directory.png) · [After](after/parchment-narrow-directory.png) | [Before](before/parchment-narrow-menu.png) · [After](after/parchment-narrow-menu.png) | [Before](before/parchment-narrow-category.png) · [After](after/parchment-narrow-category.png) |
| Celestial · desktop | [Before](before/celestial-desktop-directory.png) · [After](after/celestial-desktop-directory.png) | [Before](before/celestial-desktop-menu.png) · [After](after/celestial-desktop-menu.png) | [Before](before/celestial-desktop-category.png) · [After](after/celestial-desktop-category.png) |
| Celestial · narrow | [Before](before/celestial-narrow-directory.png) · [After](after/celestial-narrow-directory.png) | [Before](before/celestial-narrow-menu.png) · [After](after/celestial-narrow-menu.png) | [Before](before/celestial-narrow-category.png) · [After](after/celestial-narrow-category.png) |

Firefox reported zero horizontal page overflow in all four layouts. The site row and its 32 × 32 px ellipsis target kept their bounds when the pointer entered. In each layout the open menu fit inside the viewport, and Escape returned keyboard focus to the ellipsis.

The extension build and 130 focused tests passed. The native site workflow opened a site from its row and from search, restored an unfinished edit alongside a pending batch, and confirmed all three additions after the real Vault wait. During an earlier run the search launch timed out once. Repeated runs also showed that startup could briefly disable category reordering during the fixture’s first drag. The fixture now waits for reordering to stay available across a polling interval before starting the drag.
