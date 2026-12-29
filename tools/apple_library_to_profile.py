#!/usr/bin/env python3
"""
Someone's whole Apple Music library -> a profile for algo.html (2026-12-28).

  python -I tools/apple_library_to_profile.py "<Apple Music Library Tracks.json>" thomas

Reads the Tracks file of an Apple data download (privacy.apple.com) and keeps
only totals per artist, nothing per day or per song:
  plays   song plays, all time
  lately  plays of songs last heard in the export's final 12 months
  fav     liked songs / albums, + the 40 most played albums with 25+ plays
          (the same rule import.js uses)
  saved   songs in the library never played
  albums  [title, plays, lately, fav, saved] each, most played first (also tells
          same-named artists apart)
Writes personas/library/<id>.json; build_algo_map.py puts it on the map.
(apple_library_to_taste.py is the older, 28-album version for the app's shelf.)
"""
import json, os, re, sys
from collections import Counter, defaultdict

src, who = sys.argv[1], sys.argv[2]
T = json.load(open(src, encoding='utf-8'))
norm = lambda s: re.sub(r'\W+', '', (s or '').lower())
end = max(t.get('Last Played Date', '') for t in T)
since = str(int(end[:4]) - 1) + end[4:]
A, alb = defaultdict(Counter), Counter()
name, titles = defaultdict(Counter), defaultdict(lambda: defaultdict(Counter))
for t in T:
    if t.get('Content Type') != 'Song': continue
    a = t.get('Album Artist') or t.get('Artist') or ''
    if norm(a) in ('', 'variousartists', 'unknownartist'): a = t.get('Artist') or ''
    k = norm(a)
    if not k or k in ('variousartists', 'unknownartist'): continue
    n = t.get('Track Play Count') or 0
    name[k][a] += n + 1; al = titles[k][t.get('Album') or '']; al['plays'] += n; alb[k, t.get('Album')] += n
    A[k]['plays'] += n
    if t.get('Last Played Date', '') >= since: A[k]['lately'] += n; al['lately'] += n
    if not n: A[k]['saved'] += 1; al['saved'] += 1
    if t.get('Track Like Rating') == 'liked' or t.get('Album Like Rating') == 'liked' or t.get('Favorite Status - Track') or t.get('Favorite Status - Album'): A[k]['fav'] += 1; al['fav'] += 1
for (k, t), n in alb.most_common(40):
    if n >= 25: A[k]['fav'] += 3; titles[k][t or '']['fav'] += 3
rows = [{'name': name[k].most_common(1)[0][0], **{x: c[x] for x in ('plays', 'lately', 'fav', 'saved')}, 'albums': [[t, *(c2[x] for x in ('plays', 'lately', 'fav', 'saved'))] for t, c2 in sorted(titles[k].items(), key=lambda x: (-x[1]['plays'], -x[1]['fav'], -x[1]['saved'])) if t]} for k, c in A.items()]
rows.sort(key=lambda r: (-r['plays'], -r['saved']))
out = {'source': 'Apple Music', 'to': end[:10], 'songs': len(T), 'plays': sum(r['plays'] for r in rows), 'played': sum(1 for r in rows if r['plays']), 'artists': rows}
d = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'personas', 'library'); os.makedirs(d, exist_ok=True)
json.dump(out, open(os.path.join(d, who + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print({k: v for k, v in out.items() if k != 'artists'}, 'lately since', since[:10], {x: sum(1 for r in rows if r[x]) for x in ('plays', 'lately', 'fav', 'saved')}, '25+:', sum(r['plays'] >= 25 for r in rows))
