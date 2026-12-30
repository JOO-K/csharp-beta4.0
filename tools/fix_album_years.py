"""algo-years.json: the year a record FIRST came out, for the map's time view (algo.js).
Deezer often has the reissue's date (Abbey Road: 2015). Wikidata (free, CC0) has the first
release, and knows artists by their Deezer id, so two bands of one name aren't mixed up.
Kept only when it's the same title and earlier than Deezer's. Run after build_algo_map.py:
    python tools/fix_album_years.py          (a minute or two)"""
import json, os, re, time, unicodedata, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
m = json.load(open(os.path.join(ROOT, 'algo-map.json'), encoding='utf-8'))
bare = lambda t: re.sub(r'\s+-\s+(ep|single|remaster.*|deluxe.*|\d{4}.*)$', '', re.sub(r'[(\[].*?[)\]]', '', t), flags=re.I).strip()
key = lambda t: re.sub(r'[^\w]', '', unicodedata.normalize('NFKD', t).casefold().replace('&', 'and'))
ids = [str(a[0]) for a in m['artists']]
def ask(g):
    q = 'SELECT ?z ?l (MIN(YEAR(?d)) AS ?y) WHERE { VALUES ?z {' + ' '.join(f'"{i}"' for i in g) + '} ?a wdt:P2722 ?z . ?r wdt:P175 ?a ; wdt:P577 ?d ; wdt:P31 ?t ; rdfs:label ?l . VALUES ?t { wd:Q482994 wd:Q208569 wd:Q169930 wd:Q222910 wd:Q209939 wd:Q4176708 wd:Q105543609 } FILTER(LANG(?l) IN ("en","mul")) } GROUP BY ?z ?l'
    r = urllib.request.Request('https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': q}).encode(), headers={'User-Agent': 'album-year-lookup/1.0', 'Accept': 'application/sparql-results+json'})
    for n in range(4):
        try: return json.load(urllib.request.urlopen(r, timeout=70))['results']['bindings']
        except Exception as e: err = e; time.sleep(4 * (n + 1))
    print('gave up on', len(g), 'artists:', err, flush=True); return []
seen = {}
with ThreadPoolExecutor(3) as ex:
    for rows in ex.map(ask, [ids[i:i + 150] for i in range(0, len(ids), 150)]):
        for x in rows:
            if 'y' not in x: continue
            k = (x['z']['value'], key(bare(x['l']['value']))); y = int(x['y']['value']); seen[k] = min(y, seen.get(k, 9999))
out = {}
for a in m['albums']:
    if re.search(r'[(\[][^)\]]*(soundtrack|live)', a[1], re.I): continue      # not the record of that name
    y = seen.get((ids[a[0]], key(bare(a[1]))))
    if y and 1900 < y < a[5]: out[a[2]] = y
json.dump(out, open(os.path.join(ROOT, 'algo-years.json'), 'w'), separators=(',', ':'))
print(len(seen), 'records known;', len(out), 'years corrected')
