# Tests

```bash
node --test "tests/*.test.js"
```

Needs Node 22 or newer and nothing else. The tests also run on every pull request and every push to `main`
(`.github/workflows/tests.yml`).

- They run the real `index.html`, `trends-pdf.js` and `app.js` against a small stand-in for the page, a clock the test controls and a
  pretend GitHub. Nothing touches the network or a real backup. Layout, styling and offline caching are not covered.
- `fixtures/` holds data written by older versions of the app. When a release changes what gets saved, add a new
  fixture; don't edit the old ones.
- A test marked `todo` describes a known bug. It fails without failing the run. Remove the `todo` in the same change
  that fixes the bug, so the bug can't come back unnoticed.
