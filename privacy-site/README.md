# Hello Campus — Standalone Privacy Policy Site (Netlify)

Static, zero-build, production-ready Privacy Policy site for **Hello Campus** (`com.hellocampus.mobile`), configured for **Netlify**.

## Files

- `index.html` — Complete, responsive Privacy Policy page (`v1.1.0`, `Last Updated: December 14, 2026`).
- `styles.css` — Hello Campus brand styling (`#B8F500`, `#F8F8F5`, `#171717`), Light & Dark themes, responsive desktop/tablet/mobile layout, print styles.
- `script.js` — Lightweight external script for theme toggling (CSP-compliant, zero inline JS).
- `netlify.toml` — Zero-build `publish = "."`, `/privacy` & `/privacy-policy` rewrites (`200`), and strict security headers.
- `robots.txt` — Allows Google Play crawler access.

## Live Site & Contact Details

- **Live URL:** `https://helpful-sopapillas-529b0b.netlify.app/`
- **Data Controller / Developer:** `Gunachandru Sakthivel`
- **Privacy Contact Email:** `techmcarvscas@gmail.com`

## Deploy Options

1. **Netlify Drag & Drop:** Drop the `privacy-site` folder into Netlify Deploys for `helpful-sopapillas-529b0b`.
2. **Netlify Git Integration:** Connect repository and set:
   - **Base directory:** `privacy-site`
   - **Build command:** _(leave empty)_
   - **Publish directory:** `.`
