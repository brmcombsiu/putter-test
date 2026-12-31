# Putter Test — Indoor Putting Comparison (PWA)

**Open / install on your phone:** https://brmcombsiu.github.io/putter-test/ (Chrome on Android → ⋮ → Add to Home screen / Install)

An offline tracker for an indoor putting test (two-disc pairs per station). Plain HTML/CSS/JS, so there is no build step. Data is saved on the phone in `localStorage`.

**Test grid:** your discs (2–8, default 5) × 4 distances (20/25/30/35 ft) × **2, 3 or 5 rounds**. With 5 discs that's **40, 60 or 100 pairs** (80, 120 or 200 putts). With **Settings → Distances** on 20 & 25 ft or 30 & 35 ft, a test is half of that.
**Scoring:** 1st-putt make = 2, 2nd-putt make = 1, both = 3. Max per disc: 3 × rounds per distance (6 / 9 / 15) and 12 × rounds in total (24 / 36 / 60), or 6 × rounds (12 / 18 / 30) in a two-distance test.

**Version:** shown in **ⓘ About** and at the bottom of **Settings** (current: v1.25.0). **ⓘ** in the header opens About & getting started; it also opens by itself the first time the app is used.

Default discs: JK Pro Aviar · KC Pro Aviar · Gateway Wizard · Dynamic Discs Judge · Discraft Focus. Change them in **Settings**.

## Files

```
index.html             app shell (tabs: Entry, Standings, Trends, Feel, Settings; the log opens from Settings)
styles.css             dark, high-contrast UI
app.js                 all logic: state, scoring, rotation, charts, export/import, keep-awake
trends-pdf.js          builds the Trends PDF report (its own small PDF writer, no libraries)
sw.js                  service worker (caches the app shell for offline use)
manifest.webmanifest   install metadata
icons/                 app icons (SVG + 192/512 PNG + maskable)
build-single.py        bundles everything into dist/putter-test.html
```

## Using it

**Maximized (full screen) mode:** the app opens maximized, with the header and tab bar hidden. The first tap also asks Chrome for real full screen, which hides the phone's status and navigation bars, and locks the rotation (sideways by default).
- When the phone leaves full screen (the screen turns off, you switch apps or use the back gesture), the app stays maximized. Your next tap goes back to full screen and re-locks the rotation, and that same tap still counts (e.g. logging a putt). Chrome only allows full screen from a tap, so it can't come back on its own.
- Tap **⤡** to get the header and tabs back, or **⤢** in the header to maximize again.
- **Settings → Screen & display:** *Start maximized*, *Screen rotation in full screen* (lock sideways, lock upright or don't lock), and which side the outcome buttons go on when sideways.

**Sideways (landscape) layout:** turn the phone sideways and the Entry screen splits in two. The four big outcome buttons and Spit-out/Note sit on one side (right by default, for your right thumb). On the other side are the slot map, disc/distance/round buttons, Undo and the 2 / 3 / 5 Rounds buttons.
- When maximized with up to 5 discs, everything fits on one screen on most phones. With 6 or more discs the disc buttons take two rows and the screen scrolls a little.
- When maximized, the timer, ⤡ and pop-up messages stay on the selector side, so they never cover the outcome buttons.
- With the header and tabs showing, the sideways screen is too short to fit everything, so it scrolls a little.

**Session timer:** counts up the minutes and seconds since your first score in the current test. It **stops on the last putt** (shown as 🏁 with your finish time) and starts again if you undo or delete a pair. A new test starts again at 0:00. It turns green while **Keep screen from timing out** is running. Standings shows the time and the average seconds per pair, and each saved test lists how long it took.
- **Tap the timer to pause it.** It turns solid amber with a pause sign and stops counting. It starts again when you log your next score, or when you tap it again. Paused time is left out of the test's time and the average per pair, and a pause survives closing the app.

**Test length (2 / 3 / 5 Rounds):** the buttons are next to Undo on the Entry screen and in **Settings → Test length**; each shows how many pairs that is.
- Rounds = how many times each disc is thrown from each distance. More rounds = more reliable, fewer = faster.
- Switching to fewer rounds deletes anything already logged in the dropped rounds (it asks first). The choice carries over to new tests.
- Trends scale every test to 60 points, so tests of any length compare fairly; saved tests shorter than 5 rounds are tagged (e.g. "2 rounds").

**Distances (20 & 25 ft, 30 & 35 ft, or all four):** tap **🏠 Indoors** or **🌳 Outdoors** above the outcome buttons on the Entry screen, or use **Settings → Distances** (the only place to pick all four). The lit one is the test you're logging: blue-green for indoors, pink for outdoors. Use 20 & 25 ft indoors in a small room, and 30 & 35 ft when you can get outside.
- Together they make a full comparison, because each distance counts equally in the all-time score. Throw the same discs in both.
- Under the league night pick, Trends says when one half has fallen behind, and about how many tests of it would even things out.
- If the current test has putts from the distances you drop, switching saves it to Trends (as partial if it isn't finished; it asks first) and starts a new test. Nothing is deleted. The choice carries over to new tests; saved tests don't change.
- A saved test with putts from 20 and 25 ft only counts as **short range**, also if it was a full test saved early, and one from 30 and 35 ft only as **long range**. Short range scores look better and long range scores worse, so Trends compares each kind of test only with its own kind (see [Statistics](#statistics-trends)).

**Entry tab (the default screen)**
- The line at the top shows your progress and running totals across all discs, e.g. "37/100 pairs · 68% made (50/74) · 1st 70%".
- Choose the **disc**, **distance** and **round** (R1–R5) with the big buttons, or tap any cell in the slot map at the top to jump straight there.
- Tap an outcome: **Both**, **1st Only**, **2nd Only** or **Miss Both**. The buttons have no point numbers, so there's nothing extra to read mid-session.
- Optional: before you tap the outcome, turn on **Spit-out** or add a **Note** (the buttons below the outcome buttons). They are saved with that one entry and then clear.
- **Auto-advance** (on by default) jumps to the next *empty* slot. The default order walks the distances: every disc at 20 ft, then 25, 30 and 35 ft, then round 2 starts back at 20 ft. **Settings → Entering putts** has a second order that stays at one distance for all its rounds before moving on.
- **Random lead-off disc:** every round at every station starts with a randomly chosen disc. At each distance, each disc leads off once before any disc leads twice, and no disc leads two rounds in a row. After the lead-off disc, the order follows your disc list.
  - The line under the status shows the order (e.g. "25 ft, round 3 order: Focus → JK Aviar → …").
  - Tapping a distance jumps to that station's next disc.
  - **Settings → Reshuffle starting discs** draws a new random set.
- **Slot grid colours match the outcome buttons:** green = Both, blue = 1st Only, amber = 2nd Only, red = Miss Both (brighter versions of the button colours so small cells stay readable), with a legend under the grid. The entry log's point badges use the same colours. The selected slot has a white outline.
- **Slot grid:** the current station (distance) is highlighted as a blue band down its whole column with a solid blue "ft" label, the current disc's name is marked ▸, and the exact slot has a white outline.
- **Spit-out** belongs to the selected slot. On an empty slot, tap it before the outcome: it stays lit until you log that pair. On a logged pair it shows **Spit-out ✓** if the pair has one; tap it to add or remove the spit-out straight away (stats update, and Undo works). Changing a pair's outcome keeps its spit-out. A lit Spit-out is purple (so it never looks like an outcome button), and pairs with a spit-out get a small purple dot in the grid.
- **Undo** reverses the last change (including edits and deletes from the log) and puts you back on the slot you were on. It goes back up to 100 changes; changing the disc list, or dropping rounds that have putts in them, clears it. Tapping an outcome on a slot that's already filled replaces it, and Undo restores the old entry.
- **Keep screen from timing out** (on by default) keeps the phone awake while the app is open.
  - It uses Chrome's Wake Lock, which **only works when the app is opened from a secure web address**, e.g. the GitHub Pages install below. It does not work for a file opened from Downloads.
  - Otherwise, for example in a file opened from Downloads, it plays a tiny silent looping video behind the timer as a fallback. Many current phones ignore this, so the screen may still sleep.
  - A status line under the checkbox says which method is running. Any tap turns it back on if the phone dropped it.
  - If the screen still dims, either host the app (below), or raise **Settings → Display → Screen timeout** on the phone for the session. **Settings → Screen & display** shows which situation you're in.

**Standings tab → Your totals (all discs):** how you shot overall in this test, whatever the disc:
- % of all putts made (e.g. 136 of 200), 1st-putt %, 2nd-putt %, and points % (of the maximum for pairs logged)
- both made %, missed both %, and comeback % (2nd putt made after missing the 1st)
- longest streak of makes in a row, and spit-outs
- % made and 1st-putt % at each distance

**Standings tab:** below your totals, discs ranked by total points (out of 24, 36 or 60 for 2, 3 or 5 rounds):
- a card for each disc: 20/25/30/35 ft splits, 1st-putt makes (out of 8, 12 or 20), 1st-putt %, 2nd-putt makes, total %
- **Is the leader really better?** for this test (see [Statistics](#statistics-trends))
- a stacked bar chart of points by distance, a 1st-putt % chart (tap a bar in either for details), and a full table

Ties are broken by 1st-putt makes, then the feel score (Feel tab), then fewer spit-outs. While a disc is only partly logged, its percentages are based on the entries logged so far.

**Trends tab (all-time, across tests):** every test you save with **Save to Trends & start new test** adds to this. The league night pick and the rankings are always showing. Everything else is under **More statistics**, in sections you tap to open.
- **Throw at your next league night:** the putter to use, why, and how sure that is.
  - It's the best all-time score among the discs in your list that have been thrown from all four distances.
  - If fewer than two have been, it compares them from 20 and 25 ft instead, and says **short range only** (or from 30 and 35 ft, **long range only**).
  - If you have clearly more putts from 20 and 25 ft than from 30 and 35 ft (or the other way round), it says which to throw next.
  - *Clear pick* = at least 95% sure it beats every other one, *Likely your best* = at least 80%, *Close call* = below that, with the putters that could be just as good. *Early guess* = one of the putters compared has under 10 pairs, or too few from one of the distances.
  - In a close call it also says if a rival feels better to you (Feel tab).
- "Include current test" adds the unsaved test in progress. It changes the pick and everything below it. It's off by default because the per-test charts scale a half-finished test up to 60, which can look misleading.
- **Putter rankings:** score, 1st-putt %, 2nd-putt % and wins for each disc. Tap one for the rest: all-time score (out of 60) with its likely range, wins, average rank, best/worst, last-3 average, consistency (± pts between tests and ± % between rounds, lower = steadier), average feel, trend (points gained or lost per test), all-time 1st-putt %, spit-outs, and points %, 1st-putt % and 2nd-putt % at each distance.
- **Best at each distance:** the all-time leader at 20/25/30/35 ft, for points and for 1st putts.
- **Compare putters:** *Is the leader really better?* (see [Statistics](#statistics-trends)), score over time per disc, how steady each disc is (average, typical range and best-to-worst), a disc × distance heat map, and finishing places (how often each disc came 1st, 2nd, 3rd, lower). Tap any chart for details.
  - **Score over time:** one line per disc. Switch the metric between score, your overall make %, 1st-putt % or points % at any single distance, and tap a test to see every disc's value. Short range tests get their own dashed line and long range tests a dotted one.
- **Spit-outs:** how often each putter spits out (per 100 pairs), by distance and test by test, what share of your misses were spit-outs, and whether the difference between putters is real (see [Statistics](#statistics-trends)).
- **Your putting:**
  - **Your all-time totals (all discs):** % of every putt you've logged that went in, 1st/2nd-putt %, points %, by distance, number of tests, best test, latest test, and latest vs your earlier tests. The **"My overall make %"** option in the *Score over time* chart plots your overall % test by test, and each saved test lists "You 68% made".
  - **Your consistency:** test-to-test swing (how much your make % changes between tests), round-to-round swing (within a test), warm-up / fatigue (round 1 vs your last round), distance drop-off (make % lost per 5 ft), plus both-made %, missed-both %, comeback % and your longest streak. Round-by-round and pair stats are saved for tests from v1.7 on.
  - Charts of your make % per test (overall and per distance) and by round number.
- **When do you putt best?** Time of day, hour and day of the week (see [Statistics](#statistics-trends)).
- **Saved tests:** tap one to see its results, rename it or delete it.
- **Export Trends to PDF** (the button at the very end): makes a report of everything on this tab, on white Letter pages, and opens the share sheet (or saves it to Downloads). It works with no signal. It includes the unsaved test only if "Include current test" is on. Emoji in test or disc names are left out, because the PDF's fonts don't have them.
- Discs you've removed still show in Trends from the tests they were in, but are never the league night pick.

**Feel tab:** each disc is its own colour-coded card (tap to open or close), with Ratings and Details in separate boxes. Scores tell you which disc goes in most; feel tells you which one you'll trust in a league round.
- Rate each disc 1–5 (Poor → Great) on **Release**, **Grip & comfort**, **Flight** and **Confidence**. The average is the disc's **feel score**.
- **Quick tags** (Comfortable, Slick, Fades early, Rim too deep…), **Your 2 copies match?**, extra **spit-outs** you forgot to tag, and notes.
- At the top, a **verdict** compares score and feel (e.g. "Close call: A leads by only 2 of 60 pts… B feels better, so it's a fair pick too") and a table of score, 1st %, feel and spit-outs.
- Each disc card shows your ratings, tags and notes from earlier tests. Feel is saved with each test and shown in Trends.

**Automatic backup (off the phone):** Settings → *Automatic backup* copies all your data to a **private GitHub repository** you own, so you never have to export JSON by hand.
- **Setup, once per phone:**
  1. Create a private repository, e.g. `putter-data`.
  2. Create a fine-grained token at github.com/settings/personal-access-tokens/new. Under *Only select repositories*, pick that repository. Give it **Contents: Read and write**.
  3. Paste the repository name and the token into the app and tap **Connect**.
- **When it backs up:** about 20 seconds after your last change (at most once every 2 minutes), and straight away when a test finishes, when you save a test and start a new one, or when you leave the app with changes not backed up yet. When there's no signal, it catches up once you're back online.
- **What gets saved:** it writes one file, `putter-test-backup.json`. Each backup is a commit, so every earlier version stays in the repository's history.
- **When it won't back up automatically:**
  - Nothing changed since the last backup.
  - The phone has no putts and no saved tests (e.g. straight after *Erase everything*). It skips the backup without a message.
  - The phone has fewer saved tests than the backup (e.g. you deleted one). It pauses instead.
- **When it's paused:** a yellow **⏸ Backup paused** bar appears on the Entry screen. **Resume** (or **Back up now** in Settings) says what will happen and carries on. **Restore from backup** in Settings loads the backup onto the phone instead.
- **Two phones, one repository:** if another phone has backed up since, the app notices and combines the two instead of replacing the file.
  - Saved tests from either phone end up on both, each time that phone backs up.
  - A test still in progress on the other phone is saved here as a partial test, marked "(other phone)". The finished test replaces it later.
  - If both phones are in the same test (one loaded the other's backup), empty slots are filled in from the other phone. If a slot has different results on each, backup pauses until you choose.
  - Deleting a saved test only deletes it on that phone. Delete it on both, or the other phone puts it back in the backup.
  - Both phones need v1.16 or later. Older versions still overwrite.
- **Getting an older version back:** clearing the current test (*Start over without saving*) clears it from the next backup too. Every replaced version stays in the file's history on GitHub. **Restore from backup** only loads the latest one, so to go back further, download the older file from GitHub and use **Import JSON**.
- **New phone:** connect the same repository. The app offers to load the backup if the phone is empty or has fewer saved tests than the backup.
- **Token:** it's stored only on the phone, in a separate storage key. It never goes in backups or JSON exports, and it can only reach the repository you picked when you made it. If it expires, the status turns red; make a new token and connect again.

**Starting a new test:** the last putt opens Standings, with a green **🏁 Test complete · Save to Trends & start new** button at the end. The same button is on the Entry screen, where you can still **Undo** or fix a pair first. Any time, **Settings → This test** (the first card) has **Save to Trends & start new test** (you can name the test; an unfinished one is saved as *partial*) and **Start over without saving** (clears this test's putts and feel notes without adding it to Trends; saved tests stay).

**Settings tab:** each section is its own card: This test, Discs, Test length, Distances, Entering putts (Auto-advance, its order, the entry log), Starting discs, Screen & display (Keep screen from timing out, full screen, rotation, sideways layout), Automatic backup, Export & import files, and Reset. The version number and **Check for updates** are at the bottom.
- **Discs in this test:** add a disc (name plus an optional short button label), remove one (✕), rename one (✎) or move one up or down (▲▼).
  - List order sets the throwing order after each round's random lead-off disc.
  - Changes apply to the current test and carry over to new tests. Adding, removing or moving a disc also draws new random starting discs.
  - Removing a disc deletes its entries from the *current* test only; saved tests keep it.
  - Renaming a disc also renames it in saved history, so Trends keeps treating it as the same disc.
- **Entry log:** opens the log (‹ Settings takes you back).
  - Filter by disc or distance, and sort by newest or by slot.
  - Tap any entry to change its slot, either putt, spit-out or note, or to delete it.
- **Current test: every putt** (CSV, one row per pair) has the columns `Cycle, Putter Mold, Distance (ft), 1st Putt, 2nd Putt, Pair Points, Notes`. 1st/2nd Putt are `1` (make) or `0` (miss), and "Cycle" is the round number. Spit-outs are listed in Notes. It covers the current test only.
- **Export JSON** saves a full backup: the current test, feel notes, disc list, settings and all saved history. **Import JSON** replaces everything on the phone with one (it asks first). Backups from earlier versions still import.
- **All tests: summary** (CSV): one row per disc per saved test, plus the current test if it has putts (date the test started, rank, total, distance splits, 1st/2nd makes, spit-outs, ratings, notes). A distance with no putts is blank.
- **This test** (top of Settings): **Save to Trends & start new test** (name it, e.g. "Jan league night"; unfinished tests are saved as *partial*) or **Start over without saving**.
- **Reset** (bottom of Settings):
  - **Erase everything** wipes the current test *and* all history. You have to type `ERASE`. Your disc list, settings and backup connection stay.
- On Android, the exports open the share sheet, so you can send the file straight to Drive, Gmail or Sheets. If sharing isn't available, the file goes to Downloads.

> Unless you set up Automatic backup, data lives only in this browser on this phone, so export a JSON backup after each session. Clearing Chrome's site data or uninstalling the app erases it.

### Statistics (Trends)

- **When do you putt best?** Your make % by time of day (morning, afternoon, evening, late night), by hour, and by day of the week. Each figure is **adjusted for distance**: a time when you happened to putt more from 35 ft isn't marked down for it. The verdict only calls a time "a clear difference" when the gap is too big to be chance *and* there are at least 40 putts from at least two different days, so one good evening can't crown "evenings". Faded boxes and bars are single-day or small samples.
- **Is the leader really better?** For the top disc against each other disc: how sure you can be (%) that it truly putts better rather than just being luckier so far, and roughly how many more full tests would settle it. The Standings tab shows the same for the current test. Both need 10+ pairs for every disc that has been thrown, so Standings can't show it in a 2-round test (8 pairs per disc).
- **Spit-outs** are counted per 100 pairs. They include tagged pairs and the extras added on the Feel tab, except by distance, where only tagged pairs from tests saved with v1.14 or later count. The verdict compares putters with 10+ pairs and only says "a real difference" when gaps that big would come up by chance less than 5% of the time. If partial tests left some putters thrown more from long range than others, it says the comparison isn't fair yet instead. They don't affect the league night pick.
- **All-time scores** (out of 60) count every putt once, with each distance weighted equally, so a short partial test weighs less than a full one. Each score shows a *likely* range that narrows as you log more. Best, worst, last 3, wins, places, consistency between tests and the per-test trend only use tests that are at least half finished (or all tests, if none is). Trend needs 3+ tests. A disc not thrown from every distance yet ranks below the ones that were.
- **1st-putt % and 2nd-putt %** in the rankings count each distance equally too, so a winter of short putts doesn't inflate them. Your own all-time make % is the plain total; when your distances are uneven, **Distances evened out** shows it with each distance counting equally.
- **How sure** a comparison is depends most on the distance with the fewest putts, so that's where more putts help most.
- **Short range** (20–25 ft only), **long range** (30–35 ft only) and full tests all count toward all-time scores, because each distance is weighed separately. Figures that compare whole tests don't mix them: a disc's best, worst, last 3, swing and trend, and your best test and test-to-test swing, use whichever kind there is most of, and *latest vs before* uses tests like the latest one.
- **Your stats** include:
  - swings with a "luck alone" baseline (how much you'd vary even if your putting never changed)
  - warm-up/fatigue and latest-vs-earlier, each flagged when the change could be chance
  - distance drop-off across the distances you've putted from
  - **Momentum**: 1st-putt % after a make vs after a miss, compared within the same test so a good day doesn't look like momentum
- From v1.14 every saved test also stores its individual pairs (about 3 KB per test), so time of day is exact for new tests. Older tests count at the middle of the test for time of day, and are left out of Momentum.


## Run locally (computer)

You need any static file server. The service worker won't run from `file://`.

```bash
cd putter-test
python3 -m http.server 8080
# or: npx serve .
```

Open http://localhost:8080. For a phone-sized view, use Chrome DevTools → device toolbar.

## Quickest: single file on the phone (no hosting)

`dist/putter-test.html` is the whole app in one file. It isn't stored in this repository: make it with `python3 build-single.py`, and again after any change.
1. Copy it to the phone.
2. Open it from **Files → Downloads** and choose **Chrome**.
3. It works without signal, because the file itself is on the phone.

Limits:
- It isn't an installed app (no home-screen icon, service worker or **Check for updates**). Bookmark it or leave the tab open.
- **Chrome won't let a downloaded file keep the screen awake.** For that, use Option A below.
- Some Android file viewers won't let a page opened from Downloads keep data. If the yellow **"can't save data"** banner appears, keep the page open during the session, then **Export JSON** before closing and **Import JSON** next time.
- For a real installed app with more reliable saving, use one of the options below.

## Install on Android (Chrome → Add to Home screen)

Chrome only installs a PWA and runs its service worker over **HTTPS** (or `localhost`). Pick one of these:

### Option A: GitHub Pages (recommended, free, permanent)

This repository is already published at **https://brmcombsiu.github.io/putter-test/**. Any push to `main` updates it within a few minutes (see [Updating the app later](#updating-the-app-later)). Phones pick up the new version the next time the app opens or comes back to the screen with signal: it reloads itself once. **Settings → Check for updates** (bottom of Settings) forces it. The steps below are for setting it up from scratch.

This is the version that reliably keeps the screen on. Installed from the home screen it also opens straight into full screen (`"display": "fullscreen"` in the manifest). It locks sideways by default; change that in **Settings → Screen & display**.

1. Create a GitHub repo and push the contents of this folder to it, so `index.html` is at the repo root.
2. Go to repo **Settings → Pages → Build and deployment → Deploy from a branch**, choose `main` / `(root)`, and save.
3. After a minute, open `https://<your-user>.github.io/<repo>/` in **Chrome on your phone**.
4. Tap **⋮ → Add to Home screen → Install** (or accept the "Install app" prompt).
5. Open it once while you have signal. After that it works fully offline.

All paths are relative, so it works from a `/<repo>/` subpath. Netlify, Cloudflare Pages or any other static HTTPS host works the same way.

### Option B: USB from your computer (no hosting)
1. On the phone, turn on **Developer options → USB debugging**, then connect it to the computer.
2. On the computer, run the local server on port 8080 (see above).
3. In desktop Chrome, open `chrome://inspect/#devices` → **Port forwarding** → add `8080` → `localhost:8080`, and tick **Enable port forwarding**.
4. On the phone's Chrome, open `http://localhost:8080` → **⋮ → Add to Home screen**.
   - The installed app keeps working offline after you unplug.
   - Updates need the cable or a host again.

> Opening `http://192.168.x.x:8080` over Wi-Fi loads the page, but it is **not** a secure context. The service worker and install won't work, so offline use isn't guaranteed.

### Updating the app later
When you change any app file, bump both `CACHE` in `sw.js` (e.g. `putter-test-1.15.1`) and `APP_VERSION` in `app.js` (e.g. `1.15.1`), then redeploy. The two numbers must match, because **Check for updates** compares them. The phone picks up the new version the next time you open the app with signal, or come back to it, and reloads itself once. Your data stays, because it's stored separately from the cached files.

### Wrapping as a real APK (optional, later)
If you ever want a Play-style APK, the same folder can be wrapped with [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) (Trusted Web Activity) or Capacitor once it's hosted over HTTPS. You don't need either to use it day-to-day.

## Data format (JSON backup)

Shortened: a real backup also has a few bookkeeping fields, more settings, and per-round and feel results for each saved test.

```json
{
  "version": 3,
  "molds": [ { "name": "JK Pro Aviar", "short": "JK Aviar" }, "…" ],
  "starts": { "20": [2, 0, 4, 1, 3], "25": ["…"], "30": ["…"], "35": ["…"] },
  "entries": {
    "0-20-1": { "m": 0, "d": 20, "c": 1, "p1": true, "p2": false,
                "spit": false, "note": "", "ts": 1766200000000 }
  },
  "feel": [ { "clean": 4, "grip": 5, "flight": 3, "conf": 4, "tags": ["Grippy"], "matched": "Y", "extraSpits": 0, "notes": "" } ],
  "settings": { "autoAdvance": true, "order": "walk", "keepAwake": true, "includeCurrent": false, "autoMax": true, "rounds": 5 },
  "history": [
    { "id": "…", "label": "Jan league night", "start": 1766200000000, "end": 1766203600000, "n": 100, "rounds": 5, "slots": 100,
      "molds": [ { "name": "JK Pro Aviar", "short": "JK Aviar", "rank": 1, "total": 48, "n": 20,
                   "first": 16, "second": 16, "byDist": {"20": 15, "25": 13, "30": 11, "35": 9},
                   "nByDist": {"20": 5, "…": 5}, "firstByDist": {"20": 5, "…": 4},
                   "spits": 1, "clean": 4, "matched": "Y", "notes": "" } ],
      "pairs": [ [0, 0, 0, 1, 3], [24, 1, 0, 1, 1], "…" ] }
  ]
}
```

- `m` is the disc's position in `molds`, `d` is the distance in ft and `c` is the round.
- Each entry's key is `m-d-c`, so every slot holds at most one entry.
- A saved test's `pairs` (v1.14+) lists every pair in order: `[seconds after the first putt, disc index in that test's molds, distance index (0 = 20 ft), round, bits]`, where bits are 1 = 1st putt made, 2 = 2nd putt made, 4 = spit-out.
- `starts[d][c-1]` is the disc that leads off that round at that distance.
- `feel[].clean` is the **Release** rating.
- Saved tests store per-disc totals as well as `pairs`. In tests saved before v1.14 there are only totals, and `pairs` is `null`.
