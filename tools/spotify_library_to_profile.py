#!/usr/bin/env python3
"""
A Spotify YourLibrary.json (Account data download) -> a profile for algo.html (2026-12-28).

  python -I tools/spotify_library_to_profile.py "<YourLibrary.json>" tyler

That file only lists what somebody liked: no play counts, no dates. So each
artist / album gets `fav` = its liked songs (+1 for a saved album or a followed
artist) and everything else is 0. Same shape as apple_library_to_profile.py.
Writes personas/library/<id>.json (gitignored); build_algo_map.py does the rest.
"""
import json, os, re, sys
from collections import Counter, defaultdict
src, who = sys.argv[1], sys.argv[2]
D = json.load(open(src, encoding='utf-8-sig'))
norm = lambda s: re.sub(r'\W+', '', (s or '').lower())
name, fav, titles = {}, Counter(), defaultdict(Counter)
def add(a, t=None):
    k = norm(a)
    if not k: return
    name.setdefault(k, a); fav[k] += 1
    if t: titles[k][t] += 1
for t in D.get('tracks', []): add(t.get('artist'), t.get('album'))
for t in D.get('albums', []): add(t.get('artist'), t.get('album'))
for t in D.get('artists', []): add(t.get('name'))
rows = [{'name': name[k], 'plays': 0, 'lately': 0, 'fav': n, 'saved': 0, 'albums': [[t, 0, 0, c, 0] for t, c in titles[k].most_common()]} for k, n in fav.most_common()]
out = {'source': 'Spotify', 'to': '', 'songs': len(D.get('tracks', [])), 'plays': 0, 'played': 0, 'artists': rows}
d = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'personas', 'library'); os.makedirs(d, exist_ok=True)
json.dump(out, open(os.path.join(d, who + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(out['songs'], 'liked songs,', len(rows), 'artists:', [(r['name'], r['fav']) for r in rows])
