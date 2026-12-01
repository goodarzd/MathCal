# MathCal for the web

The browser version of MathCal. It runs on any phone (iPhone or Android), tablet or computer.
It has the same rules, scoring, Standard/Junior versions, calendar, streaks, trophies and badges as the iPhone app.

- No build step: it's plain HTML, CSS and JavaScript.
- Scores are saved in each player's browser (localStorage), so they stay on that phone.
- Players can add it to their home screen (Safari: Share → Add to Home Screen; Chrome on Android: ⋮ → Add to Home screen). It then opens full screen with the MathCal icon.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page |
| `css/style.css` | The "Root Date" look, light and dark |
| `js/logic.js` | Game rules, scoring and the answer finder (a port of the iOS `Core` folder) |
| `js/store.js` | Scores, tries, streaks, trophies, badges, ranks |
| `js/app.js` | The screens |
| `js/solver-worker.js` | Runs the answer finder in the background |
| `sw.js`, `manifest.webmanifest`, `icons/` | Home-screen install and offline support |
| `CNAME` | Tells GitHub Pages to use `www.mathcalapp.com` |
| `tests/logic.test.js` | The iPhone app's tests, ported |

## Try it on this Mac

```bash
python3 -m http.server 8765 --directory web
```

Then open http://localhost:8765.

## Run the tests

From the `web` folder:

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/logic.test.js
```

## Publish on GitHub Pages at www.mathcalapp.com

1. Create a **public** repository on github.com, for example `mathcal`.
2. Upload **the contents of this `web` folder** (not the folder itself) to the repository's root, so `index.html` and `CNAME` sit at the top level. Use **Add file → Upload files** and drag in everything, including the `css`, `js` and `icons` folders.
   - In Finder, press ⌘⇧. to show the hidden `.nojekyll` file so you can drag it in too.
3. In the repository, open **Settings → Pages**. Choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then **Save**.
4. On the same page, check that **Custom domain** shows `www.mathcalapp.com`. If it doesn't, type it in and save.
5. In GoDaddy, go to **My Products → mathcalapp.com → DNS**:
   - Delete the existing **A** record for `@` (GoDaddy's "Parked" page) and the existing **CNAME** for `www`.
   - Add four **A** records, each with Name `@`, one for each of these values: `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`.
   - Add one **CNAME** record: Name `www`, Value `YOUR-GITHUB-USERNAME.github.io`.
6. Wait for the DNS to update. It can take a few minutes or up to a few hours, and GitHub's Pages page shows a green tick when it's done. Then tick **Enforce HTTPS**.
7. Optional but recommended: verify the domain in your GitHub account under **Settings → Pages → Add a domain**, so no one else can use it on GitHub.

### Updating the site later

Upload the changed files to the same repository again (or `git push`). The site updates in about a minute.
