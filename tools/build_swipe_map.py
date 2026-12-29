#!/usr/bin/env python3
"""algo-map.json -> swipe-map.json: only what Swipe needs to find albums near your
taste (artists with their main genre, who their fans also like, albums). NOBODY'S listening is in it: the
tastes, libraries and shelves stay behind. build_algo_map.py runs it at the end."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def run():
    m = json.load(open(os.path.join(ROOT, 'algo-map.json'), encoding='utf-8'))
    out = {'mains': [g['name'] for g in m['mains']], 'artists': [a[:4] + [m['subs'][a[4]]['g']] for a in m['artists']], 'links': m['links'], 'albums': [a[:7] for a in m['albums']]}
    p = os.path.join(ROOT, 'swipe-map.json')
    json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('swipe-map.json', os.path.getsize(p))
    # Eric's own YouTube plays, apart from the map: only the app's Eric reads it (swipe-taste.js),
    # and his profile's lists are filled from it (sdSeedYouTube, app.js). Everything he plays, on the map or not.
    own, src = {}, os.path.join(ROOT, 'personas', 'library', 'eric.json')
    if os.path.exists(src):
        arts = json.load(open(src, encoding='utf-8'))['artists']
        by = {a[2]: a for a in m['albums']}; at = {a[0]: a for a in m['artists']}
        rows = sorted(((x, i, r) for r in arts for x, i in zip(r['albums'], r.get('ids', []))), key=lambda t: -t[0][1])
        genre = lambda i: m['mains'][m['subs'][at[i][4]]['g']]['name'] if i in at else ''
        own['eric'] = {'artists': [[r['name'], r['ids'][0][2] if r.get('ids') else 0, r['plays'], r['lately']] for r in arts],
                       # title, artist, album id, artist id, picture, year, genre, plays
                       'albums': [[x[0], r['name'], i[0], i[2], i[1], by[i[0]][5] if i[0] in by else 0, genre(i[2]), x[1]] for x, i, r in rows]}
    json.dump(own, open(os.path.join(ROOT, 'swipe-own.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
if __name__ == '__main__': run()
