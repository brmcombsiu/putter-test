#!/usr/bin/env python3
"""Bundle index.html + styles.css + trends-pdf.js + app.js into one file: dist/putter-test.html.
Open that file straight from a phone's Downloads, with no server needed (no install/service worker)."""
import base64, pathlib, re

root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()
css = (root / 'styles.css').read_text()
js = (root / 'trends-pdf.js').read_text() + '\n' + (root / 'app.js').read_text()
svg = base64.b64encode((root / 'icons/icon.svg').read_bytes()).decode()

html = html.replace('<html lang="en">', '<html lang="en" data-standalone-file>', 1)
html = re.sub(r'\s*<link rel="manifest"[^>]*>', '', html)
html = re.sub(r'\s*<link rel="apple-touch-icon"[^>]*>', '', html)
html = html.replace('href="icons/icon.svg"', f'href="data:image/svg+xml;base64,{svg}"')
html = html.replace('<link rel="stylesheet" href="styles.css">', f'<style>\n{css}\n</style>')
html = html.replace('<script src="trends-pdf.js" defer></script>\n', '')
html = html.replace('<script src="app.js" defer></script>', f'<script>\n{js.replace("</script", "<\\/script")}\n</script>')
assert 'styles.css' not in html and 'src="' not in html.split('<script>')[0]

out = root / 'dist' / 'putter-test.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html)
print(f'wrote {out} ({out.stat().st_size // 1024} KB)')
