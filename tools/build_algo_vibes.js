/* algo-vibes.json: who is on the playlists behind Swipe's vibes (picks.js), and behind the
   sub-genres the map has no ball for, so algo.html can deal them. Artists and albums are kept
   as Deezer ids and only if they're on the map. Run after build_algo_map.py:
     node tools/build_algo_vibes.js        (~30 s the first time, then from tools/.algo_vibes_cache.json) */
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..'), at = f => path.join(ROOT, f);
const CACHE = path.join(__dirname, '.algo_vibes_cache.json'), C = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
const map = JSON.parse(fs.readFileSync(at('algo-map.json'), 'utf8')), app = fs.readFileSync(at('app.js'), 'utf8') + fs.readFileSync(at('data.js'), 'utf8') + fs.readFileSync(at('screens.js'), 'utf8');
const w = { ARCHIVE: [] }; w.window = w; vm.createContext(w);
const tree = app.match(/(?:const|var|let) SD_GENRE_TREE\s*=\s*(\{[\s\S]*?\n\s*\});/); if (!tree) throw new Error('SD_GENRE_TREE not found');
vm.runInContext('var SD_GENRE_TREE = ' + tree[1], w); vm.runInContext(fs.readFileSync(at('genrelists.js'), 'utf8'), w); vm.runInContext(fs.readFileSync(at('picks.js'), 'utf8'), w);
const P = w.SDPicks, L = w.SD_GENRE_LISTS, jobs = {}, has = (g, s) => map.subs.some(x => x.name === s && map.mains[x.g].name === g);
for (const v in P.vibes) { const [all, subs] = P.vibes[v]; jobs[v + '|'] = [].concat(all); for (const s in subs) jobs[v + '|' + s] = [].concat(subs[s]); }
const lost = []; P.words('Genre').forEach(g => { if (!map.mains.some(m => m.name === g)) lost.push(g + '|'); P.subs('Genre', g).forEach(s => { if (!has(g, s)) { lost.push(g + '|' + s); jobs[g + '|' + s] = [L[g + '|' + s]]; } }); });
const wait = t => new Promise(r => setTimeout(r, t)), ids = [...new Set(Object.values(jobs).flat())].filter(Boolean);
(async () => {
  // Deezer allows 50 calls in 5 s: six at a time, one started every 130 ms
  const left = ids.filter(id => !C[id]), save = () => fs.writeFileSync(CACHE, JSON.stringify(C)); let next = Date.now();
  await Promise.all(Array.from({ length: 6 }, async () => { while (left.length) {
    const id = left.shift();
    for (let t = 0; t < 3 && !C[id]; t++) { const go = next = Math.max(Date.now(), next) + 130; await wait(go - Date.now()); try { const r = await (await fetch(`https://api.deezer.com/playlist/${id}/tracks?limit=100`, { signal: AbortSignal.timeout(9000) })).json(); if (r.data) C[id] = r.data.filter(x => x.artist && x.album).map(x => [x.artist.id, x.album.id, x.artist.name]); } catch (e) {} }
    if (left.length % 20 === 0) save();
  } }));
  fs.writeFileSync(CACHE, JSON.stringify(C));
  const A = new Set(map.artists.map(a => a[0])), AL = new Set(map.albums.map(a => a[2])), out = {}, rep = [];
  for (const k in jobs) {
    const n = new Map(), al = new Set(), all = new Set(); jobs[k].forEach(id => (C[id] || []).forEach(([a, b]) => { all.add(a); if (A.has(a)) { n.set(a, (n.get(a) || 0) + 1); if (AL.has(b)) al.add(b); } }));
    out[k] = { a: [...n].sort((x, y) => y[1] - x[1]).map(x => x[0]), l: [...al] }; rep.push([k, n.size, all.size, al.size]);
  }
  fs.writeFileSync(at('algo-vibes.json'), JSON.stringify(out));
  console.log('playlists', ids.length, 'failed', ids.filter(i => !C[i]).length, '| no ball on the map:', lost.join(', '));
  rep.sort((a, b) => a[1] - b[1]); console.log(rep.map(r => `${r[0]} ${r[1]}/${r[2]} alb ${r[3]}`).join('\n'));
})();
