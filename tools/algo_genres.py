#!/usr/bin/env python3
"""
Which of OUR genres / sub-genres (SD_GENRE_TREE, screens.js) each artist on the
algorithm map belongs to. Used by build_algo_map.py; alone it prints a report.

  Evidence: genrelists.js has one Deezer playlist per sub-genre. An artist's
  share of a playlist's tracks is a vote for that sub-genre. A main genre that
  disagrees with the genre Deezer files the artist's albums under counts for less.
  A playlist mostly about artists who aren't on the map says little about the few
  who are (the surf rock one had Queen), so it counts by how much of it is here.
  A sub-genre our tree lists under two genres gets ONE home (where most of its
  artists lean); one with fewer than MIN_SUB artists is folded into the next best.
  Artists in no playlist take the vote of the artists they are linked to, in
  rounds (guess = 1), so every artist gets a place and the page can say which.
"""
import json, os, re, sys
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_algo_map as M

# Deezer's own genre names -> ours: what an album's label says about the main genre
DZ = {'Rap/Hip Hop': ['Hip-Hop'], 'Alternative': ['Alternative', 'Indie', 'Punk'], 'Pop': ['Pop'], 'Electro': ['Electronic'], 'Dance': ['Electronic'],
      'Rock': ['Rock', 'Punk', 'Alternative'], 'R&B': ['R&B'], 'Soul & Funk': ['R&B'], 'Folk': ['Folk', 'Indie'], 'Jazz': ['Jazz'], 'Metal': ['Metal'],
      'Country': ['Country'], 'Classical': ['Classical'], 'Films/Games': ['Soundtrack', 'Classical'], 'Blues': ['Rock', 'R&B'], 'Reggae': ['World'],
      'African Music': ['World'], 'Latin Music': ['World'], 'Brazilian Music': ['World'], 'Asian Music': ['Pop', 'Hip-Hop', 'R&B']}
MIN_SUB = 4
MIX = .3                                                         # a second genre counts from this share up
# 0 = the playlist isn't what its name says: 'Surf rock' is general rock (Stones, AC/DC, Green Day), 'Asian Music' is a third Stray Kids
VAGUE = {'World|Asian Music': 0, 'Rock|Surf rock': 0, 'Hip-Hop|Experimental': .5}
ASIAN = {'Pop|K-Pop', 'Pop|J-pop', 'Pop|City pop', 'Hip-Hop|Korean', 'Rock|J-rock', 'World|Asian Music'}

# set by hand: the playlists and links put these in the wrong genre (Justice was R&B, A. G. Cook Pop, Ratatat Experimental)
FIXED = {6404: 'Electronic|Electro', 7850510: 'Electronic|Hyperpop', 6058: 'Electronic|Electro',
         # Eric's YouTube, 12-28: the ones the guess got plainly wrong
         9222: 'Electronic|Electro', 4657: 'Indie|Indie Folk', 76053262: 'Electronic|UK Garage', 844: 'Electronic|Trip-hop', 119: 'Rock|Hard rock',
         1336977: 'Pop|J-pop', 210: 'Rock|Hard rock', 816: 'Rock|Hard rock', 1049: 'Alternative|Art pop', 3106771: 'Electronic|Electro', 140: 'Electronic|Trance',
         4651125: 'Soundtrack|Video game', 280497: 'Soundtrack|Video game', 4776190: 'Soundtrack|Video game', 1284809: 'Soundtrack|Video game', 4837025: 'Soundtrack|Video game', 14308247: 'Soundtrack|Video game',
         13626429: 'Soundtrack|Anime', 3771: 'Electronic|Electro', 4601: 'Electronic|Electro', 74211202: 'Alternative|Alternative rock', 16025: 'Pop|Dance pop', 5286: 'Rock|Hard rock', 1994: 'Rock|Psychedelic',
         # his Takeout, 12-29: Kavinsky, The Toxic Avenger, Benny Sings, Bonnie Tyler, Caleb Arredondo, XXXTentacion, Pras Michel
         13358: 'Electronic|Synthpop', 203926: 'Electronic|Electro', 10135: 'Indie|Indie pop', 220: 'Pop|Power pop', 130443912: 'Jazz|Nu jazz', 9822974: 'Hip-Hop|Cloud rap', 4418308: 'Hip-Hop|Conscious'}

"""SUB-GENRES THAT ARE TWO GENRES BY NATURE (Eric 12-29): they sit where the two
bubbles cross. The other genre, its nearest sub-genre there, and its share."""
CROSS = {
    'Alternative|Dream pop': ('Indie|Indie pop', .4), 'Alternative|Emo': ('Punk|Pop punk', .4), 'Alternative|Post-punk': ('Punk|Art punk', .4), 'Alternative|Art pop': ('Pop|Electropop', .4),
    'Alternative|Art rock': ('Rock|Psychedelic', .4), 'Alternative|Grunge': ('Rock|Hard rock', .35), 'Country|Country rock': ('Rock|Hard rock', .45),
    'Electronic|Hyperpop': ('Pop|Electropop', .4), 'Electronic|IDM': ('Experimental|Glitch', .35), 'Electronic|Trip-hop': ('Hip-Hop|Lo-fi hip-hop', .4),
    'Folk|Folk rock': ('Rock|Psychedelic', .4), 'Folk|Psych folk': ('Rock|Psychedelic', .35),
    'Hip-Hop|Abstract': ('Experimental|Avant-garde', .35), 'Hip-Hop|Jazz rap': ('Jazz|Nu jazz', .35), 'Hip-Hop|Lo-fi hip-hop': ('Electronic|Downtempo', .4), 'Hip-Hop|Horrorcore': ('Metal|Nu metal', .35), 'Hip-Hop|G-funk': ('R&B|Funk', .4),
    'Indie|Indie electro': ('Electronic|Electro', .5), 'Indie|Indie Folk': ('Folk|Songwriter', .5), 'Jazz|Nu jazz': ('Electronic|Downtempo', .4), 'Jazz|Fusion': ('Rock|Psychedelic', .3),
    'Metal|Nu metal': ('Alternative|Alternative rock', .45), 'Pop|Electropop': ('Electronic|Electro', .45), 'Pop|Dance pop': ('Electronic|Electro', .4), 'Pop|Power pop': ('Rock|Glam rock', .4),
    'Pop|Psychedelic pop': ('Rock|Psychedelic', .4), 'Pop|City pop': ('R&B|Funk', .4), 'Punk|Pop punk': ('Alternative|Emo', .4), 'Punk|Proto-punk': ('Rock|Garage rock', .45), 'Rock|Garage rock': ('Punk|Proto-punk', .45),
    'R&B|Electronic soul': ('Electronic|Downtempo', .45), 'R&B|Disco': ('Pop|Dance pop', .4), 'R&B|Neo-soul': ('Jazz|Nu jazz', .3), 'R&B|Psychedelic soul': ('Rock|Psychedelic', .4),
    'Soundtrack|Synth score': ('Electronic|Downtempo', .45), 'Soundtrack|Ambient score': ('Electronic|Downtempo', .4), 'Soundtrack|Orchestral': ('Classical|Minimalism', .45), 'Soundtrack|Film score': ('Classical|Minimalism', .35), 'World|Bossa nova': ('Jazz|Cool jazz', .45)}
# an artist's other half set by hand, where the playlists got it wrong or missed it:
# Crystal Castles, Metallica, Rob Dougan, Eagles, Lynyrd Skynyrd, Radiohead, Kid Cudi, XXXTentacion, Kanye West, Yung Lean, Mayumi Kojima, Mai Yamane, Videoclub, Daft Punk, Linkin Park
TWO = {9222: ('Experimental|Glitch', 0.35), 119: ('Metal|Power metal', 0.5), 844: ('Soundtrack|Orchestral', 0.45), 210: ('Country|Country rock', 0.4),
       816: ('Country|Country rock', 0.4), 399: ('Electronic|IDM', 0.35), 158706: ('Alternative|Alternative rock', 0.35), 9822974: ('Alternative|Emo', 0.4),
       230: ('Electronic|Electro', 0.3), 5097674: ('Electronic|Downtempo', 0.35), 1336977: ('Jazz|Swing', 0.4), 13626429: ('Pop|City pop', 0.4),
       51276942: ('Pop|Electropop', 0.4), 27: ('R&B|Disco', 0.35), 92: ('Hip-Hop|Trap', 0.35)}

def other(i, home, found, ok):
    """hand-set, then what the playlists say (not for a FIXED artist: their votes are what was wrong), then the sub-genre's own nature"""
    for t in (TWO.get(i), None if i in FIXED else found, CROSS.get(home)):
        if t and t[0] in ok and t[0].split('|')[0] != home.split('|')[0]: return t
    return None

def lists():
    s = open(os.path.join(M.ROOT, 'genrelists.js'), encoding='utf-8').read()
    return {k: int(v) for k, v in re.findall(r'"([^"|]+\|[^"]+)":\s*(\d+)', s)}

def playlist(pid):
    key = 'pl/%d' % pid
    if key not in M.C:
        rows = []
        for i in (0, 100):
            d = raw('playlist/%d/tracks?limit=100&index=%d' % (pid, i))
            rows += [t['artist']['id'] for t in d if (t.get('artist') or {}).get('id')]
            if len(d) < 100: break
        M.C[key] = rows
    return M.C[key]

def raw(path):
    import time
    for n in range(5):
        with M.lock:
            at = max(time.time(), M.nxt[0]); M.nxt[0] = at + .108
        time.sleep(max(0, at - time.time()))
        try: d = M.S.get('https://api.deezer.com/' + path, timeout=12).json()
        except Exception: time.sleep(1); continue
        if 'error' in d and d['error'].get('code') == 4: time.sleep(2 + n); continue
        return d.get('data') or []
    return []

def second(score, home, ok):
    """THE OTHER HALF of an artist who is two things (Eric 12-29: "a lot more hybrid
    style music"): the strongest genre that isn't their own, its best sub-genre and
    its share (0-.5) of the two. None = one genre is clearly most of them."""
    by = Counter()
    for k, v in score.items(): by[k.split('|')[0]] += v
    mine = by.pop(home.split('|')[0], 0)
    for g, v in by.most_common():
        k = next((k for k, _ in score.most_common() if k in ok and k.split('|')[0] == g), None)
        if k: w = v / (v + mine) if mine else .5; return (k, min(.5, w)) if w >= MIX else None

def tag(ids, albums, links, gname):
    """-> {artist id: (main, sub, guess, [other 'main|sub'], other half (key, share) or None)}"""
    L = lists()
    with M.ThreadPoolExecutor(6) as ex: got = dict(zip(L, ex.map(lambda k: playlist(L[k]), L)))
    M.save()
    idset, votes = set(ids), defaultdict(Counter)
    for k, arts in got.items():
        c = Counter(arts); here = (sum(n for a, n in c.items() if a in idset) / max(1, len(arts))) ** .5
        for a, n in c.items():
            if a in idset and VAGUE.get(k, 1): votes[a][k] += here * VAGUE.get(k, .3 if k.split('|')[0] == k.split('|')[1] else 1) * (n ** .5) / (len(arts) ** .5 + 4)
    hint = {}
    for i in ids:
        h = Counter()
        for al in albums[i]:
            n = gname.get(al.get('genre_id', 0), '')
            h[n] += 1
        hint[i] = h.most_common(1)[0][0] if h else ''
    def fit(i, k):
        main, h = k.split('|')[0], hint[i]
        if h == 'Asian Music': return 3 if k in ASIAN else .35
        if k in ASIAN: return .25
        if h not in DZ: return 1
        return 1.6 if main == DZ[h][0] else 1.2 if main in DZ[h] else .4
    near = defaultdict(set)
    for i in ids:
        for r in links[i]:
            if r['id'] in idset and r['id'] != i: near[i].add(r['id']); near[r['id']].add(i)
    total = Counter()
    for i in ids:
        for k, v in votes[i].items(): total[k] += v * fit(i, k)
    home = {}
    for k in L:
        s = k.split('|')[1]
        if s not in home or total[k] > total[home[s]]: home[s] = k
    for i in list(votes):
        c = Counter()
        for k, v in votes[i].items(): h = home[k.split('|')[1]]; c[h] = max(c[h], v)
        votes[i] = c
    own = {i: Counter({k: v * fit(i, k) for k, v in votes[i].items()}) for i in ids if votes[i]}
    score = dict(own)
    for rnd in range(12):                                        # the company they keep: settles ties, fills gaps
        new = {}
        for i in ids:
            c = Counter()
            for j in near[i]:
                if j in score:
                    t = sum(score[j].values()) or 1
                    for k, v in score[j].items(): c[k] += v / t
            t = sum(c.values()) or 1
            m = Counter({k: v / t * fit(i, k) for k, v in c.items()})
            t = sum(m.values()) or 1
            m = Counter({k: v / t for k, v in m.items()})
            if i in own:
                s = sum(own[i].values())
                for k in list(m): m[k] *= .5
                for k, v in own[i].items(): m[k] += v / s
            if m: new[i] = Counter(dict(m.most_common(12)))
        score = new
    rank = {i: [k for k, _ in score[i].most_common()] if i in score else ['Pop|Teen pop'] for i in ids}
    ok = {k for l in rank.values() for k in l}
    while True:                                                  # fold the smallest away, one at a time
        size = Counter(next((k for k in rank[i] if k in ok), None) for i in ids); size.pop(None, None)
        small = [k for k in ok if size[k] < MIN_SUB and k not in FIXED.values()]     # a hand-set home is never folded away
        if not small: break
        ok.discard(min(small, key=lambda k: (size[k], k)))
    out = {}
    for i in ids:
        best = [k for k in rank[i] if k in ok] or ['Pop|Teen pop']
        if FIXED.get(i) in ok: best = [FIXED[i]] + [k for k in best if k != FIXED[i]]; out[i] = (*best[0].split('|'), 0, best[1:4], other(i, best[0], second(score.get(i, Counter()), best[0], ok), ok)); continue
        out[i] = (*best[0].split('|'), 0 if best[0] in own.get(i, ()) else 1, best[1:4], other(i, best[0], second(score.get(i, Counter()), best[0], ok), ok))
    return out, got

if __name__ == '__main__':
    order, info, links, T, found, gname = M.crawl()
    m = json.load(open(os.path.join(M.ROOT, 'algo-map.json'), encoding='utf-8'))
    ids = [a[0] for a in m['artists']]
    alb = defaultdict(list)
    for r in m['albums']: alb[ids[r[0]]].append({'genre_id': r[4]})
    t, got = tag(ids, alb, links, gname)
    print(sum(1 for v in got.values() if v), 'of', len(got), 'playlists;', sum(1 for i in ids if t[i][2] == 0), 'of', len(ids), 'artists tagged from a playlist')
    by = defaultdict(Counter)
    for i in ids: by[t[i][0]][t[i][1]] += 1
    for g, c in sorted(by.items(), key=lambda x: -sum(x[1].values())): print(g, sum(c.values()), dict(c.most_common()))
    for n in ['Radiohead', 'Burial', 'Justice', 'Men I Trust', 'Beach House', 'Aphex Twin', '100 gecs', 'Kanye West', 'DAVICHI', 'IU', 'BTS', 'Queen', 'Daft Punk', 'Bugseed', 'Vance Joy', 'Leessang', 'Taylor Swift', 'Stevie Wonder', 'Metallica', 'Ratatat', 'Earl Sweatshirt', 'M.I.A.', 'Drake', 'Slowdive', 'Yung Lean', 'Johnny Cash', 'Miles Davis', 'Flume', 'Eminem', 'Kid Cudi']:
        i = next((a[0] for a in m['artists'] if a[1] == n), None)
        if i: print('  ', n, t[i])
