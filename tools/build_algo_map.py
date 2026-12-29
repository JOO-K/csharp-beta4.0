#!/usr/bin/env python3
"""
Build the data behind algo.html (the picture of how Swipe picks).

  python tools/build_algo_map.py            # crawl (cached) + layout + covers
  python tools/build_algo_map.py --crawl    # only the crawl

  1. CRAWL   artists: everyone in personas/, Deezer's artist chart for every
             genre, then the artists those link to. For each one: who its fans
             also like (artist/<id>/related) and its most-fanned albums.
             About 9 requests a second (Deezer allows 50 per 5s), ~8 minutes the
             first time; kept in tools/.algo_cache.json, so it can be stopped
             and restarted.
  2. LAYOUT  the "fans also like" links pulled into 3D (attract along links,
             push apart from random others), so near = shared listeners.
             Nothing is placed by hand and genre is not used.
  3. GENRES  a second place for every album: its sub-genre's disc, inside its
             genre's circle (algo_genres.py tags, genre_places() below), all
             balls in 3D: volume = how many albums, distance = how little two
             genres overlap (shared listeners, artists who are both).
  4. COVERS  one 32px tile per album in one sheet, images/algo-covers.webp.

Writes algo-map.json. Popularity in it = Deezer's fan counts (real).
"""
import csv, io, json, os, re, sys, threading, time, unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', '.algo_cache.json')
MAX_ARTISTS, PER_ARTIST, TILE = 1800, 3, 32
JUNK = re.compile(r'karaoke|tribute|\bcovers?\b|\bremix(es|ed)?\b|greatest hits|\bbest of\b|the essential|anthology|'
                  r'\bcollection\b|\bhits\b|\blive\b|\bunplugged\b|\bdemos\b|(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}', re.I)

C = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}
S = requests.Session()
S.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=32))
lock, nxt = threading.Lock(), [0.0]

def dz(path):
    if path in C: return C[path]
    for n in range(5):
        with lock:
            at = max(time.time(), nxt[0]); nxt[0] = at + .108
        time.sleep(max(0, at - time.time()))
        try: d = S.get('https://api.deezer.com/' + path, timeout=12).json()
        except Exception: time.sleep(1 + n); continue
        if 'error' in d:
            if d['error'].get('code') == 4: time.sleep(2 + n); continue      # quota
            d = {}
        rows = d.get('data')
        if rows is not None: d = [slim(r) for r in rows]
        C[path] = d
        return d
    return []

def slim(r):
    keep = ('id', 'name', 'nb_fan', 'title', 'fans', 'genre_id', 'release_date', 'record_type', 'md5_image')
    return {k: r[k] for k in keep if k in r}

def save():
    json.dump(dict(C), open(CACHE + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False)
    os.replace(CACHE + '.tmp', CACHE)

def many(paths):
    with ThreadPoolExecutor(6) as ex: return list(ex.map(dz, paths))

norm = lambda s: re.sub(r'\W+', '', s.lower())

def tastes():
    """persona id -> [artist names, in rank order]"""
    out = {}
    for f in sorted(os.listdir(os.path.join(ROOT, 'personas', 'taste'))):
        lines = [l for l in open(os.path.join(ROOT, 'personas', 'taste', f), encoding='utf-8-sig') if l.strip() and not l.startswith('#')]
        names = []
        for r in csv.DictReader(lines):
            if r['artist'] not in names: names.append(r['artist'])
        out[f[:-4]] = names
    return out

def find(name):
    m = re.search(r'#(\d+)$', name)
    if m: return dz('artist/' + m.group(1))
    hits = dz('search/artist?limit=10&q=' + requests.utils.quote(name)) or []
    same = [h for h in hits if norm(h['name']) == norm(name)] or [h for h in hits if h['name'].lower() == name.lower()]
    return max(same, key=lambda h: h.get('nb_fan', 0)) if same else None

LIB_PLAYS = 25            # an artist from a library export gets a place on the map at this many plays
def libraries():
    d = os.path.join(ROOT, 'personas', 'library')
    return {f[:-5]: json.load(open(os.path.join(d, f), encoding='utf-8')) for f in sorted(os.listdir(d)) if f.endswith('.json')} if os.path.isdir(d) else {}

bare = lambda t: norm(re.sub(r'[\(\[].*?[\)\]]|\s-\s(EP|Single)$', '', ''.join(c for c in unicodedata.normalize('NFKD', t or '') if not unicodedata.combining(c))))      # Piñata = Pinata
def radio(i):
    """Deezer has no fans-also-like for some artists (Crush): who its radio plays next to them instead."""
    path = 'radio-artists/%d' % i
    if path not in C:
        with lock: at = max(time.time(), nxt[0]); nxt[0] = at + .108
        time.sleep(max(0, at - time.time()))
        try: d = S.get('https://api.deezer.com/artist/%d/radio?limit=40' % i, timeout=12).json().get('data', [])
        except Exception: return []
        C[path] = [{'id': k, 'name': v} for k, v in {x['artist']['id']: x['artist']['name'] for x in d}.items() if k != i]
    return C[path]
def find_lib(r):
    """One library artist -> [Deezer artist]. Same-named artists are told apart by
    whose albums are in the library; a name Deezer spells differently (The Black
    Skirts) is found through the album; 'A & B' falls back to A and B."""
    want = {bare(t[0]) for t in r['albums']} - {''}
    hits = dz('search/artist?limit=10&q=' + requests.utils.quote(r['name'])) or []
    same = sorted((h for h in hits if norm(h['name']) == norm(r['name'])), key=lambda h: -h.get('nb_fan', 0))[:4]
    if same:
        got = [(len(want & {bare(a['title']) for a in dz('artist/%d/albums?limit=60' % h['id']) or []}), h.get('nb_fan', 0), h) for h in same]
        best = max(got, key=lambda x: x[:2])
        if best[0]: return [best[2]]
    parts = [p for p in re.split(r'\s*(?:,|&| x | feat\.? | with )\s*', r['name']) if p]
    if len(parts) > 1:                                   # a duo Deezer files under its members
        hs = [h for h in (find(p) for p in parts) if h and want & {bare(a['title']) for a in dz('artist/%d/albums?limit=60' % h['id']) or []}]
        if hs: return hs
    for t in [x[0] for x in r['albums'][:2]]:
        path = 'search/album?limit=8&q=' + requests.utils.quote(r['name'] + ' ' + re.sub(r'[\(\[].*?[\)\]]', '', t).strip())
        if path not in C:
            dz_raw = S.get('https://api.deezer.com/' + path, timeout=12).json() if not time.sleep(.2) else {}
            C[path] = [[a['artist']['id'], a['artist']['name'], a['title']] for a in dz_raw.get('data', []) if a.get('artist')]
        for i, nm, ti in C[path]:
            if bare(ti) == bare(t) and norm(nm) != 'variousartists': return [slim(dz('artist/%d' % i))]
    if same and same[0].get('nb_fan', 0) >= 200: return [same[0]]
    if len(parts) > 1: return [h for h in (find(p) for p in parts) if h and h.get('nb_fan', 0) >= 200]
    return [same[0]] if same else []

lib_plays = lambda p: libraries()[p]['plays']
lib_min = lambda p: libraries()[p].get('min')

def crawl():
    T, info, mine = tastes(), {}, []
    names = list(dict.fromkeys(n for l in T.values() for n in l))
    with ThreadPoolExecutor(6) as ex: found = dict(zip(names, ex.map(find, names)))
    for n, a in found.items():
        if a and a.get('id'): info[a['id']] = a; mine.append(a['id'])
        else: print('not on Deezer:', n)
    genres = [g for g in dz('genre') if g['id']]
    charts = many(['chart/%d/artists?limit=50' % g['id'] for g in genres])
    order = list(dict.fromkeys(mine))
    for depth in range(50):                     # round robin over the genres
        for ch in charts:
            if depth < len(ch): info.setdefault(ch[depth]['id'], ch[depth]); order.append(ch[depth]['id'])
    order = list(dict.fromkeys(order))[:900]
    for a in many(['artist/%d/related?limit=20' % i for i in mine]):          # everyone next to a persona's artists
        for r in a: info[r['id']] = {**info.get(r['id'], {}), **r}; order.append(r['id'])
    order = list(dict.fromkeys(order))
    print(len(order), 'artists to start', flush=True)
    done = {}
    while True:
        todo = [i for i in order if i not in done][:200]
        if not todo:
            if len(order) >= MAX_ARTISTS: break
            votes = Counter(r['id'] for l in done.values() for r in l if r['id'] not in done)
            new = [i for i, _ in votes.most_common(min(200, MAX_ARTISTS - len(order)))]
            if not new: break
            order += new; continue
        for i, l in zip(todo, many(['artist/%d/related?limit=20' % i for i in todo])):
            done[i] = l or []
            for r in done[i]: info[r['id']] = {**info.get(r['id'], {}), **r}
        save(); print('links', len(done), '/', max(MAX_ARTISTS, len(order)), flush=True)
    # libraries last, so they add to the map without moving who else is on it
    global LIB; LIB = {}
    for p, lib in libraries().items():
        rows = [r for r in lib['artists'] if r['plays'] >= lib.get('min', LIB_PLAYS) or r['fav']]
        with ThreadPoolExecutor(6) as ex: hits = list(ex.map(find_lib, rows))
        save(); print(p, 'library:', len(rows), 'artists,', sum(1 for h in hits if not h), 'not on Deezer:', [r['name'] for r, h in zip(rows, hits) if not h][:40], flush=True)
        LIB[p] = [(r, [h['id'] for h in hs if h.get('id')]) for r, hs in zip(rows, hits)]
        new = [h for hs in hits for h in hs if h.get('id')]
        for h in new: info[h['id']] = {**h, **info.get(h['id'], {})}
        new = [i for i in dict.fromkeys(h['id'] for h in new) if i not in done]; order += new
        for i, l in zip(new, many(['artist/%d/related?limit=20' % i for i in new])): done[i] = l or []
        quiet = [i for i in dict.fromkeys(h['id'] for hs in hits for h in hs if h.get('id')) if not done.get(i)]
        with ThreadPoolExecutor(6) as ex:
            for i, l in zip(quiet, ex.map(radio, quiet)): done[i] = l
        for i in new + quiet:
            for r in done[i]: info[r['id']] = {**info.get(r['id'], {}), **r}
        if len(rows) < 100:                                          # a short list of likes: the artists next to theirs come too, or their corner is empty
            more = [i for i in dict.fromkeys(r['id'] for i in dict.fromkeys(h['id'] for hs in hits for h in hs if h.get('id')) for r in done.get(i, [])) if i not in done]
            order += more
            for i, l in zip(more, many(['artist/%d/related?limit=20' % i for i in more])):
                done[i] = l or []
                for r in done[i]: info[r['id']] = {**info.get(r['id'], {}), **r}
            new += more
        save(); print(p, len(quiet), 'linked by radio,', len(new), 'new on the map', flush=True)
        """BRIDGES: a library artist nobody on the map links to would be an island and
        be dropped, so the artists between them and the rest come along."""
        import networkx as nx
        for step in range(3):
            on = set(order); G = nx.Graph([(i, r['id']) for i in order for r in done.get(i, []) if r['id'] in on])
            big = max(nx.connected_components(G), key=len); lone = [i for i in dict.fromkeys(h['id'] for hs in hits for h in hs if h.get('id')) if i not in big]
            isles = [c for c in nx.connected_components(G) if c is not big and c & set(lone)] + [{i} for i in lone if i not in G]
            add = Counter()
            for c in isles:
                v = Counter(r['id'] for i in c for r in done.get(i, []) if r['id'] not in on)
                for i, _ in v.most_common(6): add[i] += 1
            new = list(add)
            print(p, 'off the map:', len(lone), 'bridges:', len(new), flush=True)
            if not new: break
            order += new
            for i, l in zip(new, many(['artist/%d/related?limit=20' % i for i in new])):
                done[i] = l or []
                for r in done[i]: info[r['id']] = {**info.get(r['id'], {}), **r}
            save()
    for a in range(0, len(order), 200):
        many(['artist/%d/albums?limit=60' % i for i in order[a:a + 200]])
        save(); print('albums', a + 200, flush=True)
    bare = [i for i in order if 'nb_fan' not in info[i]]
    for i, a in zip(bare, many(['artist/%d' % i for i in bare])): info[i] = {**info[i], **slim(a)}
    save()
    return order, info, done, T, found, {g['id']: g['name'] for g in genres}

def layout(n, edges, dim=3, epochs=420, seed=4):
    """UMAP's idea in numpy: links attract, random pairs repel, cooling down."""
    import numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sla
    rng = np.random.default_rng(seed)
    E = np.array(edges); W = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)).tocsr(); W = W + W.T
    d = np.asarray(W.sum(1)).ravel() + 1e-6; Dh = sp.diags(d ** -.5)
    _, v = sla.eigsh(Dh @ W @ Dh, k=dim + 1, which='LA', v0=np.ones(n))
    X = v[:, :dim]; X = (X - X.mean(0)) / X.std(0) * 4 + rng.normal(0, .4, (n, dim))
    a, b = E[:, 0], E[:, 1]; pull = (14 / np.maximum(np.maximum(d[a], d[b]), 14))[:, None]
    for ep in range(epochs):
        lr = 1.0 * (1 - ep / epochs)
        D = X[a] - X[b]; r2 = (D * D).sum(1, keepdims=True)
        r = np.sqrt(r2) + 1e-6
        g = D / r * np.clip(r - .5, 0, 4) / (1 + .25 * r2) * .10 * pull      # links let go at .5 so groups stay open
        F = np.zeros_like(X); np.add.at(F, a, -g); np.add.at(F, b, g)
        for _ in range(12):
            j = rng.integers(0, n, n); D = X - X[j]; r2 = (D * D).sum(1, keepdims=True)
            F += np.clip(2 * D / ((.08 + r2) * (1 + .3 * r2)), -4, 4) * .34
        X += np.clip(F, -3, 3) * lr - X * .004 * lr
    X -= np.median(X, 0)
    r = np.linalg.norm(X, axis=1); cap = np.percentile(r, 96)       # reel in the few that drift off
    X *= np.where(r > cap, (cap + (r - cap) * .25) / np.maximum(r, 1e-6), 1)[:, None]
    return X / cap

def spread_out(R, near, loose, seed=0, steps=900):
    """Balls in 3D whose distance says how much they overlap (near: 1 = most, 0 = none).
    Wanted distance = (r1 + r2) * loose(near); found by stress majorisation from
    many random starts, so nothing is placed by hand."""
    import numpy as np
    n = len(R); R = np.asarray(R, float); rng = np.random.default_rng(seed)
    if n == 1: return np.zeros((1, 3))
    want = (R[:, None] + R[None]) * loose(np.asarray(near, float)); np.fill_diagonal(want, 0)
    W = 1 / np.maximum(want, 1e-6) ** 2 * (.3 + np.asarray(near)); np.fill_diagonal(W, 0)
    V = np.diag(W.sum(1)) - W; Vi = np.linalg.pinv(V); best = (1e18, None)
    for _ in range(16):
        P = rng.normal(0, want.mean(), (n, 3))
        for _ in range(steps // 4):
            d = np.linalg.norm(P[:, None] - P[None], axis=2) + 1e-9; B = -W * want / d; np.fill_diagonal(B, 0); np.fill_diagonal(B, -B.sum(1)); P = Vi @ B @ P
        d = np.linalg.norm(P[:, None] - P[None], axis=2); c = (W * (d - want) ** 2).sum()
        if c < best[0]: best = (c, P)
    return best[1]

def genre_places(ids, albums, info, links, tags):
    """-> genres [{name, x, y, z, r, n, near}], subs [{g, name, x, y, z, r, n}], sub of each artist, xyz of each album (in row order)"""
    import numpy as np
    keys = sorted({t[:2] for t in tags.values()}); K = {k: n for n, k in enumerate(keys)}
    mains = sorted({k[0] for k in keys}); at = {a: n for n, a in enumerate(ids)}; G = np.array([mains.index(k[0]) for k in keys])
    so = [K[tags[i][:2]] for i in ids]
    N = np.zeros(len(keys))
    for i in ids: N[so[at[i]]] += len(albums[i])
    """OVERLAP of two sub-genres (or genres): fans-also-like links between their
    artists, plus artists who belong to both (their 2nd-4th tags), each against
    what two groups of that size would share by chance."""
    def overlap(of, m, also):
        L = np.zeros((m, m)); T = np.zeros((m, m))
        for i in ids:
            for r in links[i]:
                if r['id'] in at: L[of[at[i]], of[at[r['id']]]] += 1
            for k in also(i): T[of[at[i]], k] += 1
        out = np.zeros((m, m))
        for M in (L + L.T, T + T.T): d = M.sum(1) + 1; out += M / np.sqrt(np.outer(d, d))
        np.fill_diagonal(out, 0); return out
    As = overlap(so, len(keys), lambda i: [K[tuple(k.split('|'))] for k in tags[i][3] if tuple(k.split('|')) in K])
    Am = overlap([int(G[x]) for x in so], len(mains), lambda i: {mains.index(k.split('|')[0]) for k in tags[i][3]} - {mains.index(tags[i][0])})
    grade = lambda A: np.sqrt(A / (A.max() or 1))
    R = np.cbrt(N) + .5; pos = np.zeros((len(keys), 3)); big = np.zeros(len(mains))
    for g in range(len(mains)):                                      # sub-genres in their genre
        s = np.where(G == g)[0]; p = spread_out(R[s], grade(As[np.ix_(s, s)]), lambda a: 1.75 - .7 * a, seed=g)
        for _ in range(400):                                         # apart, then centred
            D = p[None] - p[:, None]; d = np.linalg.norm(D, axis=2) + 1e-9; o = np.clip(R[s][:, None] + R[s][None] - d, 0, None); np.fill_diagonal(o, 0)
            p = p - (D / d[:, :, None] * o[:, :, None]).sum(1) * .3
            e = np.linalg.norm(p, axis=1) + R[s]; far = e.argmax(); p = p - p[far] / (np.linalg.norm(p[far]) + 1e-9) * .03
        pos[s] = p; big[g] = (np.linalg.norm(p, axis=1) + R[s]).max() * 1.03
    near = grade(Am); C = spread_out(big, near, lambda a: 2.0 - 1.15 * a, seed=11)      # most overlap = the balls cross a little; none = a ball apart
    C -= C.mean(0); _, _, ax = np.linalg.svd(C - C.mean(0), full_matrices=False); C = C @ ax.T[:, [0, 2, 1]]    # longest way across the screen, shortest up
    rng = np.random.default_rng(5)
    for _ in range(3):                                               # turn each genre so its sub-genres face their relatives
        for g in range(len(mains)):
            s, o = np.where(G == g)[0], np.where(G != g)[0]; w = C[G[o]] + pos[o]; base = pos[s].copy(); top = (1e18, base)
            for t in range(160):
                q, r = np.linalg.qr(rng.normal(size=(3, 3))); T = base if t == 0 else base @ (q * np.sign(np.diag(r)))
                c = (As[np.ix_(s, o)] * np.linalg.norm((T + C[g])[:, None] - w[None], axis=2)).sum()
                if c < top[0]: top = (c, T)
            pos[s] = top[1]
    d = np.linalg.norm(C[:, None] - C[None], axis=2); u = np.triu_indices(len(mains), 1); rk = lambda v: v.argsort().argsort()
    print('genre overlap vs distance (in ball sizes; -1 = perfect), rank correlation %.2f' % np.corrcoef(rk(near[u]), rk((d / (big[:, None] + big[None]))[u]))[0, 1])
    lo, hi = (C - big[:, None]).min(0), (C + big[:, None]).max(0); C -= (lo + hi) / 2; P = C[G] + pos; h = (hi - lo) / 2
    f = min(1.35 / max(h[0], h[2]), .9 / h[1]); C *= f; P *= f
    count, xyz = Counter(), {}
    for i in sorted(ids, key=lambda i: -info[i].get('nb_fan', 0)):   # best known in the middle, filling outward
        for k in range(len(albums[i])):
            s = so[at[i]]; n = count[s]; count[s] += 1
            r = np.cbrt((n + .5) / N[s]) * R[s] * f * .97; c = 1 - 2 * ((n * .7548777 + .5) % 1); q = n * 2.399963; e = np.sqrt(1 - c * c)
            xyz[i, k] = P[s] + r * np.array([e * np.cos(q), c, e * np.sin(q)])
    rd = lambda v: round(float(v), 4); at3 = lambda p: dict(zip('xyz', map(rd, p)))
    return ([{'name': m, **at3(C[g]), 'r': rd(big[g] * f), 'n': int(N[G == g].sum()), 'near': [mains[j] for j in Am[g].argsort()[::-1][:3] if Am[g][j] > 0]} for g, m in enumerate(mains)],
            [{'g': int(G[n]), 'name': k[1], **at3(P[n]), 'r': rd(R[n] * f), 'n': int(N[n])} for n, k in enumerate(keys)],
            so, [[rd(v) for v in xyz[i, k]] for i in ids for k in range(len(albums[i]))])

def mixes(ids, tags, mains, subs):
    """-> mix [[artist, their other sub-genre, its share in %]], cross [the genre each sub-genre also belongs to, or -1]"""
    import algo_genres
    at = {mains[s['g']]['name'] + '|' + s['name']: n for n, s in enumerate(subs)}; name = {n: k for k, n in at.items()}
    mix = [[n, at[tags[i][4][0]], round(tags[i][4][1] * 100)] for n, i in enumerate(ids) if tags[i][4]]
    return mix, [subs[at[c[0]]]['g'] if (c := algo_genres.CROSS.get(name[n])) and c[0] in at else -1 for n in range(len(subs))]

def main():
    order, info, links, T, found, gname = crawl()
    if '--crawl' in sys.argv: return
    import numpy as np, networkx as nx
    from PIL import Image
    """ALBUMS THAT ARE SOMEBODY'S (for "Only yours"): a library's own albums and the
    demo people's shelves get a place even when they aren't an artist's biggest."""
    own, OWN_PLAYS, likes = {}, 10, set()                            # likes = (artist, title) from a list without plays: a single counts there
    for p, lib in LIB.items():
        for r, hs in lib:
            for h in hs:
                for t in r['albums']:
                    if t[1] >= (lib_min(p) or OWN_PLAYS) or t[3]: own.setdefault(h, {}).setdefault(bare(t[0]), t[1])
                    if (t[3] and not lib_plays(p)) or lib_min(p): likes.add((h, bare(t[0])))
    js = open(os.path.join(ROOT, 'personas.js'), encoding='utf-8').read()
    shelves = {p['id']: [a.get('deezerId') for a in p['albums']] for p in json.JSONDecoder().raw_decode(js[js.index('window.PERSONAS = [') + 18:])[0]}
    shelf_ids = {x for l in shelves.values() for x in l}
    albums = {}
    for i in order:
        seen, l = set(), []
        for al in sorted(dz('artist/%d/albums?limit=60' % i) or [], key=lambda x: -x.get('fans', 0)):
            k = norm(re.sub(r'[\(\[].*?[\)\]]', '', al['title']))
            if al.get('record_type') not in ('album', 'ep') or JUNK.search(al['title']) or k in seen or not al.get('md5_image'): continue
            seen.add(k); l.append(al)
        full = [x for x in l if x['record_type'] == 'album']
        albums[i] = (full or l)[:PER_ARTIST]
        if not albums[i] and i in own:                              # only singles there: better than leaving them out
            albums[i] = [x for x in sorted(dz('artist/%d/albums?limit=60' % i) or [], key=lambda x: -x.get('fans', 0)) if x.get('md5_image') and not JUNK.search(x['title'])][:2]
        seen, more = {bare(x['title']) for x in albums[i]}, []
        for al in sorted(dz('artist/%d/albums?limit=60' % i) or [], key=lambda x: -x.get('fans', 0)):
            k = bare(al['title'])
            if al.get('md5_image') and k and k not in seen and (al.get('record_type') != 'single' or (i, k) in likes) and (al['id'] in shelf_ids or k in own.get(i, {})): seen.add(k); more.append(al)
        albums[i] = albums[i] + sorted(more, key=lambda x: (x['id'] not in shelf_ids, -own.get(i, {}).get(bare(x['title']), 0)))[:9 if any(i == a for a, _ in likes) else 5]
    ids = [i for i in order if albums[i]]
    at = {a: n for n, a in enumerate(ids)}
    E = [(at[i], at[r['id']]) for i in ids for r in links[i] if r['id'] in at and r['id'] != i]
    G = nx.Graph(E); big = max(nx.connected_components(G), key=len)     # islands have no place on the map
    ids = [i for n, i in enumerate(ids) if n in big]; at = {a: n for n, a in enumerate(ids)}
    E = [(at[i], at[r['id']]) for i in ids for r in links[i] if r['id'] in at and r['id'] != i]
    X = layout(len(ids), E)
    com = nx.community.louvain_communities(nx.Graph(E), resolution=1.6, seed=3)
    cid = np.zeros(len(ids), int)
    com = sorted(com, key=len, reverse=True)
    for c, m in enumerate(com): cid[list(m)] = c
    rng = np.random.default_rng(1)
    rows, tiles = [], []
    for n, i in enumerate(ids):
        for k, al in enumerate(albums[i]):
            off = rng.normal(0, 1, 3); off *= (.0 if k == 0 else .03) / np.linalg.norm(off)
            p = X[n] + off
            rows.append([n, al['title'], al['id'], al.get('fans', 0), al.get('genre_id', 0),
                         int((al.get('release_date') or '0')[:4] or 0), al['md5_image'], *[round(float(v), 4) for v in p]])
            tiles.append(al['md5_image'])
    def cover(md5):
        fn = os.path.join(ROOT, 'tools', '.algo_covers', md5 + '.jpg')
        if not os.path.exists(fn):
            for _ in range(3):
                try:
                    r = S.get('https://cdn-images.dzcdn.net/images/cover/%s/56x56-000000-80-0-0.jpg' % md5, timeout=10)
                    if r.ok: open(fn, 'wb').write(r.content); break
                except Exception: time.sleep(.5)
        try: return Image.open(fn).convert('RGB').resize((TILE, TILE), Image.LANCZOS)
        except Exception: return Image.new('RGB', (TILE, TILE), (60, 60, 60))
    os.makedirs(os.path.join(ROOT, 'tools', '.algo_covers'), exist_ok=True)
    with ThreadPoolExecutor(24) as ex: ims = list(ex.map(cover, tiles))
    cols = int(np.ceil(np.sqrt(len(ims)))); sheet = Image.new('RGB', (cols * TILE, cols * TILE))
    for n, im in enumerate(ims):
        sheet.paste(im, (n % cols * TILE, n // cols * TILE))
        # the point's colour: the cover's average, weighted to its saturated parts
        px = np.asarray(im, float).reshape(-1, 3); w = (px.max(1) - px.min(1)) + 12
        rows[n].append('%02x%02x%02x' % tuple(int(v) for v in (px * w[:, None]).sum(0) / w.sum()))
    sheet.save(os.path.join(ROOT, 'images', 'algo-covers.webp'), quality=72, method=6)
    groups = []
    for c, m in enumerate(com):
        m = [x for x in m]
        g = Counter(al.get('genre_id', 0) for x in m for al in albums[ids[x]] if al.get('genre_id', 0) > 0).most_common(1)
        top = sorted(m, key=lambda x: -info[ids[x]].get('nb_fan', 0))[:3]
        groups.append({'n': len(m), 'genre': gname.get(g[0][0], '') if g else '', 'top': [info[ids[x]]['name'] for x in top],
                       'at': [round(float(v), 4) for v in np.median(X[m], 0)]})
    who = {p: [[found[n]['id'] if found.get(n) else 0, re.sub(r'#\d+$', '', n)] for n in l] for p, l in T.items()}
    library = {}
    for p, lib in libraries().items():
        tot = {}
        for r, hs in LIB[p]:
            for h in hs:
                if h in at:
                    o = tot.setdefault(at[h], [0, 0, 0, 0])
                    for k, x in enumerate(('plays', 'lately', 'fav', 'saved')): o[k] += r[x] / len(hs)
        rows_ = sorted(([a, *[round(v, 1) for v in o]] for a, o in tot.items()), key=lambda r: (-r[1], -r[3]))
        library[p] = {**{k: lib[k] for k in ('source', 'to', 'songs', 'plays', 'played')}, 'on': round(sum(r[1] for r in rows_)), 'artists': rows_}
        if lib.get('min'): library[p]['off'] = [[r['name'], r['plays'], r['lately']] for r, hs in LIB[p] if not any(h in at for h in hs)]   # no place on the map: the page asks Deezer who is near them
        print(p, 'on the map:', len(rows_), 'artists,', library[p]['on'], 'of', lib['plays'], 'plays; off it:', [r['name'] for r, hs in LIB[p] if not any(h in at for h in hs)][:30])
        rec = {}
        for n, r in enumerate(rows): rec.setdefault((r[0], bare(r[1])), n)
        al = {}
        for r, hs in LIB[p]:
            for t in r['albums']:
                n = next((rec[at[h], bare(t[0])] for h in hs if h in at and (at[h], bare(t[0])) in rec), None)
                if n is not None: o = al.setdefault(n, [0, 0, 0, 0]); al[n] = [x + y for x, y in zip(o, t[1:])]
        library[p]['albums'] = sorted(([n, *v] for n, v in al.items()), key=lambda r: (-r[1], -r[3]))
        print(p, 'albums on the map:', len(al), 'with', sum(v[0] for v in al.values()), 'plays')
    byal = {r[2]: n for n, r in enumerate(rows)}
    shelf = {p: [byal[x] for x in l if x in byal] for p, l in shelves.items()}
    print('shelves on the map:', {p: '%d of %d' % (len(shelf[p]), len(l)) for p, l in shelves.items()})
    import algo_genres
    tags, _ = algo_genres.tag(ids, albums, links, gname)
    mains, subs, so, gxyz = genre_places(ids, albums, info, links, tags)
    mix, cross = mixes(ids, tags, mains, subs)
    out = {'mains': mains, 'subs': subs, 'mix': mix, 'cross': cross, 'place': gxyz, 'built': time.strftime('%Y-%m-%d'), 'cols': cols, 'tile': TILE, 'genres': gname, 'groups': groups, 'tastes': who, 'library': library, 'shelf': shelf,
           'artists': [[i, info[i]['name'], info[i].get('nb_fan', 0), int(cid[n]), so[n], tags[i][2]] for n, i in enumerate(ids)],
           'links': [[at[r['id']] for r in links[i] if r['id'] in at and r['id'] != i] for i in ids],
           'radio': [n for n, i in enumerate(ids) if not C.get('artist/%d/related?limit=20' % i)], 'albums': rows}      # radio = no fans-also-like list, linked by radio instead
    json.dump(out, open(os.path.join(ROOT, 'algo-map.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    import build_swipe_map; build_swipe_map.run()
    print(len(ids), 'artists', len(rows), 'albums', len(E), 'links', len(com), 'groups')
    for g in mains: print(' ', g['name'], g['n'], 'near', g['near'], [(s['name'], s['n']) for s in subs if mains[s['g']] is g])
    print(sum(1 for i in ids if not tags[i][2]), 'artists from playlists, the rest from their links')

    for p, l in who.items(): print(' ', p, 'missing:', [n for i, n in l if i not in at])

if __name__ == '__main__':
    sys.modules['build_algo_map'] = sys.modules['__main__']      # algo_genres.py shares this run's cache
    main()
