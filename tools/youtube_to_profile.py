#!/usr/bin/env python3
"""
YouTube music plays -> a profile for algo.html (2026-12-28, Eric's: "i listen on youtube").

  python tools/youtube_to_profile.py eric

Reads personas/library/<id>-youtube.txt (gitignored), one artist a line:
  artist|plays|plays in the last year|song*plays;song*plays
Eric's is his Google Takeout watch history (Jan 2021 - Dec 2026, ads left out) joined with what was
read off YouTube's history page; re-uploads credited to the real artist. The raw history isn't kept. YouTube has no albums, so each song is looked up on
Deezer. Writes personas/library/<id>.json; build_algo_map.py does the rest.
"""
import json, os, re, sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_algo_map as M
import algo_genres as G
who = sys.argv[1]; D = os.path.join(M.ROOT, 'personas', 'library')
key = lambda s: M.norm(M.bare(s) and re.sub(r'[\(\[].*?[\)\]]', '', s))
def album(job):
    a, t = job; path = 'yt2/' + a + '|' + t
    if path not in M.C:
        hits = []
        for q in ('artist:"%s" track:"%s"' % (a, t), a + ' ' + t):
            hits = [h for h in (G.raw('search/track?limit=15&q=' + M.requests.utils.quote(q)) or []) if M.norm(h.get('artist', {}).get('name')) == M.norm(a) and key(t)[:12] in key(h.get('title', ''))]
            if hits: break
        # the record it came out on, not a best-of or a live set
        hits.sort(key=lambda h: (bool(M.JUNK.search(h['album']['title'])), key(h['title']) != key(t)))
        M.C[path] = [hits[0]['album']['title'], hits[0]['album']['id'], hits[0]['album'].get('md5_image') or '', hits[0]['artist']['id']] if hits else ''
    return M.C[path]
rows = []
for l in open(os.path.join(D, who + '-youtube.txt'), encoding='utf-8').read().strip().split('\n'):
    a, p, y, songs = l.split('|'); rows.append((a, int(p), int(y), [(s.rsplit('*', 1)[0], int(s.rsplit('*', 1)[1])) for s in songs.split(';') if s]))
jobs = [(a, t) for a, _, _, ss in rows for t, _ in ss]
with ThreadPoolExecutor(6) as ex: got = dict(zip(jobs, ex.map(album, jobs)))
M.save(); out = []
for a, p, y, ss in rows:
    al, ids = Counter(), {}
    for t, n in ss:
        if got[a, t]: al[got[a, t][0]] += n; ids[got[a, t][0]] = got[a, t][1:]
    out.append({'name': a, 'plays': p, 'lately': y, 'fav': 0, 'saved': 0, 'albums': [[t, n, round(n * y / p), 0, 0] for t, n in al.most_common()],
                'ids': [ids[t] for t, _ in al.most_common()]})      # [album, picture, artist] beside each album
out.sort(key=lambda r: -r['plays'])
json.dump({'source': 'YouTube', 'to': '2026-12-28', 'songs': len(jobs), 'plays': sum(r['plays'] for r in out), 'played': len(out), 'min': 3, 'artists': out}, open(os.path.join(D, who + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(out), 'artists;', sum(1 for j in jobs if got[j]), 'of', len(jobs), 'songs found; not:', [j for j in jobs if not got[j]][:40])
