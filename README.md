# Life planner

Goals, roadmap, calendar, habits, vision board and journal, with a mountain that shows how far you've climbed. It runs in the browser with no server and no build step.

- **Your entries stay on your device**, in the browser's own storage. They are never in this repository.
- **Optional Google Drive backup** goes straight from your browser to the Google account you choose. It uses the `drive.file` permission, so it can only see files it created.
- **Two devices** connected to the same account are combined at each backup. The later change to each item wins.

## Put it online

In this repository: Settings → Pages → Deploy from a branch → `main`, `/ (root)` → Save. On a free GitHub plan the repository has to be public first.

Then follow `setup.html` on the site to turn on Drive backup.

## Files

| File | What it does |
| - | - |
| `index.html`, `app.css`, `app.js` | The page, its look, and all the sections |
| `mountain.js` | Draws the climb |
| `store.js` | Saves entries and photos, and combines copies from two devices |
| `backup.js` | Google sign-in and Drive backup |
| `setup.html`, `privacy.html`, `terms.html` | Backup setup guide, privacy policy and terms of service |
| `config.js` | Optional place for your Google sign-in ID |
| `sw.js`, `manifest.webmanifest` | Offline use and installing to a home screen |

To run it locally: `python3 -m http.server`, then open http://localhost:8000.
