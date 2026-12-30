/* ============================================================
   algo.html: the picture (Eric, 2026-12-28: "a visualization of how the swipe
   algorithm is done … point cloud … grouping and choosing in real time when we
   make a faker person with tastes"). The rules are in algo-core.js; the map is
   algo-map.json + images/algo-covers.webp, built by tools/build_algo_map.py.

   · every point is an album; a close look shows its cover (one texture sheet)
   · two arrangements: GENRE (our genres as circles, their sub-genres as discs
     inside, all balls in 3D: volume = the person's taste (shapeOf), nearer = more overlap) and LISTENERS (the free
     cloud). Both are places in algo-map.json; switching flies every point over.
   · SHOW: everything, or only what this person has played / hearted / reviewed /
     saved (S.only, history()), with every suggestion gone
   · the light = how much listening reaches each artist, arriving a step at a time
     from your artists. The PICKS are Swipe today (Swipe's Popular / For You feed) and nothing
     else: the taste-mixed feed and its slider went 12-28; K.taste still has it.
   · THE RIGHT SIDE is index.html's own Swipe page in a frame (?swipeof=, SD_MAP),
     dealt the same list in the same order: a cover pressed at the bottom plays there.
   · GENRE (S.focus): one bubble alone, its sub-genres as metaballs (focusShape, drawSkin), this person's artists in it by sub-genre.
     Artists can't be added or taken out here for now (Eric 12-28).
   · BASED ON (yours only): Spotify / Reviews / Favorites / Listened / Listen later,
     each on or off. The last four are your profile's own lists, which the app
     leaves in localStorage (sdMyLists, app.js); read only, and live.
   · AN ARTIST (S.art, Eric 12-30: "go further in from sub genre into artists … break down the
     discography into the same metaball system"): every album a ball, asked live (discOf).
   · OVER TIME (S.time, same day: "in 3d space over time … plotted with a time vector"): the
     compass's left-right becomes the years, at every level (timeShape, artShape).
   Nothing here changes the app or its storage. Uploads are read in the page.
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

const $ = s => document.querySelector(s), SHOW = 40;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const cover = (a, n) => `https://cdn-images.dzcdn.net/images/cover/${a.img}/${n}x${n}-000000-80-0-0.jpg`;
const short = n => n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.0', '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);

/* THE LOADER: both files are read as streams, so the bar is the bytes that have
   really arrived. On GitHub Pages the length header is the zipped size, so the
   map's own size is taken from SIZE there (close enough; the bar never passes 100). */
const SIZE = { 'algo-moods.txt': 26005, 'algo-vibes.json': 25411, 'algo-map.json': 1498310, 'images/algo-covers.webp': 2450736 }, bytes = {};
function loadBar(what) {
  let got = 0, all = 0; for (const k in SIZE) { got += Math.min((bytes[k] || {}).got || 0, (bytes[k] || {}).all || SIZE[k]); all += (bytes[k] || {}).all || SIZE[k]; }
  const p = Math.min(1, got / all);
  $('#load .bar i').style.transform = `scaleX(${p})`; $('#load').setAttribute('aria-valuenow', Math.round(p * 100));
  $('#load-what').textContent = `${what || (((bytes['algo-map.json'] || {}).end) ? 'Covers' : 'Albums and links')}, ${Math.round(p * 100)}%`;
}
async function load(name) {
  const r = await fetch(name + '?v=13'); if (!r.ok) throw new Error(name + ' ' + r.status);
  const b = bytes[name] = { got: 0, all: r.headers.get('content-encoding') ? SIZE[name] : +r.headers.get('content-length') || SIZE[name] }, parts = [], rd = r.body.getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); b.got += value.length; loadBar(); }
  b.got = b.all; b.end = true; loadBar();
  return new Blob(parts);
}
let map, sheetUrl, vibes, moodText, years = {};       // years = when a record first came out, where Deezer only has the reissue (tools/fix_album_years.py)
try {
  const [m, c, v, d, y] = await Promise.all([load('algo-map.json'), load('images/algo-covers.webp'), load('algo-vibes.json'), load('algo-moods.txt'), fetch('algo-years.json?v=1').then(r => r.json()).catch(() => ({}))]); years = y;
  map = JSON.parse(await m.text()); vibes = JSON.parse(await v.text()); moodText = (await d.text()).replace(/\r/g, ''); sheetUrl = URL.createObjectURL(c);
} catch (e) { $('#load p').textContent = 'The map didn’t load.'; $('#load-what').textContent = 'Refresh the page to try again.'; throw e; }
const K = SDAlgo.create(map), { A, L } = K;
L.forEach(a => { if (years[a.id]) a.year = years[a.id]; });

/* ── the person ── */
const PEOPLE = [
  // at = the handle on their Spindeck profile (personas/personas.csv)
  { id: 'thomas', name: 'Thomas', at: 'thomas.aiff' },
  { id: 'tyler', name: 'Tyler' },                                   // no handle: only a Spotify likes list (map.library)
  { id: 'eric', name: 'Eric', at: 'ericd' },
  { id: 'kpop', name: 'Kpopper', at: 'kpopper.wav' }, { id: 'oldies', name: 'Hank', at: 'hank_onvinyl' }, { id: 'hyperpop', name: '16yearold', at: 'n1ghtcore16' },
];
const S = { who: 'eric', name: 'Eric', person: { artists: [], via: [] }, mode: 'today', only: false, path: false, group: 1, mixed: true, bars: false, focus: -1, sub: -1, art: -1, time: false, seed: 7, colour: 0, pick: null, scope: null, sp: null, lists: {} };
function known(id) {
  const artists = [], via = [];
  (map.tastes[id] || []).forEach(([dzId, name], i) => {
    const a = K.byId.get(dzId);
    if (a) artists.push({ a, w: K.weight(i) }); else via.push({ name, near: [], w: K.weight(i), id: dzId });
  });
  return { artists, via };
}

/* ── what your taste is based on ── */
const FROMS = {
  eric: [['spotify', 'Spotify'], ['youtube', 'YouTube'], ['reviews', 'Reviews'], ['fav', 'Favorites'], ['listened', 'Listened'], ['later', 'Listen later']],
};
/* A WHOLE LIBRARY (map.library: tools/apple_library_to_profile.py). One row an artist:
   [index, plays, lately, favorites, saved]; each list counts by its share, so 88,000
   plays don't drown the favourites. ROOT_OF softens the top: see algo-core's check. */
const LIB = map.library || {}, LIB_COL = { plays: 1, lately: 2, fav: 3, saved: 4 }, LIB_SAYS = { plays: 1, lately: .6, fav: .4, saved: .2 }, ROOT_OF = .5;
// Eric's own library is YouTube (tools/youtube_to_profile.py): one more source beside his Spotify and lists, not a mode of its own
const YT = LIB.eric || { artists: [], albums: [], off: [] }; delete LIB.eric;
const YT_W = new Map(SDAlgo.watched(YT.artists.map(r => [r[0], r[1], r[2]]).concat(YT.off || [])));      // key = place on the map, or the name of someone without one
for (const id in LIB) FROMS[id] = !LIB[id].plays ? [['fav', 'Liked songs']] : [['plays', 'Played'], ['lately', 'Lately'], ['fav', 'Favorites'], ['saved', 'Never played']];
const ONS = Object.fromEntries(Object.entries(FROMS).map(([id, f]) => [id, new Set(f.map(x => x[0]).filter(k => k !== 'saved'))]));
let FROM = FROMS.eric, on = ONS.eric;
const LISTS = 'sdbeta:sd-my-lists', asked = new Map();    // asked: artists off the map, looked up once
let base = null;                                                            // base = Spotify
const mine = () => { try { return JSON.parse(localStorage.getItem(LISTS)) || {}; } catch (e) { return {}; } };
// how much one album says about you: a review by its score (2.5 or under says nothing), a favourite the most
const SAYS = { reviews: r => r[2] ? Math.max(0, (r[2] - 2.5) / 2.5) : .3, fav: () => 1, listened: () => .35, later: () => .25 };
function yours() {
  const lib = LIB[S.who];
  if (lib) {
    const w = new Float64Array(A.length);
    for (const k of on) { const c = LIB_COL[k], tot = lib.artists.reduce((s, r) => s + r[c] ** ROOT_OF, 0) || 1; lib.artists.forEach(r => { w[r[0]] += LIB_SAYS[k] * r[c] ** ROOT_OF / tot; }); }
    const l = lib.artists.map(r => A[r[0]]).filter(a => w[a.n] > 0).sort((x, y) => w[y.n] - w[x.n]), top = l.length ? w[l[0].n] : 1;
    return { artists: l.map(a => ({ a, w: w[a.n] / top })), via: [] };
  }
  const W = new Map(), put = (name, w, a, v) => { if (!(w > 0)) return; const k = K.key(name), o = W.get(k) || { name, w: 0, a, v }; o.w += w; W.set(k, o); };
  if (on.has('spotify')) { base.artists.forEach(x => put(x.a.name, x.w, x.a)); base.via.forEach(v => put(v.name, v.w, null, v)); }
  if (on.has('youtube')) YT_W.forEach((w, n) => (typeof n === 'string' ? put(n, w, null) : put(A[n].name, w, A[n])));
  const M = mine(); for (const k in SAYS) if (on.has(k)) (M[k] || []).forEach(r => put(r[0], SAYS[k](r), K.find(r[0])));
  const p = { artists: [], via: [] };
  [...W].sort((x, y) => y[1].w - x[1].w).forEach(([k, o]) => {
    if (o.a) { if (!p.artists.some(x => x.a === o.a)) p.artists.push({ a: o.a, w: o.w }); return; }
    if (p.via.some(x => K.key(x.name) === k)) return;
    const v = asked.get(k) || o.v || { name: o.name, near: [] };
    if (v.is) { if (!p.artists.some(x => x.a === v.is)) p.artists.push({ a: v.is, w: o.w }); return; }
    asked.set(k, v); v.w = o.w; p.via.push(v);
  });
  if (!base.file) { p.artists.forEach(x => { x.w *= SDAlgo.tilt('eric', map.mains[map.subs[x.a.sub].g].name); }); p.artists.sort((x, y) => y.w - x.w); }   // a real file speaks for itself
  return p;
}
/* ONLY YOURS (Eric 12-28: "an option to see only your history of interactions"): no
   suggestions at all, just the albums in the lists that are on. a = album, w = how
   much, what = why. A demo person without lists has the albums on their shelf. */
const bare = t => K.key(String(t).replace(/[(\[].*?[)\]]/g, '')), byArt = new Map(L.map(a => [a.artist.n + '|' + bare(a.title), a]).reverse());
const onMap = (artist, title) => { const x = K.find(artist); return x && byArt.get(x.n + '|' + bare(title)); };
function history() {
  const M = new Map(), off = new Set(), put = (a, w, what) => { const o = M.get(a) || { a, w: 0, what: [] }; o.w += w; if (what && !o.what.includes(what)) o.what.push(what); M.set(a, o); };
  const lib = LIB[S.who], tag = { reviews: r => r[2] ? `Reviewed, ${r[2]}` : 'Reviewed', fav: () => 'Favorite', listened: () => 'Listened', later: () => 'Listen later' };
  if (lib) {
    const max = Math.sqrt(lib.albums.length ? lib.albums[0][1] : 1) || 1;
    lib.albums.forEach(r => { for (const k of on) if (r[LIB_COL[k]] > 0) put(L[r[0]], k === 'fav' ? (lib.plays ? .3 : r[3]) : Math.sqrt(r[1]) / max, k === 'fav' ? (lib.plays ? 'Favorite' : `${r[3]} liked song${r[3] === 1 ? '' : 's'}`) : k === 'saved' ? (r[1] ? '' : 'Saved, never played') : `Played ${Math.round(r[1]).toLocaleString('en')} times`); });
  } else if (S.who === 'eric') {
    if (on.has('spotify') && !base.file) (map.shelf.eric || []).forEach((n, i) => put(L[n], K.weight(i), 'From your Spotify'));
    if (on.has('spotify') && base.file) base.artists.forEach(x => put(x.a.albums[0], x.w, 'An artist in your Spotify file'));
    if (on.has('youtube')) { const max = Math.sqrt(Math.max(1, ...YT.albums.map(r => r[1]))); YT.albums.forEach(r => put(L[r[0]], Math.sqrt(r[1]) / max, `Played ${r[1]} time${r[1] === 1 ? '' : 's'} on YouTube`)); }
    const m = mine(); for (const k in SAYS) if (on.has(k)) (m[k] || []).forEach(r => { const a = onMap(r[0], r[1]); if (a) put(a, SAYS[k](r) + .1, tag[k](r)); else off.add(r[1]); });
  } else if (map.shelf[S.who]) map.shelf[S.who].forEach((n, i) => put(L[n], K.weight(i), 'On their shelf'));
  else S.person.artists.forEach(x => put(x.a.albums[0], x.w, 'One of their artists'));
  const l = [...M.values()].sort((x, y) => y.w - x.w);
  l.off = off.size; return l.map(x => ({ ...x, why: 'mine' }));
}
function countOf(k) {
  if (LIB[S.who] && !LIB[S.who].plays) return [LIB[S.who].songs, 'song'];
  if (LIB[S.who]) return [LIB[S.who].artists.filter(r => r[LIB_COL[k]] > 0).length, 'artist'];
  if (k === 'youtube') return [YT_W.size, 'artist'];
  return k === 'spotify' ? [base.artists.length + base.via.length, 'artist'] : [(mine()[k] || []).length, 'album'];
}
function paintFrom() {
  $('#from-sec').hidden = !FROMS[S.who]; if (!FROMS[S.who]) return;
  $('#from').innerHTML = FROM.map(([k, l]) => { const [c, w] = countOf(k); return `<button type="button" data-k="${k}" aria-pressed="${on.has(k)}" class="${on.has(k) ? 'on' : ''}${c ? '' : ' none'}" title="${c} ${w}${c === 1 ? '' : 's'}">${l}<sup>${c}</sup></button>`; }).join('');
  $('#from-note').textContent = !on.size ? 'Nothing on, so this is popularity only.' : '';
}
// keep = a heart pressed on the right: the map moves, the feed you're swiping doesn't
function rebase(wave, keep) { S.person = yours(); paintSide(); run(!wave, keep); placeMissing(); }
$('#from').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; if (!on.delete(k)) on.add(k); rebase(true); });
addEventListener('storage', e => { if (e.key === LISTS && S.who === 'eric') rebase(false, true); });

/* ── Deezer, for artists who aren't on the map: who their fans also like ── */
let seq = 0, next = 0;
function dz(path) {
  const at = Math.max(Date.now(), next); next = at + 115;
  return new Promise(done => setTimeout(() => {
    const cb = '__algo' + (++seq), s = document.createElement('script');
    const end = d => { delete window[cb]; s.remove(); done(d && !d.error ? d : null); };
    window[cb] = end; s.onerror = () => end(null); setTimeout(() => window[cb] && end(null), 8000);
    s.src = `https://api.deezer.com/${path}${path.includes('?') ? '&' : '?'}output=jsonp&callback=${cb}`;
    document.head.appendChild(s);
  }, at - Date.now()));
}
async function lookUp(name, id) {
  if (!id) {
    const r = await dz('search/artist?limit=8&q=' + encodeURIComponent(name));
    const hit = ((r || {}).data || []).filter(x => K.key(x.name) === K.key(name)).sort((x, y) => y.nb_fan - x.nb_fan)[0];
    if (!hit) return null;
    if (K.byId.has(hit.id)) return { a: K.byId.get(hit.id) };
    id = hit.id; name = hit.name;
  }
  const r = await dz(`artist/${id}/related?limit=20`);
  return { name, near: ((r || {}).data || []).map(x => K.byId.get(x.id)).filter(Boolean) };
}
async function placeMissing() {
  const p = S.person, todo = p.via.filter(v => !v.near.length && !v.tried).slice(0, 40);
  if (!todo.length) return;
  await Promise.all(todo.map(async v => {
    v.tried = true;
    const r = await lookUp(v.name, v.id).catch(() => null);
    if (r && r.a) { v.is = r.a; p.via.splice(p.via.indexOf(v), 1); if (!p.artists.some(x => x.a === r.a)) p.artists.push({ a: r.a, w: v.w }); }
    else if (r) v.near = r.near;
  }));
  if (p === S.person) { paintSide(); run(true); }
}

/* ── the scene ── */
const canvas = $('#cloud'), stage = { w: 1, h: 1 };
const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
THREE.ColorManagement.enabled = false;                             // colours in, colours out
const BG = new THREE.Color('#0c0c0d'); gl.setClearColor(BG);
gl.outputColorSpace = THREE.LinearSRGBColorSpace;
const HOME = [.55, .5, 2.75];
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .01, 20);
cam.position.set(...HOME);
const orbit = new OrbitControls(cam, canvas);
Object.assign(orbit, { enableDamping: true, dampingFactor: .07, autoRotate: !still, autoRotateSpeed: .45, minDistance: .12, maxDistance: 5, zoomSpeed: .8 });
orbit.addEventListener('start', () => { orbit.autoRotate = false; fly = null; });

const n = L.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Float32Array(n), pop = new Float32Array(n);
const scale = new Float32Array(n).fill(1), lit0 = new Float32Array(n), lit1 = new Float32Array(n), when = new Float32Array(n);
/* the two places of every album; a.p = where it is right now, everything drawn reads that */
/* THE GENRES TAKE THE PERSON'S SHAPE (Eric 12-28: "thomas' genres bubbles didnt
   change at all"): a ball's volume = how much of this person's taste is in that
   sub-genre, plus a sliver (SLIVER) of its size on the map so nothing vanishes.
   Two genres keep their distance in ball sizes from the map (= how much they
   overlap), so relatives stay neighbours whoever it is. Nobody = the map's sizes. */
const SLIVER = .07, SUB_OF = L.map(a => a.artist.sub);
const M0 = map.mains.map(m => [m.x, m.y, m.z]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1e-6;
const APART = map.mains.map((a, i) => map.mains.map((b, j) => dist(M0[i], M0[j]) / (a.r + b.r)));
const kidsOf = map.mains.map((_, g) => map.subs.map((x, i) => i).filter(i => map.subs[i].g === g));
const GENRE_KIN = map.mains.map(m => m.near.map((x, k) => [map.mains.findIndex(o => o.name === x), [.5, .3, .2][k]])), RIM = .021;
let tie = [], share = null;                                                   // of their taste, per genre
// the barely touched genres, round the outside beside their relatives
function rimRound(C, big, rim, then) {
  const inn = C.map((_, i) => i).filter(i => !rim[i]);
  const tall = Math.max(...inn.map(i => Math.abs(C[i][1]) + big[i]));
  C.map((_, i) => i).filter(i => rim[i]).sort((a, b) => big[b] - big[a]).forEach(i => {
    const rel = GENRE_KIN[i].filter(([j]) => inn.includes(j)); let best = null;
    for (let a = 0; a < 144; a++) {
      const u = Math.cos(a / 72 * Math.PI), v = Math.sin(a / 72 * Math.PI); let d = 0;
      inn.forEach(j => { const al = C[j][0] * u + C[j][1] * v, off = C[j][0] ** 2 + C[j][1] ** 2 - al * al, gap = (big[i] + big[j]) * 1.04; if (gap * gap > off) d = Math.max(d, al + Math.sqrt(gap * gap - off)); });
      const x = u * d, y = v * d, over = Math.max(0, Math.abs(y) + big[i] - tall);
      const c = rel.reduce((t, [j, w]) => t + w * Math.hypot(x - C[j][0], y - C[j][1]), 0) + .35 * d + 3 * over;
      if (!best || c < best.c) best = { c, x, y };
    }
    C[i] = [best.x, best.y, rel.length ? C[rel[0][0]][2] * .3 : 0]; inn.push(i); if (then) then(i);
  });
}
// centred and sized for the screen
function fitAll(C, big) {
  const lo = [0, 1, 2].map(k => Math.min(...C.map((p, i) => p[k] - big[i]))), hi = [0, 1, 2].map(k => Math.max(...C.map((p, i) => p[k] + big[i]))), h = k => (hi[k] - lo[k]) / 2, mid = lo.map((v, k) => (v + hi[k]) / 2);
  const f = Math.min(1.35 / Math.max(h(0), h(2)), .9 / h(1)); return { f, mid, m: C.map((p, i) => [...p.map((v, k) => (v - mid[k]) * f), big[i] * f]) };
}
function shapeApart(person) {
  const w = map.subs.map(() => 0); let tot = 0; const add = (a, v) => { w[a.sub] += v; tot += v; };
  person.artists.forEach(x => add(x.a, x.w)); person.via.forEach(v => v.near.forEach(a => add(a, v.w / v.near.length)));
  share = tot ? kidsOf.map(k => k.reduce((t, i) => t + w[i], 0) / tot) : null;
  const all = map.subs.reduce((t, x) => t + x.n, 0), R = map.subs.map((x, i) => Math.cbrt(tot ? SLIVER * x.n / all + (1 - SLIVER) * w[i] / tot : x.n / all));
  const off = map.subs.map(() => [0, 0, 0]), big = kidsOf.map((ks, g) => {
    const k0 = ks.reduce((t, i) => t + R[i], 0) / ks.reduce((t, i) => t + map.subs[i].r, 0);
    ks.forEach(i => { const x = map.subs[i]; off[i] = [(x.x - M0[g][0]) * k0, (x.y - M0[g][1]) * k0, (x.z - M0[g][2]) * k0]; });
    for (let t = 0; t < 160; t++) {                                  // drawn in, never through each other
      if (t < 120) ks.forEach(i => { off[i] = off[i].map(v => v * .97); });
      for (const i of ks) for (const j of ks) if (i < j) { const d = dist(off[i], off[j]), o = (R[i] + R[j]) * 1.06 - d; if (o > 0) { const q = R[j] ** 3 / (R[i] ** 3 + R[j] ** 3); for (let k = 0; k < 3; k++) { const u = (off[j][k] - off[i][k]) / d * o; off[i][k] -= u * q; off[j][k] += u * (1 - q); } } }
    }
    const c = [0, 0, 0]; let e = 0;
    for (let t = 0; t < 200; t++) { let far = ks[0], m = -1; ks.forEach(i => { const d = dist(off[i], c) + R[i]; if (d > m) { m = d; far = i; } }); e = m; for (let k = 0; k < 3; k++) c[k] += (off[far][k] - c[k]) * .6 / (t + 2); }
    ks.forEach(i => { off[i] = off[i].map((v, k) => v - c[k]); });
    return e * 1.03;
  });
  const C = M0.map(p => p.slice()), k1 = big.reduce((a, b) => a + b) / map.mains.reduce((t, m) => t + m.r, 0); C.forEach(p => { for (let k = 0; k < 3; k++) p[k] *= k1; });
  /* THE EDGE MEANS "BARELY TIED TO THIS PERSON" (Eric 12-28, on Thomas: why are country
     and metal in the centre?). Tiny balls need only a tiny gap to count as far, so they
     used to settle in the middle. Now the genres somebody plays are laid out first, by
     overlap alone; the ones they barely touch (tie < RIM) go round the outside, on
     screen and not just in depth, beside their closest relatives. */
  const sh = share || kidsOf.map(k => k.reduce((t, i) => t + map.subs[i].n, 0) / all), most = Math.max(...sh), kin = GENRE_KIN;
  tie = sh.map((v, g) => v + .15 * kin[g].reduce((t, [j, w]) => t + w * sh[j], 0));
  const hub = sh.indexOf(most), rim = tie.map((v, g) => g !== hub && v < RIM), h0 = C[hub].slice(); C.forEach(p => { for (let k = 0; k < 3; k++) p[k] -= h0[k]; });
  for (let t = 0; t < 250; t++) C.forEach((p, i) => {
    if (rim[i] || i === hub) return;
    const n = [0, 0, 0]; let W = 0;
    C.forEach((q, j) => { if (i === j || rim[j]) return; const want = APART[i][j] * (big[i] + big[j]), d = dist(p, q), v = (j === hub ? 3 : 1) / (want * want); W += v; for (let k = 0; k < 3; k++) n[k] += v * (q[k] + want * (p[k] - q[k]) / d); });
    for (let k = 0; k < 3; k++) p[k] = W ? n[k] / W : 0;
  });
  rimRound(C, big, rim);
  const lo = [0, 1, 2].map(k => Math.min(...C.map((p, i) => p[k] - big[i]))), hi = [0, 1, 2].map(k => Math.max(...C.map((p, i) => p[k] + big[i]))), h = k => (hi[k] - lo[k]) / 2;
  const f = Math.min(1.35 / Math.max(h(0), h(2)), .9 / h(1)); C.forEach(p => { for (let k = 0; k < 3; k++) p[k] = (p[k] - (lo[k] + hi[k]) / 2) * f; });
  return { m: C.map((p, i) => [...p, big[i] * f]), s: map.subs.map((x, i) => [...off[i].map((v, k) => C[x.g][k] + v * f), R[i] * f]) };
}
/* MIXED, the main view (Eric 12-29: "allow bubbles intertwining … not too much tho just
   enough that u can see various associations"; APART = the layout above, one press away).
   An artist can be two genres (map.mix, tools/algo_genres.py): hand-set, or from the
   playlists, or because their sub-genre is a mix by nature (map.cross: hyperpop, jazz
   rap). Two bubbles cross only when this person's mixes of the two are at least LINK of
   their taste, deeper the more there is (full at 12%), never past DEEP of the smaller bubble; all other
   bubbles stay clear of each other. What is both sits where they cross: whole mixed
   sub-genres, and one more ball per pair (PAIRS) for single artists. An artist's weight is
   split between their two genres by the mix's share, so the percentages still add to 100. */
const LINK = .012, DEEP = .62, NS = map.subs.length, SEC = A.map(() => null);
const pairKey = (g, h) => g < h ? g + '-' + h : h + '-' + g, PAIRS = [], pairAt = new Map();
map.mix.forEach(([n, s2, pc]) => {
  const g = map.subs[A[n].sub].g, h = map.subs[s2].g, k = pairKey(g, h), own = map.cross[A[n].sub] === h;
  if (!own && !pairAt.has(k)) { pairAt.set(k, PAIRS.length); PAIRS.push([Math.min(g, h), Math.max(g, h)]); }
  SEC[n] = { g, h, k, own, sub: s2, s: pc / 100 };
});
let links = [];                                                               // [{ g, h, v }] the crossings of this person, v = share of their taste
function shapeMixed(person) {
  const G = map.mains.length, NB = NS + PAIRS.length, w = new Float64Array(A.length), add = (a, v) => { w[a.n] += v; };
  person.artists.forEach(x => add(x.a, x.w)); person.via.forEach(v => v.near.forEach(a => add(a, v.w / v.near.length)));
  const tot = w.reduce((a, b) => a + b, 0), all = L.length, taste = a => tot ? w[a.n] / tot : a.albums.length / all, size = a => tot ? SLIVER * a.albums.length / all + (1 - SLIVER) * taste(a) : taste(a);
  const sh = new Array(G).fill(0), tied = new Map();
  A.forEach(a => { const x = SEC[a.n], v = taste(a), g = map.subs[a.sub].g; sh[g] += x ? v * (1 - x.s) : v; if (x) { sh[x.h] += v * x.s; tied.set(x.k, (tied.get(x.k) || 0) + v); } });
  share = tot ? sh : null;
  links = [...tied].filter(([, v]) => v >= LINK).map(([k, v]) => { const [g, h] = k.split('-').map(Number); return { g, h, k, v }; }).sort((a, b) => b.v - a.v);
  const live = new Map(links.map(l => [l.k, l]));
  // every ball inside a genre: home = the bubble it must be in, h = the other one, or -1
  const B = Array.from({ length: NB }, (_, i) => i < NS ? { i, g: map.subs[i].g, h: map.cross[i] >= 0 && live.has(pairKey(map.subs[i].g, map.cross[i])) ? map.cross[i] : -1, v: 0 } : { i, g: PAIRS[i - NS][0], h: PAIRS[i - NS][1], pair: true, v: 0 });
  const bodyOf = A.map(a => { const x = SEC[a.n]; return x && !x.own && live.has(x.k) ? NS + pairAt.get(x.k) : a.sub; });
  A.forEach(a => { B[bodyOf[a.n]].v += size(a); });
  B.forEach(b => { b.r = Math.cbrt(b.v); });
  const real = B.filter(b => b.v > 0), inG = map.mains.map((_, g) => real.filter(b => b.g === g || b.h === g));
  // a bubble's volume = its share of the taste (a mix counts for each genre by its share), with room to pack
  const vol = new Array(G).fill(0); A.forEach(a => { const x = SEC[a.n], v = size(a), g = map.subs[a.sub].g; vol[g] += x ? v * (1 - x.s) : v; if (x) vol[x.h] += v * x.s; });
  const big = vol.map((v, g) => Math.max(Math.cbrt(v / .33), 1.05 * Math.max(0, ...inG[g].filter(b => b.h < 0).map(b => b.r)))), big0 = big.slice();
  tie = sh.map((v, g) => v + .15 * GENRE_KIN[g].reduce((t, [j, q]) => t + q * sh[j], 0));
  const hub = sh.indexOf(Math.max(...sh)), linked = new Set(links.flatMap(l => [l.g, l.h])), rim = tie.map((v, g) => g !== hub && !linked.has(g));   // mixes with nothing of theirs: round the outside, so it never looks crossed
  links.forEach(l => { l.r = Math.max(...real.filter(b => b.h >= 0 && pairKey(b.g, b.h) === l.k).map(b => b.r)); });
  const k1 = big.reduce((a, b) => a + b) / map.mains.reduce((t, m) => t + m.r, 0), C = M0.map(p => p.map((v, k) => (v - M0[hub][k]) * k1)), P = B.map(() => null);
  const gapOf = (i, j) => { const l = live.get(pairKey(i, j)), sum = big[i] + big[j], sm = Math.min(big[i], big[j]); return l ? sum - sm * Math.min(DEEP, .2 + (DEEP - .2) * Math.sqrt(l.v / .12)) : sum * Math.max(1.06, Math.min(1.7, APART[i][j])); };
  const push = (p, q, by) => { const d = dist(p, q); for (let k = 0; k < 3; k++) p[k] += (p[k] - q[k]) / d * by; };
  for (let pass = 0; pass < 4; pass++) {
    // 1. the bubbles: crossings first, then as related as on the map, then nobody else touching
    for (let t = 0; t < 260; t++) C.forEach((p, i) => {
      if (rim[i] || i === hub) return;
      const n = [0, 0, 0]; let W = 0;
      C.forEach((q, j) => { if (i === j || rim[j]) return; const want = gapOf(i, j), d = dist(p, q), on = live.has(pairKey(i, j)), v = (on ? 14 : d < want ? 5 : .5) / (want * want); W += v; for (let k = 0; k < 3; k++) n[k] += v * (q[k] + want * (p[k] - q[k]) / d); });
      if (W) for (let k = 0; k < 3; k++) p[k] = n[k] / W;
    });
    for (let t = 0; t < 120; t++) for (let i = 0; i < G; i++) for (let j = 0; j < i; j++) {
      if (rim[i] || rim[j]) continue;
      const d = dist(C[i], C[j]), on = live.has(pairKey(i, j)), lo = on ? gapOf(i, j) : (big[i] + big[j]) * 1.03, e = d < lo ? lo - d : on ? (lo - d) * .5 : 0;
      if (e) { const a = C[i].slice(); push(C[i], C[j], e * .4); push(C[j], a, e * .4); }
    }
    // 2. what's inside: apart from each other, in their bubble; the mixed ones where two cross, the rest clear of the crossing
    real.forEach(b => {
      if (b.h >= 0) { const d = dist(C[b.g], C[b.h]), at = (d + big[b.g] - big[b.h]) / 2 / d; P[b.i] = P[b.i] || C[b.g].map((v, k) => v + (C[b.h][k] - v) * at + Math.sin(b.i * 7.3 + k * 2.1) * .2 * b.r); }
      else if (!P[b.i]) { const x = map.subs[b.i], q = big[b.g] / map.mains[b.g].r; P[b.i] = [x.x, x.y, x.z].map((v, k) => C[b.g][k] + (v - M0[b.g][k]) * q * .8); }
    });
    const nb = map.mains.map((_, g) => links.filter(l => l.g === g || l.h === g).map(l => l.g === g ? l.h : l.g));
    for (let t = 0; t < 150; t++) {
      for (let x = 0; x < real.length; x++) for (let y = 0; y < x; y++) {
        const a = real[x], b = real[y]; if (a.g !== b.g && a.h !== b.g && a.g !== b.h && (a.h < 0 || a.h !== b.h)) continue;
        const d = dist(P[a.i], P[b.i]), o = (a.r + b.r) * 1.03 - d;
        if (o > 0) { const q = b.v / (a.v + b.v), at = P[a.i].slice(); push(P[a.i], P[b.i], o * q); push(P[b.i], at, o * (1 - q)); }
      }
      real.forEach(b => {
        const p = P[b.i];
        if (b.h >= 0) { const o = dist(p, C[b.h]) - big[b.h] + (b.pair ? .5 * b.r : 0); if (o > 0) push(p, C[b.h], -o * .6); if (b.pair) { const e = dist(p, C[b.g]) - big[b.g] + .5 * b.r; if (e > 0) push(p, C[b.g], -e * .6); return; } }
        else nb[b.g].forEach(h => { const o = big[h] + b.r * .9 - dist(p, C[h]); if (o > 0) push(p, C[h], o * .35); });
        const e = dist(p, C[b.g]) + b.r * 1.02 - big[b.g]; if (e > 0) push(p, C[b.g], -e);
      });
    }
    // 3. a bubble too full to hold its own grows a little, and round again
    if (pass < 3) inG.forEach((l, g) => { let o = 0; l.forEach((a, x) => l.forEach((b, y) => { if (y < x) o = Math.max(o, ((a.r + b.r) - dist(P[a.i], P[b.i])) / Math.max(a.r, b.r)); })); if (o > .12) big[g] = Math.min(big0[g] * 1.12, big[g] * (1 + Math.min(.06, o * .3))); });
  }
  rimRound(C, big, rim, i => real.forEach(b => { if (b.g === i && b.h < 0) P[b.i] = null; }));
  real.forEach(b => { if (!P[b.i]) { const x = map.subs[b.i], q = big[b.g] / map.mains[b.g].r; P[b.i] = [x.x, x.y, x.z].map((v, k) => C[b.g][k] + (v - M0[b.g][k]) * q); } });
  const f = fitAll(C, big), M = f.m, at = v => v.map((x, k) => (x - f.mid[k]) * f.f);
  const balls = B.map((b, i) => P[i] ? [...at(P[i]), b.r * f.f] : [...M[b.g].slice(0, 3), 1e-4]);
  // each album in its ball, the best known in the middle
  const seen = B.map(() => 0), count = B.map(() => 0); L.forEach(a => { count[bodyOf[a.artist.n]]++; });
  const place = [], sc = new Float32Array(L.length), side = new Float32Array(L.length);
  FAMED.forEach(i => {
    const a = L[i], b = bodyOf[a.artist.n], q = balls[b], n = seen[b]++, r = Math.cbrt((n + .5) / count[b]) * q[3] * .97, c = 1 - 2 * ((n * .7548777 + .5) % 1), z = n * 2.399963, e = Math.sqrt(1 - c * c);
    place[i] = [q[0] + r * e * Math.cos(z), q[1] + r * c, q[2] + r * e * Math.sin(z)];
    sc[i] = Math.max(.5, Math.min(1.5, q[3] / Math.cbrt(count[b]) / PITCH)); side[i] = B[b].h >= 0 && SEC[a.artist.n] ? SEC[a.artist.n].h : map.subs[a.artist.sub].g;
  });
  return { m: M, s: balls.slice(0, NS), q: balls.slice(NS), at: place, sc, side, body: L.map(a => bodyOf[a.artist.n]) };
}
const FAMED = L.map((_, i) => i).sort((a, b) => L[b].artist.fans - L[a].artist.fans || a - b), PITCH = map.subs.reduce((t, x) => t + x.r / Math.cbrt(x.n), 0) / NS;
const none = () => PAIRS.map(([g, h]) => [0, 0, 0, 1e-4]);
function fill(o) {                                                            // the map file's own arrangement, resized: every album at its one home
  o.at = L.map((a, i) => { const s = o.s[SUB_OF[i]], b = BASE.s[SUB_OF[i]], q = s[3] / b[3]; return [0, 1, 2].map(k => s[k] + (map.place[i][k] - b[k]) * q); });
  o.sc = Float32Array.from(L, (a, i) => Math.max(.5, Math.min(1.5, o.s[SUB_OF[i]][3] / BASE.s[SUB_OF[i]][3]))); o.side = Float32Array.from(L, a => map.subs[a.artist.sub].g); o.q = none(); o.body = SUB_OF; return o;
}
const shapeOf = p => { let o; if (S.mixed) o = shapeMixed(p); else { links = []; o = fill(shapeApart(p)); } o.m[V] = [0, 0, 0, 1];
  if (S.scope && S.focus === V) o.body = L.map(a => S.scope.has(a) ? a.artist.sub : -1); else if (S.scope && S.sub === PICKED) o.body = L.map((a, i) => S.scope.has(a) ? PICKED : o.body[i]);
  if (S.art >= 0 && S.focus >= 0 && !A[S.art].albums.some(a => o.body[a.n] === S.sub)) S.sub = o.body[A[S.art].albums[0].n];
  if (S.focus < 0 || (S.sub >= 0 && !o.body.includes(S.sub))) S.sub = -1; if (S.sub < 0) S.art = -1;
  o.c = o.m[S.focus < 0 ? V : S.focus];
  return S.art >= 0 ? artShape(o) : S.time ? timeShape(o, p) : S.focus < 0 ? o : focusShape(o, S.focus, p, S.sub); };
/* ONE GENRE, OPENED UP (Eric 12-29: metaballs, then "it feels a bit flat … an axis of
   temperament like one of those political axis charts but 3d"). A mood compass:
     left-right  dark  -> bright        up  calm -> intense        depth  acoustic -> electronic
   Each sub-genre is rated 0-10 on the three BY HAND (MOOD; nobody publishes this), an
   artist of two genres sits between their two ratings, a ball where its artists average.
   Relative to the genre: the middle = that genre's own middle, so Metal isn't all in one
   corner. Then the balls are only moved apart enough to read (ROOM). A join still
   means "fans of these also like those" (KIN and up): a neck is grown between the two, or
   a thin line where their moods are too far apart for one (NECK). Size = this person's plays, never too small to read. */
const MOOD = {}, AXES = [['Dark', 'Bright'], ['Calm', 'Intense'], ['Acoustic', 'Electronic']], ROOM = 1.75, NECK = .7;
`Alternative: Alternative rock 5 6 3, Art pop 5 4 6, Art rock 4 5 4, Dream pop 5 3 6, Emo 3 7 2, Grunge 2 8 2, Noise pop 5 7 4, Post-punk 2 6 4, Sadcore 1 2 2, Shoegaze 4 6 5
Classical: Minimalism 5 2 1
Country: Country rock 7 5 2, Honky tonk 6 4 1, Red dirt 5 4 1
Electronic: Downtempo 5 2 7, Drum & Bass 5 9 9, Dubstep 2 8 10, Electro 7 7 9, Hyperpop 8 9 10, IDM 4 5 10, Jungle 4 9 9, Techno 2 7 10, Trance 7 8 10, Trip-hop 2 3 7, Synthpop 7 6 9, UK Garage 6 6 9
Experimental: Avant-garde 3 5 4, Glitch 4 4 10, Lowercase 4 1 6, Plunderphonics 6 5 8
Folk: Celtic 7 5 0, Folk rock 6 4 1, Psych folk 5 3 2, Songwriter 4 2 1
Hip-Hop: Abstract 3 5 6, Boom bap 5 6 5, Cloud rap 3 4 9, Conscious 5 5 5, Experimental 3 8 8, G-funk 7 5 7, Gangsta 2 7 6, Horrorcore 0 9 8, Jazz rap 6 4 3, Korean 6 6 7, Lo-fi hip-hop 5 1 6, Trap 3 8 9
Indie: Baroque pop 6 4 1, Bedroom pop 6 2 5, Chamber pop 5 3 2, Indie Folk 5 3 1, Indie electro 7 6 8, Indie pop 7 5 4, Indie rock 6 6 2, Lo-fi 5 2 4
Jazz: Cool jazz 5 2 0, Fusion 6 6 4, Lounge 7 2 2, Modal 4 3 0, Nu jazz 6 4 6, Spiritual jazz 5 5 0, Swing 8 6 0
Metal: Nu metal 2 9 4, Power metal 6 10 3
Pop: Bubblegum 10 7 7, City pop 8 5 6, Dance pop 8 8 8, Electropop 7 7 9, J-pop 8 7 6, K-Pop 8 8 8, Power pop 8 7 2, Psychedelic pop 6 4 4, Teen pop 8 6 6
Punk: Art punk 4 7 3, Pop punk 7 9 2, Proto-punk 5 8 2
R&B: Alternative 3 3 7, Boogie 9 7 6, Contemporary 6 4 6, Disco 9 8 5, Electronic soul 5 3 8, Funk 8 7 3, Motown 9 6 1, Neo-soul 6 3 3, Psychedelic soul 6 5 3, Quiet storm 6 2 4, Soul 7 4 1
Rock: Garage rock 6 8 2, Glam rock 8 7 2, Hard rock 5 9 2, J-rock 7 8 3, Psychedelic 5 5 3
Soundtrack: Ambient score 4 1 7, Anime 7 6 5, Film score 4 4 1, Horror score 0 5 5, Orchestral 5 5 0, Synth score 3 4 9, Video game 6 5 6
World: Bossa nova 7 2 0`.split('\n').forEach(l => { const [g, r] = l.split(': '); r.split(', ').forEach(x => { const w = x.split(' '), v = w.splice(-3).map(Number); MOOD[g + '|' + w.join(' ')] = v; }); });
const moodOf = map.subs.map(x => MOOD[map.mains[x.g].name + '|' + x.name] || [5, 5, 5]);
/* EVERY ALBUM'S OWN MOOD (Eric 12-29: Yeezus read bright, Gesaffelstein calm and acoustic: a
   record only had its sub-genre's mood, blurred toward related artists). algo-moods.txt =
   ~900 artists and the records unlike the rest, by hand. Nobody rated: half the sub-genre's,
   half the rated artists they share fans with; a rating is never blurred. */
const rated = new Map(), OWN_MOOD = {}, ratedAlb = new Set();
moodText.split('\n').forEach(l => { if (l[0] !== '#') l.trim().split('; ').forEach(e => { const m = e.match(/^(.+) (\d+) (\d+) (\d+)$/); if (!m) return; const v = m.slice(2).map(Number), [a, t] = m[1].split(' > '); if (a[0] === '~') OWN_MOOD[a.slice(1).toLowerCase()] = v; else { const x = K.find(a); if (!x) return; if (!t) rated.set(x.n, v); else (x.moods = x.moods || []).push([t.toLowerCase(), v]); } }); });
const moodA = (() => {
  const base = A.map(a => { const m = moodOf[a.sub], x = SEC[a.n]; return x ? m.map((v, k) => v * (1 - x.s) + moodOf[x.sub][k] * x.s) : m; });
  let out = base.map((m, i) => rated.get(i) || null);
  for (const [need, pull] of [[1, .5], [1, .35]]) { const was = out; out = was.map((m, i) => { if (m) return m; const N = [...K.N[i]].filter(j => was[j]); return N.length < need ? null : base[i].map((v, k) => v * (1 - pull) + pull * N.reduce((t, j) => t + was[j][k], 0) / N.length); }); }
  return out.map((m, i) => m || base[i]);
})();
const moodL = L.map(a => { const l = a.artist.moods, t = a.title.toLowerCase(), hit = l && l.filter(x => t === x[0] || (t.startsWith(x[0]) && !/[\p{L}\p{N}]/u.test(t[x[0].length] || ''))).sort((p, q) => q[0].length - p[0].length)[0]; if (!hit) return moodA[a.artist.n]; ratedAlb.add(a.n); return hit[1]; });
const KIN = .5, TINY = .42;
const OUT = 1.22, WIDE = 1.02;                                      // how far the axes run past the middle: x the balls' own reach that way, and at least x the whole shape (Eric 12-29: longer, outside, and never moving)
/* ONE SUB-GENRE OPEN (Eric 12-29; S.sub = its body): the same compass and balls one step
   further in. A ball = an artist: theirs first (most played), then the best known, LEADS at
   most; everyone else sits in the ball of the one they share most fans with. Moods = moodA / moodL. */
const LEADS = 20, OWN = 13, ALONE = 4;
/* WHAT A VIBE IS (Eric 12-29: "prototype how u would do vibe"). A place on the mood compass
   (dark-bright, calm-intense, acoustic-electronic, 0-10, by hand like MOOD), whatever the
   genre, and the artists on Deezer's playlist for it (algo-vibes.json) on top.
   @ = only these genres or sub-genres · #from-to = only those years · ! = a sound the map can't
   judge by mood (reggaeton, gospel): the playlist's artists only · x = never (Christmas needs
   Christmas records). Under MIN artists = the phone keeps its usual Deezer list. */
const SCORES = ['Chill', 'Late night', 'Rainy day', 'Studying'];                // film, game and anime scores fit these; elsewhere only if they're on the playlist
const VIBE = {}, MIN = 8, REACH = 3, PICKED = 9999, V = map.mains.length;      // S.sub = PICKED: a picked sub-genre as one body; S.focus = V: a vibe, all genres
`Chill 6 2 5: Lo-fi 5 1 6 @Hip-Hop|Lo-fi hip-hop;Indie|Lo-fi, Sunset soul 7 2 4 @R&B, Bedroom pop 6 2 5 @Indie;Pop, Slow R&B 5 2 6 @R&B, Bedroom electronic 5 2 8 @Electronic, Ambient 4 1 7 @Electronic;Experimental;Soundtrack|Ambient score, Tropical house 8 4 8 !, Bossa nova 7 2 0 @World|Bossa nova;Jazz, Dreamy 5 3 6
Late night 3 3 7: Cozy 5 1 4, Grime 2 7 8 !, Night drive 3 5 9, After hours 3 5 8, Slow jams 5 2 5 @R&B, Smoky jazz 3 2 1 @Jazz, Techno 2 7 10 @Electronic|Techno;Electronic|Electro, Trip-hop 2 3 7 @Electronic|Trip-hop;Electronic|Downtempo, Dubstep 2 8 10 @Electronic|Dubstep, Falling asleep 5 0 4
Gym 5 9 8: Rap 3 9 8 @Hip-Hop, Rock 5 9 2 @Rock;Metal;Punk;Alternative, Metal 2 10 3 @Metal;Rock|Hard rock, Phonk 1 9 9 !, Hardstyle 5 10 10 !, Boxing 4 9 6, Running 7 8 8, Yoga 6 1 4
House party 8 8 8: Hip-hop 6 7 7 @Hip-Hop, House 7 7 10 @Electronic, Disco 9 8 5 @R&B|Disco;R&B|Boogie;R&B|Funk, 2000s 8 8 7 #2000-2009, Pop 9 8 8 @Pop, Reggaeton 7 8 8 !, Afrobeats 8 7 7 !, Dancehall 7 8 8 !, Indie 7 7 5 @Indie;Alternative, Hyperpop 8 9 10 @Electronic|Hyperpop
Christmas party 8 5 3 x: Pop 8 5 3 x, Jazz 8 5 3 x, Soul 8 5 3 x, Hip-hop 8 5 3 x, Rock 8 5 3 x, Metal 8 5 3 x, Folk 8 5 3 x, Quiet piano 8 5 3 x
Road trip 7 6 4: Classic rock 7 7 2 @Rock #1960-1989, Singalong 8 7 5, Country 6 4 1 @Country, Hip-hop 6 6 6 @Hip-Hop, Desert rock 5 6 2 !, Synthwave 5 6 9 @Electronic|Synthpop;Electronic|Electro;Soundtrack|Synth score, California 8 5 3
Rainy day 3 2 3: Jazz 4 2 1 @Jazz, Folk 4 2 1 @Folk;Indie|Indie Folk, Shoegaze 4 6 5 @Alternative|Shoegaze;Alternative|Dream pop, Trip-hop 2 3 7 @Electronic|Trip-hop;Electronic|Downtempo, Piano 4 1 1 @Classical;Jazz;Soundtrack, Blues 3 4 1 !, Sad covers 2 2 2 !
Heartbreak 2 3 4: Crying 1 2 3, Angry 2 8 5, Over it 5 6 6, Dancing it off 7 8 9, R&B 3 3 6 @R&B, Rap 3 5 7 @Hip-Hop, Indie 3 3 3 @Indie;Alternative, Emo 3 7 2 @Alternative|Emo;Punk|Pop punk, Country 4 3 1 @Country
Studying 5 2 5: Lo-fi 5 1 6 @Hip-Hop|Lo-fi hip-hop;Indie|Lo-fi, Piano 5 1 0 @Classical;Jazz;Soundtrack, Classical 5 2 0 @Classical;Soundtrack|Orchestral, Jazz 5 2 1 @Jazz, Electronic 5 3 8 @Electronic, Downtempo 5 2 7 @Electronic|Downtempo;Electronic|Trip-hop, Video games 6 4 6 @Soundtrack|Video game
Coffee shop 7 3 2: Jazz 6 3 1 @Jazz, Acoustic 6 2 0 @Folk;Indie|Indie Folk, Bossa nova 7 2 0 @World|Bossa nova;Jazz, Soul 7 4 1 @R&B, Lo-fi 5 1 6 @Hip-Hop|Lo-fi hip-hop;Indie|Lo-fi, French 6 3 2 !
Dinner with friends 7 3 2: Jazz lounge 7 2 2 @Jazz, Soul 7 4 2 @R&B, Italian 7 4 1 !, Bossa nova 7 2 0 @World|Bossa nova;Jazz, Crooners 7 3 0 !, Cocktails 7 4 3, Indie disco 8 7 7 @Indie;Electronic|Synthpop;Alternative
Summer 9 7 6: Pool party 9 7 8, Barbecue 8 6 4, Surf bar 8 5 2, Ibiza 8 7 10 @Electronic, Afrobeats 8 7 7 !, Indie 8 6 4 @Indie;Alternative, Rock 8 7 3 @Rock;Alternative, Country 7 5 2 @Country, Throwbacks 8 6 4 #1960-1999
Feel good 9 6 5: Soul 8 5 1 @R&B, Funk 8 7 3 @R&B|Funk;R&B|Disco;R&B|Boogie, Pop 9 7 7 @Pop, Indie 8 6 4 @Indie;Alternative, 80s 8 7 7 #1980-1989, 2000s 8 7 7 #2000-2009, K-pop 8 8 8 @Pop|K-Pop, Gospel 8 6 1 !, Morning 8 4 3`.split('\n').forEach(l => {
  const at = l.indexOf(': '), read = t => { const m = t.match(/^(.+?) (\d+) (\d+) (\d+)(?: @(.+?))?(?: #(\d+)-(\d+))?(?: ([!x]))?$/); return [m[1], { mood: [+m[2], +m[3], +m[4]], only: m[5] ? m[5].split(';') : null, years: m[6] ? [+m[6], +m[7]] : null, list: m[8] === '!', never: m[8] === 'x' }]; }, [w, o] = read(l.slice(0, at));
  VIBE[w + '|'] = o; l.slice(at + 2).split(', ').forEach(t => { const [s, q] = read(t); VIBE[w + '|' + s] = q; });
});
/* what a pick on the phone takes in: fit = per album, 0 out .. 1 right in it.
   TOO FEW ON THE MAP (Eric 12-29: "if i choose classical u can give me recommended as well as
   classical plus genres i like, associated but trying to be near"): `wide` = what there is
   (core) plus the NEAR_N artists nearest it, by mood, shared fans, related genres and how much
   this person plays that genre. The phone also mixes in Deezer's own list for it (`real`). */
/* A VIBE IS NEVER PADDED (Eric 12-29: Quiet piano for Christmas gave "some random Kanye West
   album" between the good ones): in it = on the playlist, or by someone on it and in the mood, or
   in its genres and the mood, or (no genre named) very near the mood AND tied to someone on it.
   Deezer's playlist goes between, and is the whole list when nothing here fits. */
const ENOUGH_G = 25, ENOUGH_ALL = 60, NEAR_N = 140;
const meanMood = l => [0, 1, 2].map(k => l.reduce((t, a) => t + moodL[a.n][k], 0) / l.length);
function scopeOf(p) {
  const fit = new Float64Array(L.length), seeds = new Set(((vibes[p.w + '|' + p.sub] || {}).a || []).map(id => K.byId.get(id)).filter(Boolean).map(a => a.n));
  const label = p.sub || p.w, own = a => [map.subs[a.sub], ...(SEC[a.n] ? [map.subs[SEC[a.n].sub]] : [])], v = p.tab === 'Vibe' ? VIBE[p.w + '|' + p.sub] || { mood: [5, 5, 5], list: true } : null;
  if (v) {
    const score = SCORES.includes(p.w), isIt = A.map(a => { const o = own(a); if (!v.only) return score || map.mains[o[0].g].name !== 'Soundtrack' ? 1 : 0; const i = o.findIndex(s => { const g = map.mains[s.g].name; return v.only.includes(g) || v.only.includes(g + '|' + s.name); }); return i < 0 ? 0 : i ? .5 : 1; });
    const onIt = new Set((vibes[p.w + '|' + p.sub] || {}).l || []), kin = new Set(); seeds.forEach(i => K.N[i].forEach(j => kin.add(j)));
    if (!v.never) L.forEach(a => { if (v.years && !(a.year >= v.years[0] && a.year <= v.years[1])) return; const i = a.artist.n, near = Math.exp(-((dist(moodL[a.n], v.mood) / REACH) ** 2)); fit[a.n] = onIt.has(a.id) ? near > .3 ? 1 : 0 : seeds.has(i) ? near > .4 ? .45 + .55 * near : 0 : v.list || !isIt[i] ? 0 : v.only ? near > (isIt[i] < 1 ? .6 : .45) && (isIt[i] === 1 || kin.has(i)) ? (.2 + .6 * near) * isIt[i] : 0 : near > .6 && kin.has(i) ? .7 * near : 0; });
  } else {
    const same = s => s.name.toLowerCase() === p.sub.toLowerCase(), here = s => map.mains[s.g].name === p.w, ball = p.sub && map.subs.some(s => same(s) && here(s)), other = p.sub && !ball && map.subs.some(same);
    A.forEach(a => { const o = own(a), i = o.findIndex(s => p.sub ? same(s) && (other || here(s)) : here(s)), f = i >= 0 ? i ? .6 : 1 : p.sub && !ball && !other && seeds.has(a.n) ? 1 : 0; if (f) a.albums.forEach(x => { fit[x.n] = f; }); });
  }
  const inn = () => L.filter(a => fit[a.n] > 0), artists = l => new Set(l.map(a => a.artist.n)), core = inn(), coreWho = artists(core), isCore = new Set(core), wide = !v && coreWho.size < (p.sub ? ENOUGH_G : ENOUGH_ALL);
  const mood = v ? v.mood : (p.sub && coreWho.size < MIN && OWN_MOOD[p.sub.toLowerCase()]) || (core.length ? meanMood(core) : [5, 5, 5]);
  if (wide) {
    const home = map.mains.findIndex(m => m.name === p.w), kin = home < 0 ? [] : map.mains[home].near, plays = map.mains.map(() => 0); S.person.artists.forEach(x => { plays[map.subs[x.a.sub].g] += x.w; }); const most = Math.max(1e-9, ...plays), hub = new Set([...coreWho, ...seeds]);
    const top = A.map(a => {
      if (coreWho.has(a.n)) return null; const g = map.subs[a.sub].g, k = kin.indexOf(map.mains[g].name), tied = [...K.N[a.n]].some(j => hub.has(j)) ? .3 : 0, base = (g === home ? .3 : k >= 0 ? .25 - .05 * k : 0) + tied + .35 * Math.sqrt(plays[g] / most);
      const l = a.albums.map(x => [Math.exp(-((dist(moodL[x.n], mood) / REACH) ** 2)), x]).filter(x => x[0] > .22 || tied); return l.length ? { l, v: base + .7 * Math.max(...l.map(x => x[0])) } : null;
    }).filter(Boolean).sort((x, y) => y.v - x.v).slice(0, NEAR_N), hi = top.length ? top[0].v : 1;
    top.forEach(t => t.l.forEach(([near, x]) => { fit[x.n] = .3 + .35 * t.v / hi + .2 * near; }));
  }
  if (v || wide) {                                                    // the 22 sub-genres it draws most from: more balls than that can't be read
    const by = new Map(); L.forEach(a => { if (fit[a.n]) by.set(a.artist.sub, (by.get(a.artist.sub) || 0) + fit[a.n] * (wide && isCore.has(a) ? 50 : 1)); });
    const keep = new Set([...by].sort((x, y) => y[1] - x[1]).slice(0, 22).map(x => x[0])); L.forEach(a => { if (!keep.has(a.artist.sub)) fit[a.n] = 0; });
  }
  const albums = inn(), who = artists(albums); if (!who.size) return null;
  return { fit, has: a => fit[a.n] > 0, albums, who, seeds: new Set([...seeds].filter(i => who.has(i))), label, vibe: v, mood, wide, isCore, coreWho: artists(albums.filter(a => isCore.has(a))), real: wide || !!v };
}
const moodWords = m => { const w = m.map((x, k) => [Math.abs(x - 5), AXES[k][x > 5 ? 1 : 0].toLowerCase()]).filter(x => x[0] >= 1.5).sort((a, b) => b[0] - a[0]).map(x => x[1]); return w.length ? w.join(', ') : 'in the middle of everything'; };
const scoped = a => S.focus === V && S.scope ? S.scope.has(a) : true;
function leadsOf(o, sub, w) {
  const n = new Map(); const ok = theirs(); L.forEach((a, i) => { if (o.body[i] === sub && ok(a)) n.set(a.artist.n, (n.get(a.artist.n) || 0) + 1); });
  const all = [...n.keys()].sort((a, b) => w[b] - w[a] || A[b].fans - A[a].fans || a - b), own = all.filter(a => w[a] > 0).slice(0, OWN), famed = all.filter(a => !own.includes(a)).sort((a, b) => A[b].fans - A[a].fans || a - b);
  const lead = [...own, ...famed].slice(0, LEADS), inside = new Map(lead.map(a => [a, { b: a, lead: A[a], w: 0, n: 0, h: -1, arts: new Set(), mood: moodA[a] }]));
  all.forEach(a => {
    let to = a;
    if (!inside.has(a)) { const mine = new Set(K.N[a]); let best = -1e9; lead.forEach(l => { const T = [...K.N[l]], s = (mine.has(l) ? 3 : 0) + T.filter(x => mine.has(x)).length / Math.sqrt((T.length + 1) * (mine.size + 1)) * 4 - dist(moodA[a], moodA[l]) * .2; if (s > best) { best = s; to = l; } }); }
    const x = inside.get(to); x.arts.add(a); x.n += n.get(a); x.w += w[a];
  });
  // a record far from the artist's others (Yeezus) stands on its own, tied to them
  const odd = L.filter((a, i) => o.body[i] === sub && ratedAlb.has(i) && inside.has(a.artist.n) && n.get(a.artist.n) > 1).map(a => { const l = a.artist.albums.filter(x => x !== a), m = meanMood(l); return [dist(moodL[a.n], m), a]; }).filter(x => x[0] >= ALONE).sort((x, y) => y[0] - x[0]);
  const out = new Map(); odd.forEach(([, a]) => { const x = inside.get(a.artist.n), had = out.get(a.artist.n) || 0; if (inside.size >= LEADS + 8 || had >= 3 || x.n < 2 || had + 1 >= n.get(a.artist.n)) return; out.set(a.artist.n, had + 1); const w1 = w[a.artist.n] / n.get(a.artist.n); x.n--; x.w -= w1; inside.set('L' + a.n, { b: 'L' + a.n, alb: a.n, of: a.artist.n, lead: { name: a.title.replace(/ [([].*$/, '') }, w: w1, n: 1, h: -1, arts: new Set(), mood: moodL[a.n] }); });
  out.forEach((k, i) => { inside.get(i).mood = meanMood(A[i].albums.filter(x => !inside.has('L' + x.n))); });
  return inside;
}
/* ONLY YOURS inside a genre, sub-genre or artist (Eric 12-30: "just see the ones we listened
   to"): only the balls of artists this person plays, or has an album of in a list that's on. */
const theirs = () => { if (!S.only) return () => true; const s = new Set(S.lists.mine.map(x => x.a.artist.n)); S.person.artists.forEach(x => s.add(x.a.n)); return a => s.has(a.artist.n); };
function insideOf(o, g, person, sub) {
  let inside = new Map(); const w = new Float64Array(A.length);
  person.artists.forEach(x => { w[x.a.n] += x.w; }); person.via.forEach(v => v.near.forEach(a => { w[a.n] += v.w / v.near.length; }));
  if (sub >= 0) return leadsOf(o, sub, w);
  const ok = theirs();
  L.forEach((a, i) => { if (!ok(a)) return; const m = map.subs[a.artist.sub].g, h = g === V ? m : o.side[i]; if (g === V ? o.body[i] < 0 : m !== g && h !== g) return; const b = o.body[i]; if (!inside.has(b)) inside.set(b, { b, w: 0, n: 0, h: -1, arts: new Set() }); const x = inside.get(b); x.n++; if (!x.arts.has(a.artist.n)) { x.arts.add(a.artist.n); x.w += w[a.artist.n]; } if (m !== h) x.h = m === g ? h : m; });
  return inside;
}
const nothing = o => { const c = o.c; o.axes = [0, 1, 2].map(k => [-1, 1].map(e => [0, 1, 2].map(q => c[q] + (q === k ? e : 0) * c[3]))); o.reach = [c[3] * 1.1, c[3] * 1.1]; o.blobs = []; o.kin = []; return o; };
function focusShape(o, g, person, sub = -1) {
  const inside = insideOf(o, g, person, sub); if (!inside.size) return nothing(o);
  const B = [...inside.values()], n = B.length, all = B.reduce((t, x) => t + x.w, 0), alb = B.reduce((t, x) => t + x.n, 0), at = new Map();
  B.forEach((x, i) => { x.part = all ? x.w / all : 0; x.v = all ? .12 * x.n / alb + .88 * x.part : x.n / alb; x.arts.forEach(a => at.set(a, i)); });
  const top = Math.cbrt(Math.max(...B.map(x => x.v))); B.forEach(x => { x.r = Math.max(TINY, Math.cbrt(x.v) / top); });
  const M = B.map(() => new Float64Array(n)); at.forEach((i, a) => K.N[a].forEach(b => { const j = at.get(b); if (j !== undefined && j !== i) M[i][j]++; }));
  const deg = M.map(l => l.reduce((a, b) => a + b, 2)), rel = M.map((l, i) => Array.from(l, (v, j) => v / Math.sqrt(deg[i] * deg[j]))), most = Math.max(1e-6, ...rel.flat());
  const near = rel.map(l => l.map(v => Math.sqrt(v / most)));
  // each one's closest relative always counts, so nobody floats loose without reason
  const kin = near.map((l, i) => l.map((v, j) => v >= KIN || (v > .25 && (v === Math.max(...l) || v === Math.max(...near[j])))));
  B.forEach((x, i) => { if (x.alb === undefined) return; const j = at.get(x.of); if (j !== undefined) kin[i][j] = kin[j][i] = true; });
  // the compass: where each ball's artists average, stretched to fill the room this genre has,
  // but round a middle pulled toward neutral: in a genre where everyone is intense nobody sits at Calm (Gesaffelstein in Techno, Eric 12-29)
  if (sub < 0) B.forEach(x => { const l = x.b < NS ? null : [...x.arts]; x.mood = l ? [0, 1, 2].map(k => l.reduce((t, i) => t + moodA[i][k], 0) / l.length) : moodOf[x.b]; });
  compass(o, o.c, B, kin);
  if (sub < 0) B.forEach(x => { const t = x.b < NS ? o.s : o.q; t[x.b < NS ? x.b : x.b - NS] = [...x.p, x.r]; });
  // inside a ball the same compass again: its darkest records to the left, its most intense on top
  const alone = new Map(B.filter(x => x.alb !== undefined).map(x => [x.alb, x])), held = new Map();
  L.forEach((a, i) => { const x = sub < 0 ? inside.get(o.body[i]) : o.body[i] === sub ? alone.get(i) || B[at.get(a.artist.n)] : null; if (x) { if (!held.has(x)) held.set(x, []); held.get(x).push(i); } });
  held.forEach((l, x) => {
    const u = l.map(() => [0, 0, 0]), N = l.length;
    [0, 1, 2].forEach(k => l.map((i, q) => [moodL[i][k] + 1.8 * ((i * [.6180340, .7548777, .5698403][k] + .37 * k) % 1), q]).sort((p, q) => p[0] - q[0]).forEach(([, q], r) => { u[q][k] = 2 * (r + .5) / N - 1; }));
    l.forEach((i, q) => { const p = u[q], m = Math.max(...p.map(Math.abs)), f = m / (Math.hypot(...p) || 1) * x.r * .93; o.at[i] = p.map((v, k) => x.p[k] + v * f); o.sc[i] = Math.max(.35, Math.min(sub < 0 ? 1.5 : 2.2, x.r / Math.cbrt(N) / PITCH)); });
  });
  o.blobs = B; o.kin = kin; return o;
}
function compass(o, c, B, kin) {
  const n = B.length, span = [0, 1, 2].map(k => { const v = B.map(x => x.mood[k]), a = Math.min(...v), b = Math.max(...v); const c = (a + b) / 2 * .4 + 5 * .6; return [c, Math.max(1.25, b - c, c - a)]; }), wide = 1.05 * Math.cbrt(n) + .5;
  const T = B.map((x, i) => x.mood.map((v, k) => (v - span[k][0]) / span[k][1] * wide + .02 * Math.sin(i * 5.1 + k * 2))), P = T.map(p => p.slice());
  for (let t = 0; t < 400; t++) {
    P.forEach((p, i) => { for (let k = 0; k < 3; k++) p[k] += (T[i][k] - p[k]) * .06 * (1 - t / 400); });
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const d = dist(P[i], P[j]), e = (B[i].r + B[j].r) * (kin[i][j] ? 1.3 : ROOM) - d; if (e > 0) for (let k = 0; k < 3; k++) { const u = (P[i][k] - P[j][k]) / d * e * .5; P[i][k] += u; P[j][k] -= u; } }
  }
  const lo = [0, 1, 2].map(k => Math.min(...P.map((p, i) => p[k] - B[i].r))), hi = [0, 1, 2].map(k => Math.max(...P.map((p, i) => p[k] + B[i].r))), mid = lo.map((v, k) => (v + hi[k]) / 2);
  const R = Math.max(...P.map((p, i) => Math.hypot(...p.map((v, k) => v - mid[k])) + B[i].r)), f = c[3] / R;
  B.forEach((x, i) => { x.p = P[i].map((v, k) => c[k] + (v - mid[k]) * f); x.r *= f; });
  const half = [0, 1, 2].map(k => Math.max((hi[k] - lo[k]) / 2 * OUT, R * WIDE) * (k === 1 ? 1 : 1.3));      // sideways and depth reach further: there's room, and a ball in front can't cover the word
  o.axes = [0, 1, 2].map(k => [-1, 1].map(e => [0, 1, 2].map(q => c[q] + (q === k ? e * half[k] : Math.max(-.3 * R, Math.min(.3 * R, -mid[q]))) * f)));
  o.reach = [Math.max(half[0] * .9 + half[2] * .42, ...P.map((p, i) => Math.abs(p[0] - mid[0]) * .86 + Math.abs(p[2] - mid[2]) * .5 + B[i].r / f)) * f, Math.max(half[1], ...P.map((p, i) => Math.abs(p[1] - mid[1]) * .95 + Math.abs(p[2] - mid[2]) * .25 + B[i].r / f)) * f];
  return o;
}
/* AN ARTIST OPENED UP (Eric 12-30). The map has their three or four best-known albums; the rest
   is asked when they're opened: Deezer's list (albums and EPs, editions of one record joined)
   and Wikidata for the day each first came out. The map's own show at once.
   Mood = algo-moods.txt where the record is rated, else the artist's own, so unrated ones sit
   together. Size = fans, gold = theirs, joined = one record to the next, in order of release. */
const DISCS = new Map(), RECORDS = 36;
const oneOf = t => bare(t.replace(/\s+-\s+(ep|single|deluxe|remaster\w*|expanded)( edition)?$/i, '')) || K.key(t), plain = t => t.replace(/\s*[([][^)\]]*(remaster|deluxe|edition|version|anniversary|expanded|bonus)[^)\]]*[)\]]/gi, '') || t;
function discOf(n) {
  if (DISCS.has(n)) return DISCS.get(n);
  const a = A[n], d = { by: new Map(), wait: true }; DISCS.set(n, d);
  const add = r => { const k = oneOf(r.title), o = d.by.get(k); if (!o) { d.by.set(k, r); return; } o.at = Math.min(o.at, r.at); if (!o.x && r.fans > o.fans) Object.assign(o, { id: r.id, img: r.img, title: r.title }); o.fans = Math.max(o.fans, r.fans); };
  a.albums.forEach(x => add({ title: x.title, at: x.year + .5, id: x.id, img: x.img, fans: x.fans, x }));
  const when = s => { const [y, m = 7, q = 1] = String(s || '').split('-').map(Number); return y > 1900 ? y + (m - 1) / 12 + (q - 1) / 365 : 0; };
  const wiki = async () => {                                         // every record Wikidata has for this Deezer artist, with its first date
    const q = `SELECT ?l (MIN(?d) AS ?y) WHERE { ?a wdt:P2722 "${+a.id}" . ?r wdt:P175 ?a ; wdt:P577 ?d ; wdt:P31 ?t ; rdfs:label ?l . VALUES ?t { wd:Q482994 wd:Q208569 wd:Q169930 wd:Q222910 wd:Q209939 wd:Q4176708 wd:Q105543609 } FILTER(LANG(?l) IN ("en","mul")) } GROUP BY ?l`;
    try { return (await (await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q))).json()).results.bindings.filter(x => x.y); } catch (e) { return []; }
  };
  // Deezer allows 50 questions in 5 seconds and the phone asks too, so a refusal is asked again
  const list = async () => { for (let k = 0; k < 4; k++) { const r = await dz(`artist/${a.id}/albums?limit=100`); if (r) return r; await new Promise(ok => setTimeout(ok, 2000)); } return null; };
  Promise.all([list(), Promise.race([wiki(), new Promise(ok => setTimeout(() => ok([]), 5000))])]).then(([r, old]) => {
    ((r || {}).data || []).forEach(x => { if (/^(album|ep)$/.test(x.record_type) && x.md5_image && !/karaoke|commentary|instrumentals?\b/i.test(x.title)) add({ title: x.title, at: when(x.release_date) || 0, id: x.id, img: x.md5_image, fans: x.fans || 0 }); });
    old.forEach(x => { const o = d.by.get(oneOf(x.l.value)), t = when(x.y.value.slice(0, 10)); if (o && t && !/[([][^)\]]*(soundtrack|live)/i.test(o.title) && (t < o.at || !o.at || o.x && Math.floor(t) === Math.floor(o.at))) o.at = t; });
    d.by.forEach((o, k) => { if (!o.at) d.by.delete(k); });
    d.wait = false; d.failed = !r; if (!r) DISCS.delete(n); if (S.art === n) run(true, true);
  });
  return d;
}
// what this person has of one artist: the map's albums in their history, and yours by name from the app's lists
function heardOf(n) {
  const M = new Map(S.lists.mine.filter(x => x.a.artist.n === n).map(x => [oneOf(x.a.title), x.what.filter(Boolean).join(', ') || 'Theirs']));
  if (S.who === 'eric') { const m = mine(), say = { reviews: 'Reviewed', fav: 'Favorite', listened: 'Listened', later: 'Listen later' }; for (const k in say) if (on.has(k)) (m[k] || []).forEach(r => { if (K.find(r[0]) === A[n] && !M.has(oneOf(r[1]))) M.set(oneOf(r[1]), say[k]); }); }
  return M;
}
/* a record that isn't on the map stands in as an album of its artist's (n = their best known one
   there), so the phone, the facts and what plays next take it like any other */
function asAlbum(r, a) {
  if (r.x) return r.x; if (r.as) return r.as;
  const host = [...a.albums].sort((p, q) => q.fans - p.fans)[0];
  return r.as = { ...host, disc: true, title: r.title, id: r.id, img: r.img, fans: r.fans, year: Math.floor(r.at), get p() { const b = S.art === a.n && goal.blobs && goal.blobs.find(x => x.rec === r); return b ? b.p : host.p; } };
}
function artShape(o) {
  const a = A[S.art], c = o.c, was0 = goal.disc && goal.disc.a === a ? goal.disc.d : null, d = was0 && was0.failed ? was0 : discOf(a.n), own = heardOf(a.n), rate = a.moods || [];
  const l = [...d.by].filter(([k]) => !S.only || own.has(k)).sort((p, q) => own.has(q[0]) - own.has(p[0]) || q[1].fans - p[1].fans).slice(0, RECORDS).sort((p, q) => p[1].at - q[1].at);
  o.disc = { a, d, shown: l.length, all: d.by.size, own: [...d.by.keys()].filter(k => own.has(k)).length, wait: d.wait, failed: d.failed };
  if (!l.length) return nothing(o);
  const top = Math.max(1, ...l.map(x => x[1].fans));
  const B = l.map(([k, r]) => { const t = r.title.toLowerCase(), m = rate.filter(x => t.startsWith(x[0])).sort((p, q) => q[0].length - p[0].length)[0]; return { b: 'R' + r.id, rec: r, lead: { name: plain(r.title) }, what: own.get(k) || '', part: own.has(k) ? 1 : 0, n: 1, h: -1, arts: new Set([a.n]), mood: r.x ? moodL[r.x.n] : m ? m[1] : moodA[a.n], r: Math.max(.45, Math.cbrt(r.fans / top)) }; });
  const kin = B.map((_, i) => B.map((_, j) => Math.abs(i - j) === 1));
  if (!S.time) compass(o, c, B, kin);
  else {
    const Y = yearsOf(B.map(x => x.rec.at)), u = .2 * Math.min(1, Math.sqrt(9 / B.length)), mid = moodA[a.n];
    const P = B.map((x, i) => [Y.x(x.rec.at), ...[1, 2].map(k => (x.mood[k] - mid[k]) / 5 * .8 + .05 * Math.sin(i * 2.4 + k * 1.6))]); B.forEach(x => { x.r *= u; });
    for (let t = 0; t < 200; t++) for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) { const e = (B[i].r + B[j].r) * 1.12 - dist(P[i], P[j]); if (e > 0) { const q = Math.hypot(P[i][1] - P[j][1], P[i][2] - P[j][2]) || 1; for (const k of [1, 2]) { const v = (P[i][k] - P[j][k]) / q * e * .3; P[i][k] += v; P[j][k] -= v; } } }
    timeBox(o, c, B, P, Y);
    B.forEach((x, i) => { x.p = P[i].map((v, k) => c[k] + v * c[3]); x.r *= c[3]; });
  }
  B.forEach(x => { if (x.rec.x) o.at[x.rec.x.n] = x.p.slice(); });
  o.blobs = B; o.kin = kin; return o;
}
/* OVER TIME (Eric 12-30: "in 3d space over time … similar to the listeners type but plotted
   with a time vector"). Left to right = the year a record came out; up is still calm to intense
   and depth acoustic to electronic. Every genre / sub-genre / artist is a river of metaballs:
   as thick as the albums on the map from those years (Only yours: theirs), gold where this
   person has some of them, rising and sinking a little as its sound changed. An album sits in
   its river at its own year. An artist's river is their own albums only. */
const TX = 1.3, TY = .74, TZ = .6;
function yearsOf(l) {                                              // the stretch of years, and where one of them is (-TX .. TX)
  const s = [...l].sort((a, b) => a - b); let lo = Math.floor(s[Math.floor(s.length * .008)]), hi = Math.ceil(s[s.length - 1] + .01); if (hi - lo < 6) { const m = 6 - hi + lo; lo -= Math.ceil(m / 2); hi += Math.floor(m / 2); }
  const step = [1, 2, 5, 10, 20].find(v => (hi - lo) / v <= 8) || 20, ticks = []; for (let y = Math.ceil(lo / step) * step; y <= hi; y += step) ticks.push(y);
  return { lo, hi, ticks, x: y => (Math.max(lo, Math.min(hi, y)) - lo) / (hi - lo) * 2 * TX - TX };
}
function timeBox(o, c, B, P, Y) {                                   // P in units of the ball's radius: centred, then the axes, the years and the camera's room round it
  const ends = [1, 2].map(k => { const lo = Math.min(...P.map((p, i) => p[k] - B[i].r)), hi = Math.max(...P.map((p, i) => p[k] + B[i].r)), m = (lo + hi) / 2; P.forEach(p => { p[k] -= m; }); return (hi - lo) / 2; });
  const hy = Math.max(.5, ends[0] + .06), hz = Math.max(.4, ends[1] + .06), at = p => p.map((v, k) => c[k] + v * c[3]), end = TX + .12;
  o.axes = [[[-end, -hy, -hz], [end, -hy, -hz]], [[-end, -hy, -hz], [-end, hy, -hz]], [[-end, -hy, -hz], [-end, -hy, hz]]].map(l => l.map(at));
  o.ticks = Y.ticks.map(y => ({ y, p: at([Y.x(y), -hy, hz]), q: at([Y.x(y), -hy, -hz]) }));
  o.box = [end + .1, hy + .12, hz + .12]; o.top = at([0, hy, 0]); o.reach = [(TX + .2 + hz * .62) * c[3], (hy + hz * .3) * c[3]];
}
const NT = 110;
function timeShape(o, person) {
  const c = o.c, whole = S.focus < 0, sub = S.sub, inside = whole ? new Map(map.mains.map((_, g) => [g, { b: g, h: -1, arts: new Set() }])) : insideOf(o, S.focus, person, sub), hist = new Map(S.lists.mine.map(x => [x.a.n, x.w]));
  inside.forEach((x, k) => { x.l = []; if (x.alb !== undefined) inside.delete(k); });
  const loose = []; L.forEach((a, i) => { if (S.only && !hist.has(i)) return; const x = whole ? inside.get(mainOf(a)) : sub < 0 ? inside.get(o.body[i]) : o.body[i] === sub ? inside.get(a.artist.n) : null; if (x) x.l.push(i); else if (sub >= 0 && o.body[i] === sub) loose.push(i); });
  const B = [...inside.values()].filter(x => x.l.length), n = B.length; if (!n) return nothing(o);
  const Y = yearsOf(B.flatMap(x => x.l.map(i => L[i].year))), span = Y.hi - Y.lo, sig = sub >= 0 ? Math.max(.45, span * .011) : Math.max(.9, span * .02), yr = i => L[i].year + .1 + .8 * ((i * .6180340) % 1);
  let most = 0, hot = 0;
  B.forEach(x => {                                                   // per slice of time: how many, how much of it theirs, and the mood
    const mean = x.mean = [0, 1, 2].map(k => x.l.reduce((t, i) => t + moodL[i][k], 0) / x.l.length); x.first = Math.min(...x.l.map(yr)); x.last = Math.max(...x.l.map(yr));
    x.s = Array.from({ length: NT + 1 }, (_, q) => { const y = Y.lo + span * q / NT; let d = 0, m = 0; const v = [0, 0]; x.l.forEach(i => { const g = Math.exp(-(((Math.max(Y.lo, yr(i)) - y) / sig) ** 2) / 2); if (g < 1e-4) return; d += g; m += g * (hist.get(i) || 0); v[0] += g * moodL[i][1]; v[1] += g * moodL[i][2]; }); most = Math.max(most, d); hot = Math.max(hot, m); return { y, d, m, v: v.map((t, k) => (t + mean[k + 1]) / (d + 1) - mean[k + 1]) }; });
    x.n = x.l.length; x.w = x.l.reduce((t, i) => t + (hist.get(i) || 0), 0); x.mem = new Set(x.l);
  });
  const all = B.reduce((t, x) => t + x.w, 0), big = .64 / Math.sqrt(n + 2); B.forEach(x => { x.part = all ? x.w / all : 0; x.s.forEach(q => { q.r = Math.max(.02, big * (q.d / most) ** .42); }); x.r = Math.max(...x.s.map(q => q.r)); });
  const mid = [1, 2].map(k => { const v = B.map(x => x.mean[k]), a = Math.min(...v), b = Math.max(...v); return [(a + b) / 2, Math.max(1, (b - a) / 2)]; });
  // moods bunch up, so where a river runs is half its mood, half its place in line (calmest at the bottom)
  const rank = [1, 2].map(k => { const l = [...B].sort((a, b) => a.mean[k] - b.mean[k]); return B.map(x => n > 1 ? l.indexOf(x) / (n - 1) * 2 - 1 : 0); });
  const T = B.map((x, i) => [0, ...[0, 1].map(k => (.5 * (x.mean[k + 1] - mid[k][0]) / mid[k][1] + .5 * rank[k][i]) * [TY, TZ][k] * .95 + .01 * Math.sin(i * 5 + k))]), P = T.map(p => p.slice());
  for (let t = 0; t < 300; t++) {
    P.forEach((p, i) => { for (const k of [1, 2]) p[k] += (T[i][k] - p[k]) * .05 * (1 - t / 300); });
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const d = dist(P[i], P[j]), e = (B[i].r + B[j].r) * 1.12 - d; if (e > 0) for (const k of [1, 2]) { const u = (P[i][k] - P[j][k]) / d * e * .5; P[i][k] += u; P[j][k] -= u; } }
  }
  timeBox(o, c, B, P, Y);
  const f = c[3], at = (x, y) => { const q = Math.max(0, Math.min(NT, (y - Y.lo) / span * NT)), i = Math.min(NT - 1, Math.floor(q)), e = q - i, a = x.s[i], b = x.s[i + 1]; return { r: a.r + (b.r - a.r) * e, v: a.v.map((v, k) => v + (b.v[k] - v) * e) }; };
  B.forEach((x, i) => {
    const mv = v => v.map((q, k) => P[i][k + 1] + Math.max(-1, Math.min(1, q / 3)) * x.r * 1.1); x.line = []; let was = -9;
    x.s.forEach(q => { if (q.y < x.first - sig || q.y > x.last + sig) return; const X = Y.x(q.y); if (X - was < q.r * .4) return; was = X; x.line.push({ p: [X, ...mv(q.v)].map((v, k) => c[k] + v * f), r: q.r * f, part: hot ? q.m / hot : 0 }); });
    if (!x.line.length) { const q = at(x, x.first); x.line.push({ p: [Y.x(x.first), ...mv(q.v)].map((v, k) => c[k] + v * f), r: q.r * f, part: hot && x.w ? 1 : 0 }); }
    x.l.forEach((m, j) => { const y = yr(m), q = at(x, y), z = mv(q.v), t = j * 2.399963, d = q.r * .8 * Math.sqrt((j * .7548777) % 1); o.at[m] = [Y.x(y), z[0] + d * Math.cos(t), z[1] + d * Math.sin(t)].map((v, k) => c[k] + v * f); o.sc[m] = whole ? .62 : sub < 0 ? .8 * f : 1.5 * f; });
    const by = [...x.line].sort((p, q) => q.r - p.r), N = x.line.length; x.p = by[0].p; x.r = by[0].r; x.spots = [by[0], ...[.5, .25, .75, .08, .92].map(e => x.line[Math.min(N - 1, Math.floor(e * N))])];
  });
  loose.forEach(m => { o.at[m] = [Y.x(yr(m)), ...[0, 1].map(k => Math.max(-1.1, Math.min(1.1, (moodL[m][k + 1] - mid[k][0]) / mid[k][1])) * [TY, TZ][k] * .8 + .05 * Math.sin(m * 2.1 + k))].map((v, k) => c[k] + v * f); o.sc[m] = .8 * f; });
  o.blobs = B; o.kin = []; return o;
}
/* the skin: one surface round all of them (marching cubes, worked out once per genre),
   gold where this person listens. The covers show through it. */
let skin = null;
const axisLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#8d887f', transparent: true, opacity: 0, depthWrite: false })); axisLines.frustumCulled = false; scene.add(axisLines);
const yearLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#8d887f', transparent: true, opacity: 0, depthWrite: false })); yearLines.frustumCulled = false; scene.add(yearLines);
const farLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e8a83c', transparent: true, opacity: 0, depthWrite: false })); farLines.frustumCulled = false; scene.add(farLines);
const axisEls = AXES.flatMap((n, k) => n.map((t, e) => { const el = document.createElement('span'); el.className = 'axis'; el.textContent = t; el.style.opacity = 0; $('#names').append(el); return { el, k, e, p: null, w: el.offsetWidth }; }));
let yearEls = [];
function drawSkin() {
  axisEls.forEach(x => { x.p = goal.axes ? goal.axes[x.k][x.e] : null; x.o = goal.axes && goal.axes[x.k][0].map((v, q) => q === x.k ? goal.axes[(x.k + 1) % 3][0][q] : v); x.t = 0; }); axisLines.visible = farLines.visible = !!goal.axes;
  if (goal.ticks) axisEls.forEach(x => { if (!x.k) x.p = null; else x.o = goal.axes[x.k][0].map((v, q) => (v + goal.axes[x.k][1][q]) / 2); });
  if (goal.axes) { axisLines.geometry.dispose(); axisLines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(goal.axes.flat(2), 3)); }
  yearLines.visible = !!goal.ticks; if (goal.ticks) { yearLines.geometry.dispose(); yearLines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(goal.ticks.flatMap(t => [...t.p, ...t.q]), 3)); }
  yearEls.forEach(x => x.el.remove()); yearEls = (goal.ticks || []).map(t => { const el = document.createElement('span'); el.className = 'axis year'; el.textContent = t.y; el.style.opacity = 0; $('#names').append(el); return { el, p: t.p, w: el.offsetWidth }; });
  if (!goal.blobs) { if (skin) skin.visible = false; return; }
  if (!skin) {
    skin = new MarchingCubes(112, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 0 }, uD: { value: 1 }, uR: { value: 1 } },
      vertexShader: 'attribute vec3 color; varying vec3 vN, vV, vC; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; vC = color; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float uA, uD, uR; varying vec3 vN, vV, vC; void main() { vec3 n = normalize(vN); float e = 1. - abs(dot(n, normalize(vV))), z = clamp((vV.z - uD) / uR * .5 + .5, 0., 1.), lit = max(0., dot(n, normalize(vec3(-.4, .8, .45)))); gl_FragColor = vec4(vC * (.75 + .5 * lit), uA * mix(1.1, .4, z) * (.06 + .13 * lit * lit + .75 * pow(e, 2.6))); }' }), false, true, 200000);
    skin.frustumCulled = false; skin.isolation = 1; scene.add(skin);
  }
  const B = goal.blobs, c = goal.c, H = (goal.box || [1.18, 1.18, 1.18]).map(v => v * c[3]), h = H.map(v => v / c[3]), N = skin.size, F = skin.field, C = skin.palette, grey = [.47, .45, .42], gold = [.95, .68, .27], hot = Math.max(1e-9, ...B.map(x => x.part));
  skin.reset(); skin.position.set(c[0], c[1], c[2]); skin.scale.set(...H);      // sizes below are in balls (c[3]); h = how far the grid reaches in them each way
  const tone = v => grey.map((g, k) => g + (gold[k] - g) * Math.sqrt(v)), b = B.flatMap(x => x.line ? x.line.map(q => ({ p: q.p.map((v, k) => (v - c[k]) / c[3]), r: q.r / c[3], c: tone(q.part) })) : [{ p: x.p.map((v, k) => (v - c[k]) / c[3]), r: x.r * 1.1 / c[3], c: tone(x.part / hot) }]);
  const far = [];
  // the necks: a string of small balls between two related ones, thinner in the middle
  if (goal.kin.length) B.forEach((_, i) => { for (let j = 0; j < i; j++) if (goal.kin[i][j]) {
    const p = b[i], q = b[j], d = dist(p.p, q.p), gap = d - p.r - q.r; if (gap <= -.1 * Math.min(p.r, q.r)) continue;
    if (gap > NECK * Math.min(p.r, q.r)) { far.push(...B[i].p, ...B[j].p); continue; }
    const s = Math.max(.04, Math.min(p.r, q.r) * .42), m = Math.max(4, Math.ceil((gap + s * 2) / (s * .45)));
    for (let x = 0; x <= m; x++) { const t = (p.r * .92 + (gap + (p.r + q.r) * .08) * x / m) / d, w = 1 - .35 * Math.sin(x / m * Math.PI); b.push({ p: p.p.map((v, k) => v + (q.p[k] - v) * t), r: s * w, c: p.c.map((v, k) => v + (q.c[k] - v) * x / m) }); }
  } });
  farLines.geometry.dispose(); farLines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(far, 3));
  const at = (v, k) => (v / h[k] + 1) * N / 2;
  for (const q of b) { const R = q.r * 1.8, box = q.p.map((v, k) => [Math.max(0, Math.floor(at(v - R, k))), Math.min(N - 1, Math.ceil(at(v + R, k)))]);
    for (let z = box[2][0]; z <= box[2][1]; z++) for (let y = box[1][0]; y <= box[1][1]; y++) for (let x = box[0][0]; x <= box[0][1]; x++) {
      const d = (((x * 2 / N - 1) * h[0] - q.p[0]) ** 2 + ((y * 2 / N - 1) * h[1] - q.p[1]) ** 2 + ((z * 2 / N - 1) * h[2] - q.p[2]) ** 2) / (q.r * q.r); if (d > 3.2) continue;
      const v = Math.exp(-4 * (d - 1)), i = (z * N + y) * N + x; F[i] += v; C[i * 3] += v * q.c[0]; C[i * 3 + 1] += v * q.c[1]; C[i * 3 + 2] += v * q.c[2];
    } }
  for (let i = 0; i < F.length; i++) if (F[i]) { C[i * 3] /= F[i]; C[i * 3 + 1] /= F[i]; C[i * 3 + 2] /= F[i]; }
  skin.update(); skin.visible = true;
  // ROUND (Eric 12-29): the grid only gets near the curve, so each point is slid onto it, and lit by its true slope
  const V = skin.positionArray, W = skin.normalArray, end = Math.min(skin.count, V.length / 3) * 3;
  const bins = Array.from({ length: 64 }, () => []), bin = x => Math.max(0, Math.min(63, Math.floor((x / h[0] + 1) * 32))); b.forEach(q => { for (let i = bin(q.p[0] - q.r * 1.8 - .03), e = bin(q.p[0] + q.r * 1.8 + .03); i <= e; i++) bins[i].push(q); });      // only the balls near a point count for it
  for (let i = 0; i < end; i += 3) { const near = bins[bin(V[i] * h[0])]; for (let step = 0; step < 3; step++) {
    let f = 0, X = 0, Y = 0, Z = 0;
    for (const q of near) { const x = V[i] * h[0] - q.p[0], y = V[i + 1] * h[1] - q.p[1], z = V[i + 2] * h[2] - q.p[2], r2 = q.r * q.r, d = (x * x + y * y + z * z) / r2; if (d > 3.2) continue; const v = Math.exp(-4 * (d - 1)), g = 8 * v / r2; f += v; X += g * x; Y += g * y; Z += g * z; }
    const g2 = X * X + Y * Y + Z * Z; if (!f || g2 < 1e-9) break;
    if (step < 2) { const t = Math.max(-.02, Math.min(.02, f * Math.log(f) / Math.sqrt(g2))) / Math.sqrt(g2); V[i] += X * t / h[0]; V[i + 1] += Y * t / h[1]; V[i + 2] += Z * t / h[2]; }
    else { const l = Math.sqrt(g2); W[i] = X / l * h[0]; W[i + 1] = Y / l * h[1]; W[i + 2] = Z / l * h[2]; }
  } }
}
const BASE = { m: map.mains.map(m => [m.x, m.y, m.z, m.r]), s: map.subs.map(x => [x.x, x.y, x.z, x.r]) }; fill(BASE);
let shape = BASE, was = BASE, goal = BASE, shift = 1;
BASE.m.push([0, 0, 0, 1]);
const G_AT = map.place.map(p => p.slice()), mixAll = (a, b, e) => a.map((p, i) => p.map((v, k) => v + (b[i][k] - v) * e));
function reshape() {
  const e = shift * shift * (3 - 2 * shift); shape = { m: mixAll(was.m, goal.m, e), s: mixAll(was.s, goal.s, e), q: mixAll(was.q, goal.q, e), at: G_AT, sc: scale };
  L.forEach((a, i) => { for (let k = 0; k < 3; k++) G_AT[i][k] = was.at[i][k] + (goal.at[i][k] - was.at[i][k]) * e; scale[i] = was.sc[i] + (goal.sc[i] - was.sc[i]) * e; });
}
function takeShape() {
  const g = shapeOf(S.person), all = S.focus === V; U.uFocus.value = S.sub < 0 && !all ? S.focus : 1000; const same = (g.blobs || []).map(b => b.b).join() === (goal.blobs || []).map(b => b.b).join() && !!g.ticks === !!goal.ticks;
  geo.attributes.aSide.array.set(S.art >= 0 ? new Float32Array(L.length).fill(-1000) : all ? Float32Array.from(g.body, b => b >= 0 ? 1000 : -1000) : S.sub < 0 ? g.side : Float32Array.from(g.body, b => b === S.sub ? 1000 : -1000)); geo.attributes.aSide.needsUpdate = true;
  if (same && g.at.every((p, i) => p.every((v, k) => Math.abs(v - goal.at[i][k]) < 1e-4))) { if (g.body.some((b, i) => b !== goal.body[i])) { goal = g; drawSkin(); } goal.disc = g.disc; nameSubs(); return; }
  was = { ...shape, at: shape.at.map(p => p.slice()), sc: Float32Array.from(shape.sc) }; goal = g; shift = still ? 1 : 0; if (still) { reshape(); place(); moved(); }
  drawSkin(); nameSubs();
}
const L_AT = L.map(a => a.p.slice()), late = Float32Array.from(L, () => Math.random() * .45);
let morph = 1, morphTo = 1;                                         // 1 = genre, 0 = listeners
function place() {
  L.forEach((a, i) => {
    const t = Math.min(1, Math.max(0, morph * 1.45 - (morphTo ? late[i] : .45 - late[i]))), e = t * t * (3 - 2 * t), g = G_AT[i], l = L_AT[i];
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = a.p[k] = l[k] + (g[k] - l[k]) * e;
  });
}
place();
L.forEach((a, i) => {
  idx[i] = i; pop[i] = K.pop[i];
  const h = parseInt(a.color, 16), c = [h >> 16, h >> 8 & 255, h & 255].map(v => v / 255), m = Math.max(...c, .01), up = Math.max(1, .62 / m);   // dark covers lifted so they can be seen
  col.set(c.map(v => Math.min(1, v * up)), i * 3);
});
const geo = new THREE.BufferGeometry();
for (const [k, v, s] of [['position', pos, 3], ['aCol', col, 3], ['aIdx', idx, 1], ['aPop', pop, 1], ['aFrom', lit0, 1], ['aTo', lit1, 1], ['aWhen', when, 1], ['aScale', scale, 1], ['aGenre', Float32Array.from(L, a => map.subs[a.artist.sub].g), 1], ['aSide', Float32Array.from(L, a => map.subs[a.artist.sub].g), 1]]) geo.setAttribute(k, new THREE.BufferAttribute(v, s));
const sheet = new THREE.TextureLoader().load(sheetUrl, () => $('#load').classList.add('done'), undefined, () => $('#load').classList.add('done'));
sheet.colorSpace = THREE.NoColorSpace; sheet.flipY = false; sheet.generateMipmaps = false; sheet.minFilter = THREE.LinearFilter;
const U = { uT: { value: 99 }, uPx: { value: 1 }, uCols: { value: map.cols }, uMap: { value: sheet }, uPop: { value: 0 }, uFloor: { value: .46 }, uOnly: { value: 0 }, uFocus: { value: -1 }, uGenre: { value: 1 }, uBg: { value: BG } };
const cloud = new THREE.Points(geo, new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: `
    attribute vec3 aCol; attribute float aIdx, aPop, aFrom, aTo, aWhen, aScale, aGenre, aSide;
    uniform float uT, uPx, uCols, uPop, uOnly, uGenre, uFocus;
    varying vec3 vCol; varying vec2 vTile; varying float vLit, vBig, vFar;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.);
      float k = smoothstep(0., .45, uT - aWhen);
      vLit = mix(aFrom, aTo, k);
      float flash = k * (1. - k) * 4. * step(aFrom + .05, aTo);     // a swell as it lights
      float size = (.0075 + .015 * aPop * aPop * aPop) * (.62 + .75 * vLit + .7 * flash) * mix(1., aScale, uGenre);
      gl_PointSize = clamp(size * uPx / -mv.z, 1.4, 120.);
      gl_Position = projectionMatrix * mv;
      if ((uOnly > .5 && vLit < .02) || (uFocus > -.5 && min(abs(aGenre - uFocus), abs(aSide - uFocus)) > .5)) gl_Position = vec4(9., 9., 9., 1.);     // not yours: not drawn
      vBig = smoothstep(11., 18., gl_PointSize);
      vFar = smoothstep(1.3, 3.6, -mv.z);
      vCol = mix(aCol, mix(vec3(.29, .23, .125), vec3(.97, .78, .41), aPop), uPop);
      vTile = vec2(mod(aIdx, uCols), floor(aIdx / uCols));
    }`,
  fragmentShader: `
    uniform sampler2D uMap; uniform float uCols, uPop, uFloor; uniform vec3 uBg;
    varying vec3 vCol; varying vec2 vTile; varying float vLit, vBig, vFar;
    void main() {
      vec2 p = gl_PointCoord - .5;
      float r = mix(.5, .1, vBig);                                   // a dot far away, a sleeve up close
      vec2 q = abs(p) - (.5 - r);
      if (length(max(q, 0.)) > r) discard;
      vec3 c = mix(vCol, texture2D(uMap, (vTile + .02 + gl_PointCoord * .96) / uCols).rgb, vBig * (1. - uPop));
      gl_FragColor = vec4(mix(uBg, c, (uFloor + (1. - uFloor) * vLit) * (1. - .5 * vFar)), 1.);
    }`,
}));
cloud.frustumCulled = false; scene.add(cloud);

// steps out from your artists (a hair of gold), and the walk through the picks
const line = (c, o) => { const g = new THREE.BufferGeometry(), l = new (o.seg ? THREE.LineSegments : THREE.Line)(g, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o.a, depthWrite: false })); l.frustumCulled = false; scene.add(l); return l; };
const rings = new THREE.Group(), walk = line('#ece6da', { a: .55 });

scene.add(rings);
// every genre is a ball: its outline is a circle that always faces you
const circle = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 121 }, (_, i) => new THREE.Vector3(Math.cos(i / 60 * Math.PI), Math.sin(i / 60 * Math.PI), 0)));
map.mains.forEach(g => { const l = new THREE.Line(circle, new THREE.LineBasicMaterial({ color: '#4a463f', transparent: true, depthWrite: false })); l.position.set(g.x, g.y, g.z); l.scale.setScalar(g.r); rings.add(l); });
const moved = () => { geo.attributes.position.needsUpdate = true; geo.attributes.aScale.needsUpdate = true; drawLines(); };
// lines are kept as albums, so they can follow while everything flies
function drawLines() {
  const put = (l, list) => { const v = new Float32Array(list.length * 3); list.forEach((a, i) => v.set(a.p, i * 3)); const at = l.geometry.attributes.position; if (at && at.array.length === v.length) { at.array.set(v); at.needsUpdate = true; } else { l.geometry.dispose(); l.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(v, 3)); } };
  put(walk, S.lists[S.mode].map(x => x.a));
}

/* ── labels: the biggest names of each part of the map ── */
const names = map.groups.filter(g => g.n >= 14).map(g => { const el = document.createElement('span'); el.textContent = g.top.slice(0, 2).join(', '); $('#names').append(el); return { el, p: new THREE.Vector3(...g.at), w: 0 }; });
names.forEach(x => { x.w = x.el.offsetWidth; });
const v3 = new THREE.Vector3();
const project = p => { v3.copy(p).project(cam); return [(v3.x + 1) / 2 * stage.w, (1 - v3.y) / 2 * stage.h, v3.z]; };
const mains = map.mains.map((g, i) => { const el = document.createElement('button'); el.type = 'button'; el.className = 'g'; el.innerHTML = `${esc(g.name)}<em></em>`; el.addEventListener('click', () => { tip.hidden = true; setFocus(S.focus === i ? -1 : i); }); $('#names').append(el); el.addEventListener('pointerenter', () => { const r = el.getBoundingClientRect(); tip.innerHTML = `<b>${esc(g.name)}</b><span>${g.n} albums on the map</span>${share ? `<span>${Math.round(share[i] * 100)}% of ${S.who === 'eric' ? 'your' : 'their'} taste</span>` : ''}<p>${(l => l.length ? `Crosses ${l.map(x => `${esc(map.mains[x.g === i ? x.h : x.g].name)} (${pct(x.v)})`).join(', ')}` : `Closest to ${g.near.map(esc).join(', ')}`)(links.filter(x => x.g === i || x.h === i).slice(0, 5))}.</p>`; tip.hidden = false; tip.style.transform = `translate(${Math.min(innerWidth - 290, r.right + 10)}px,${r.top}px)`; }); el.addEventListener('pointerleave', () => { tip.hidden = true; }); return { ...g, i, el, c: new THREE.Vector3(g.x, g.y, g.z), p: new THREE.Vector3() }; });
const subs = map.subs.map((s, i) => { const el = document.createElement('span'); el.className = 's'; el.textContent = s.name; $('#names').append(el); return { ...s, i, el, w: el.offsetWidth, p: new THREE.Vector3(s.x, s.y, s.z) }; });
PAIRS.forEach(([g, h], i) => { const el = document.createElement('span'); el.className = 's mix'; el.textContent = `${map.mains[g].name} + ${map.mains[h].name}`; $('#names').append(el); subs.push({ g, h, pair: i, el, w: el.offsetWidth, p: new THREE.Vector3(), r: 0 }); });
const crossed = x => x.pair !== undefined ? x.h : S.mixed && links.some(l => l.k === pairKey(x.g, map.cross[x.i])) ? map.cross[x.i] : -1;
const isIn = (a, g) => mainOf(a) === g || goal.side[a.n] === g;             // an album of two genres is in both
const inNow = a => S.art >= 0 ? a.artist.n === S.art : S.focus < 0 || (S.focus === V && S.sub < 0 ? scoped(a) : (S.sub < 0 ? isIn(a, S.focus) : goal.body[a.n] === S.sub));      // is this album drawn now
const inFocus = g => S.focus < 0 || S.focus === g, mainOf = a => map.subs[a.artist.sub].g, pct = v => v > 0 && v < .01 ? 'under 1%' : `${Math.round(v * 100)}%`;
// how this feed is spread over the genres
function countGenres() {
  const c = map.mains.map(() => 0); list().forEach(x => c[map.subs[x.a.artist.sub].g]++);
  mains.forEach((m, i) => { m.el.querySelector('em').textContent = !c[i] ? '' : S.only ? `${c[i]} album${c[i] === 1 ? '' : 's'}` : `${c[i]} of ${list().length}`; m.el.classList.toggle('none', !c[i] && S.focus !== i); m.el.classList.toggle('tiny', goal.m[i][3] < .17); m.w = m.el.offsetWidth; });
}
// opened up: how much of the genre each part is, and what else it belongs to
/* a sub-genre open: its own name on top (press = back to the genre), a name on every ball */
const subTop = document.createElement('button'); subTop.type = 'button'; subTop.className = 'g sub'; subTop.style.visibility = 'hidden'; subTop.addEventListener('click', () => goUp()); $('#names').append(subTop);
let artTags = [];
const nameOf = b => b === PICKED ? S.scope.label : b < NS ? map.subs[b].name : PAIRS[b - NS].map(g => map.mains[g].name).join(' + ');
function nameArts() {
  artTags.forEach(x => x.el.remove()); artTags = []; $('#discs').textContent = ''; paintKey(); subTop.style.visibility = 'hidden';
  if (S.focus === V && S.scope) { const p = S.pick, k = S.lists.today.length; subTop.innerHTML = `<small>${esc(p.sub ? p.w : p.tab)}</small>${esc(S.scope.label)}${k ? `<em>${k} albums</em>` : ''}`; subTop.setAttribute('aria-label', `${S.scope.label}, back to the whole map`); }
  if (S.art >= 0) { nameRecords(); return; }
  if (S.sub < 0 && !S.time) return;
  const c = list().filter(x => S.sub < 0 ? inNow(x.a) : goal.body[x.a.n] === S.sub);
  if (S.sub < 0 && S.focus >= 0 && S.focus !== V) { subTop.innerHTML = `<small>‹ All genres</small>${esc(map.mains[S.focus].name)}${c.length ? `<em>${c.length}${S.only ? ` album${c.length === 1 ? '' : 's'}` : ` of ${list().length}`}</em>` : ''}`; subTop.setAttribute('aria-label', `${map.mains[S.focus].name}, back to all genres`); }
  if (S.sub >= 0) subTop.innerHTML = `<small>‹ ${esc(map.mains[S.focus].name)}</small>${esc(nameOf(S.sub))}${c.length ? `<em>${c.length}${S.only ? ` album${c.length === 1 ? '' : 's'}` : ` of ${list().length}`}</em>` : ''}`; if (S.sub >= 0) subTop.setAttribute('aria-label', `${nameOf(S.sub)}, back to ${map.mains[S.focus].name}`);
  artTags = goal.blobs.map(b => { const el = document.createElement('span'), own = new Set(goal.blobs.filter(y => y.alb !== undefined).map(y => y.alb)), k = c.filter(x => b.mem ? b.mem.has(x.a.n) : b.alb !== undefined ? x.a.n === b.alb : b.arts.has(x.a.artist.n) && !own.has(x.a.n)).length; el.className = 's open who'; el.innerHTML = (b.alb !== undefined ? `<i>${esc(b.lead.name)}</i>` : esc(b.lead ? b.lead.name : S.focus < 0 ? map.mains[b.b].name : nameOf(b.b))) + (k ? `<em>${S.only ? k : `${k} of ${list().length}`}</em>` : ''); el.addEventListener('click', () => openBlob(b)); el.style.opacity = 0; $('#names').append(el); return { el, b, w: el.offsetWidth, r: b.r, p: new THREE.Vector3() }; });
}
// an artist's records: the cover in every ball, its name and year by it
function nameRecords() {
  const { a, shown, all, own, wait, failed } = goal.disc, you = S.who === 'eric', yours = own ? `${own} ${you ? 'yours' : 'theirs'}` : '', w = `record${all === 1 ? '' : 's'}`;
  const says = S.only ? own ? yours : `None in ${you ? 'your' : 'their'} lists` : (shown < all ? `${shown} best known of ${all} ${w}` : `${all} ${w}`) + (yours ? ', ' + yours : '');
  subTop.innerHTML = `<small>‹ ${esc(nameOf(S.sub))}</small>${esc(a.name)}<em>${wait ? 'Looking up the rest' : failed ? says + ', the rest didn’t load' : says}</em>`; subTop.setAttribute('aria-label', `${a.name}, back to ${nameOf(S.sub)}`);
  artTags = goal.blobs.map(b => {
    const el = document.createElement('span'), im = document.createElement('i'); el.className = 's open who'; el.innerHTML = `${esc(b.lead.name.length > 34 ? b.lead.name.slice(0, 32) + '…' : b.lead.name)}<em>${Math.floor(b.rec.at)}</em>`; el.style.opacity = 0; el.addEventListener('click', () => openBlob(b)); $('#names').append(el);
    im.style.backgroundImage = `url("${cover(b.rec, 250)}")`; im.className = b.part ? 'yours' : ''; im.style.opacity = 0; $('#discs').append(im); return { el, im, b, w: el.offsetWidth, r: b.r, p: new THREE.Vector3() };
  });
}
function placeRecords(on) {
  const px = stage.h / 2 / Math.tan(cam.fov * Math.PI / 360), at = S.lists.today[now];
  artTags.forEach(x => { if (!x.im) return; const d = cam.position.distanceTo(v3.set(...x.b.p)), [X, Y, z] = project(v3), w = x.b.r * 1.3 * px / d; x.im.style.opacity = on && shift === 1 && z < 1 ? 1 : 0; x.im.style.width = x.im.style.height = w.toFixed(1) + 'px'; x.im.style.transform = `translate(${(X - w / 2).toFixed(1)}px,${(Y - w / 2).toFixed(1)}px)`; x.im.style.zIndex = Math.round((20 - d) * 1000); x.im.classList.toggle('now', !!at && at.a.id === x.b.rec.id); });
}
function paintKey() {
  const el = $('#key-blob'), my = S.who === 'eric' ? 'yours' : 'theirs'; el.hidden = S.focus < 0 && !S.time;
  el.textContent = S.art >= 0 ? `${S.time ? '' : 'Joined in order of release. '}Bigger: more fans. Gold: ${my}` : S.time ? `Thicker: more ${S.only ? `of ${my}` : 'albums'} from then. Gold: ${my}` : 'Joined or gold line: shared fans';
}
function nameSubs() {
  nameArts();
  const o_body = goal.body || [];
  const of = new Map((S.sub < 0 && goal.blobs || []).map(x => [x.b, x]));
  subs.forEach(x => { const b = x.b = of.get(x.pair !== undefined ? NS + x.pair : x.i), n = x.pair !== undefined ? `${map.mains[x.g].name} + ${map.mains[x.h].name}` : map.subs[x.i].name;
    const c = b ? list().filter(x => o_body[x.a.n] === b.b).length : 0, e = c ? S.only ? `${c}` : `${c} of ${list().length}` : '';
    x.el.innerHTML = esc(n) + (e ? `<em>${esc(e)}</em>` : ''); x.el.classList.toggle('open', !!b); x.w = x.el.offsetWidth; });
}
/* the axes stay put (Eric 12-29: moving, they were hard to read): their ends are fixed in space,
   outside every ball, and the word sits just past the end */
function placeAxes(on, put, px) {
  yearEls.reduce((edge, x) => { const [X, Y, z] = project(v3.set(...x.p)), l = X - x.w / 2, ok = on && shift === 1 && z < 1 && (edge === null || Math.abs(X - edge) > x.w + 10); x.el.style.opacity = ok ? 1 : 0; x.el.style.transform = `translate(${l}px,${Y + 5}px)`; if (ok) put.push([l, Y + 5, x.w, 20]); return ok ? X : edge; }, null);
  if (!on || !goal.axes) { axisEls.forEach(x => { x.el.style.opacity = 0; }); return; }
  axisEls.forEach(x => {
    if (!x.p) { x.el.style.opacity = 0; return; }
    if (goal.ticks) {                                                // over time: the mood words sit left of their own line, clear of the years and of each other (Eric 12-30: hard to read)
      const [a, b] = goal.axes[x.k], e = x.k === 1 ? [.16, 1][x.e] : [.36, .9][x.e], [X, Y, z] = project(v3.set(...a.map((v, q) => v + (b[q] - v) * e))), l = X - x.w - 12, t = Y - 10;
      x.el.style.transform = `translate(${l}px,${t}px)`; x.el.style.opacity = shift < 1 || z > 1 ? 0 : 1; put.push([l, t, x.w, 20]); return;
    }
    const [ox, oy] = project(v3.set(...x.o)), [X, Y, z] = project(v3.set(...x.p)), d = Math.hypot(X - ox, Y - oy) || 1, u = (X - ox) / d, v = (Y - oy) / d, l = X + u * (x.w / 2 + 7) - x.w / 2, t = Y + v * 14 - 10;
    x.el.style.transform = `translate(${l}px,${t}px)`; x.el.style.opacity = shift < 1 || z > 1 ? 0 : 1; put.push([l, t, x.w, 20]);
  });
}
/* THE SAME AXES, SMALL, upper left (Eric 12-29): turn with the map, always all in view. The end
   toward you is brighter. A vibe's gold dot = where it sits on the full 0-10 scale. */
const miniEl = $('#mini'), miniAt = new THREE.Vector3(), miniQ = new THREE.Quaternion(), svgEl = (t, a = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); miniEl.append(e); return e; };
const miniEnds = AXES.flatMap((n, k) => n.map((t, e) => ({ k, s: e ? 1 : -1, ln: svgEl('line', { x1: 0, y1: 0 }) })));
miniEnds.forEach((x, i) => { x.tx = svgEl('text'); x.tx.textContent = AXES[x.k][i % 2]; });
const miniDot = svgEl('circle', { r: 5.5 });
const ARM = 38, arm = (k, s) => { miniAt.set(0, 0, 0).setComponent(k, s).applyQuaternion(miniQ); const d = Math.hypot(miniAt.x, miniAt.y), f = ARM * Math.min(1, d / .12) / (d || 1); return [miniAt.x * f, -miniAt.y * f, miniAt.z]; };      // all the same length on screen (Eric 12-29); only one pointing straight at you shrinks
function drawMini() {
  const on = !!goal.axes; miniEnds.forEach((x, i) => { const t = S.time && i < 2 ? ['Earlier', 'Later'][i] : AXES[x.k][i % 2]; if (x.tx.textContent !== t) x.tx.textContent = t; }); if (on === miniEl.hasAttribute('hidden')) miniEl.toggleAttribute('hidden', !on); if (!on) return;
  miniQ.copy(cam.quaternion).invert(); const put = [], m = S.focus === V && S.scope && !S.time ? S.scope.mood : null; miniDot.style.display = m ? '' : 'none';
  if (m) { let X = 0, Y = 0; m.forEach((v, k) => { const [x, y] = arm(k, 1); X += x * (v - 5) / 5; Y += y * (v - 5) / 5; }); miniDot.setAttribute('cx', X.toFixed(1)); miniDot.setAttribute('cy', Y.toFixed(1)); put.push([X, Y, 7]); }
  miniEnds.map(x => { const [X, Y, Z] = arm(x.k, x.s); return { x, X, Y, Z }; }).sort((a, b) => b.Z - a.Z).forEach(({ x, X, Y, Z }) => {
    const f = (.62 + .38 * (Z + 1) / 2).toFixed(2), d = Math.hypot(X, Y) || 1e-6; let r = d + 12, tx, ty; const w = x.tx.textContent.length * 3.3 + 3;
    for (let t = 0; t < 12; t++, r += 5) { tx = X / d * (r + w * .55 * Math.abs(X / d)); ty = Y / d * r; if (!put.some(b => Math.abs(b[0] - tx) < b[2] + w && Math.abs(b[1] - ty) < 13)) break; }
    put.push([tx, ty, w]); x.ln.setAttribute('x2', X.toFixed(1)); x.ln.setAttribute('y2', Y.toFixed(1)); x.ln.style.opacity = f; x.tx.setAttribute('x', tx.toFixed(1)); x.tx.setAttribute('y', ty.toFixed(1)); x.tx.style.opacity = f;
  });
}
function placeGenres(on) {
  mains.forEach(x => { const m = shape.m[x.i]; x.c.set(m[0], m[1], m[2]); x.r = m[3]; }); subs.forEach(x => { const m = x.pair !== undefined ? shape.q[x.pair] : shape.s[x.i]; x.p.set(m[0], m[1], m[2]); x.r = m[3]; });
  const put = tagBox.slice().concat(cornerBox()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), far = p => cam.position.distanceTo(p);
  // nearest first: what's in front keeps its name, what's behind gives way (Mixed: the biggest first, they cross)
  [...mains].sort((a, b) => S.mixed ? b.r - a.r : far(a.c) - far(b.c)).forEach(x => {
    if (S.focus === x.i && goal.axes) x.p.set(...goal.axes[1][1]); else x.p.copy(x.c).addScaledVector(up, x.r);
    const [X, Y, z] = project(x.p), l = X - x.w / 2, t = Y - (S.focus < 0 ? 15 : 58), ok = on && S.sub < 0 && !S.time && inFocus(x.i) && z < 1 && l > -x.w && l < stage.w && t > -30 && t < stage.h - 30 && !put.some(b => l < b[0] + b[2] + 4 && l + x.w + 4 > b[0] && t < b[1] + b[3] && t + 36 > b[1]);
    x.el.style.opacity = ok ? 1 : 0; x.el.style.visibility = ok ? '' : 'hidden'; x.el.style.transform = `translate(${l}px,${Math.max(4, t)}px)`;
    if (ok) put.push([l, Math.max(4, t), x.w, 36]);
  });
  const px = stage.h / 2 / Math.tan(cam.fov * Math.PI / 360);
  placeAxes(on, put, px);
  const open = S.focus >= 0 || S.time, deep = S.sub >= 0 || S.time; if (S.art >= 0) placeRecords(on);                      // one genre: every part named, above its blob
  if (deep || S.focus === V) {
   if (S.focus >= 0) {
    const w = subTop.offsetWidth, [X, Y] = project(v3.set(...(goal.top || goal.axes[1][1]))), l = X - w / 2, t = Math.max(4, Y - 74), ok = on && shift === 1;
    subTop.style.visibility = ok ? '' : 'hidden'; subTop.style.transform = `translate(${l}px,${t}px)`; if (ok) put.push([l, t, w, 58]);
   }
    if (deep) subs.forEach(x => { x.el.style.opacity = 0; x.el.style.pointerEvents = 'none'; }); if (deep) artTags.forEach(x => x.p.set(...x.b.p));
  }
  (deep ? shift === 1 ? artTags : [] : subs).sort((a, b) => open ? b.r - a.r : far(a.p) - far(b.p)).forEach(x => {
    const tall = open ? 32 : 18, r = x.r * px / cam.position.distanceTo(x.p), c = x.p.clone(); let l = 0, t = 0, ok = false;
    for (const spot of x.b && x.b.spots || [null]) { if (ok) break; if (spot) c.set(...spot.p);      // a river: its thickest part, else wherever along it there's room
    for (const side of open && x.b ? S.art >= 0 ? [-1.15, 1.15] : [.8, -.8, 1.2, -1.2, 0] : [0]) {        // above its blob, or below, or wherever there's room
    const [X, Y, z] = project(x.p.copy(c).addScaledVector(up, (spot ? Math.max(spot.r, x.r * .3) : x.r) * side)); l = X - x.w / 2; t = Y - (open ? 16 : 9);
    ok = on && !S.path && (open ? !!x.b : x.w < r * 2.9) && z < 1 && l > 4 && l + x.w < stage.w - 4 && t > 4 && t < stage.h - tall && !put.some(b => l < b[0] + b[2] + 5 && l + x.w + 5 > b[0] && t < b[1] + b[3] + 2 && t + tall > b[1]);
    if (ok) break;
    } }
    x.el.style.opacity = ok ? 1 : 0; x.el.style.transform = `translate(${l}px,${t}px)`; x.el.style.pointerEvents = ok && open ? 'auto' : 'none';
    if (ok) put.push([l, t, x.w, tall - 1]);
  });
}
function placeNames() {
  const gOn = morph > .97 && morphTo === 1, lOn = morph < .03 && !morphTo; placeGenres(gOn);
  const put = pickEls.map(p => p.box).filter(Boolean);
  names.forEach(x => {
    const [X, Y, z] = project(x.p), l = X - x.w / 2, t = Y - 8;
    const free = lOn && z < 1 && l > 6 && l + x.w < stage.w - 6 && t > 6 && t < stage.h - 20 && !put.some(b => l < b[0] + b[2] + 8 && l + x.w + 8 > b[0] && t < b[1] + b[3] + 4 && t + 20 > b[1]);
    x.el.style.opacity = free ? .85 : 0;
    x.el.style.transform = `translate(${l}px,${t}px)`;
    if (free) put.push([l, t, x.w, 16]);
  });
}

/* ── the run: light, then the picks one by one ── */
const STEP = .42, GAP = .13;
let t0 = 0, pickAt = 0, pickEls = [], hot = -1, fly = null, clock = 0;
const list = () => S.lists[S.mode];
// how much Swipe would know about this person, on swipe-taste.js's scale (a heart 1, Listened .35, a liked song .5)
function knownOf() {
  const lib = LIB[S.who], p = S.person;
  if (!p.artists.length && !p.via.length) return 0;
  if (lib && !lib.plays) return lib.songs * .5;
  if (S.who !== 'eric') return (p.artists.length + p.via.length) * .35;
  const by = new Map(), had = new Set(), M = mine();
  for (const k in SAYS) if (on.has(k)) (M[k] || []).forEach(r => { const x = r[0] + '|' + r[1]; by.set(x, Math.max(by.get(x) || 0, SAYS[k](r))); had.add(K.key(r[0])); });
  let n = [...by.values()].reduce((s, w) => s + w, 0);
  if (on.has('spotify')) base.artists.map(x => x.a.name).concat(base.via.map(x => x.name)).forEach(x => { if (!had.has(K.key(x))) { had.add(K.key(x)); n += .35; } });
  if (on.has('youtube')) YT_W.forEach((w, i) => { if (!had.has(K.key(typeof i === 'string' ? i : A[i].name))) n += .35; });
  return n;
}
/* how Swipe picks, per person and remembered: Standard, or Hyper specific (K.specific),
   where everything has a reason. Tyler's is on from the start: 35 liked songs leave
   Standard dealing a lot of plain popular albums. */
const SPEC = 'sdbeta:sd-map-specific', specs = (() => { try { return { tyler: 1, ...JSON.parse(localStorage.getItem(SPEC)) }; } catch (e) { return { tyler: 1 }; } })(), specific = () => !!specs[S.who];
$('#picksby').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !!+b.dataset.p === specific()) return; specs[S.who] = +b.dataset.p; if (S.who !== 'new') try { localStorage.setItem(SPEC, JSON.stringify({ ...specs, new: undefined })); } catch (x) {} hideTip(); paintPicksBy(); run(true); });
function paintPicksBy() { $('#picksby-sec').hidden = !(S.person.artists.length + S.person.via.length); document.querySelectorAll('#picksby button').forEach(x => x.classList.toggle('on', !!+x.dataset.p === specific())); }
function deal(keep) {
  S.sp = K.spread(S.person); if (!keep) S.scope = S.pick ? scopeOf(S.pick) : null;
  S.genres = K.genresOf(S.person);
  if (!keep || !S.lists.today) {
    const own = new Set(history().map(x => x.a));
    if (S.from) { S.lists.today = dealFrom(S.from, own); S.lists.mine = history(); return; }
    if (S.pick) { S.lists.today = dealScope(own); S.lists.mine = history(); return; }
    const l = specific() ? K.specific(S.person, S.seed, SHOW, a => own.has(a)) : [];
    const once = new Set();                                       // a record two artists share is on the map twice
    S.lists.today = l.length ? l : K.feed(S.person, S.seed, SHOW + 6, SDAlgo.lean(knownOf()), S.sp, a => own.has(a)).filter(x => !once.has(x.a.id) && once.add(x.a.id)).slice(0, SHOW);
  }
  S.lists.mine = history();
}
/* ALGO (Eric 12-29: "in the sub-genre bubbles let me choose the albums to listen to"; later that day the
   whole map too): any album pressed plays on the phone (its feed is then called
   Algo) and what comes after is the nearest to it: mood first, then shared fans, then this
   person's taste, out of what's open; a small sub-genre is topped up from just outside it. */
const AWAY = 6;
function dealFrom(a, own) {
  const near = new Set(K.N[a.artist.n]), rnd = i => { const v = Math.sin((i + 1) * 12.9898 + S.seed % 9973) * 43758.5453; return v - Math.floor(v); };
  const l = L.filter(x => x !== a && x.id !== a.id && !own.has(x)).map(x => [dist(moodL[x.n], moodL[a.n]) + (inNow(x) ? 0 : AWAY) - (near.has(x.artist.n) || x.artist === a.artist ? 2 : 0) - (S.sp.any ? 1.5 * S.sp.rank[x.artist.n] : 0) + 1.2 * rnd(x.n), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
  const out = [a], ids = new Set([a.id]), who = new Map([[a.artist.n, 1]]);
  for (const x of l) { if (out.length >= SHOW) break; const k = who.get(x.artist.n) || 0, back = out.length - 1 - out.map(y => y.artist).lastIndexOf(x.artist); if (ids.has(x.id) || k >= 2 || (k && back < 4)) continue; ids.add(x.id); who.set(x.artist.n, k + 1); out.push(x); }
  return out.map((x, i) => ({ a: x, why: 'from', first: !i, scoped: true, you: S.sp.any && isNear(x), hop: S.sp.any ? S.sp.hop[x.artist.n] : 99 }));
}
let stay = false;                                                   // the view as it is: no flying back to the middle
function playFrom(a) {
  const i = S.lists.today.findIndex(x => x.a === a); if (i >= 0 && !gone.has(i)) { deckGo(i); return; }
  S.from = a; S.lists.today = dealFrom(a, new Set(history().map(x => x.a)));
  quiet = stay = true; run(true, true); quiet = stay = false;
  const d = deckApi(); if (d && d.algo) d.algo();
}
/* the phone picked a genre or a vibe: the list comes out of that alone. Hyper specific stays
   so (every pick has its reason), with the popular ones only if that leaves under ENOUGH. */
const ENOUGH = 25;
function dealScope(own) {
  const c = S.scope; if (!c) return [];
  if (c.wide) return dealWide(c, own);
  const not = a => own.has(a) || !c.has(a), strict = specific() && S.sp.any, l = strict ? K.specific(S.person, S.seed, SHOW, not).map(x => ({ ...x, scoped: true })) : [], share = SDAlgo.lean(knownOf());
  const once = new Set(), uniq = l => l.filter(x => !once.has(x.a.id) && once.add(x.a.id));     // a record two artists share is on the map twice
  if (l.length >= ENOUGH) return uniq(l);
  const had = new Set(l.map(x => x.a.artist.n)), more = K.within(S.person, S.seed, strict ? ENOUGH - l.length : SHOW, strict ? 0 : share, S.sp, a => not(a) || had.has(a.artist.n), a => c.fit[a.n]);
  return uniq(l.concat(more));
}
/* few of its own: up to half the list is the real thing, and the rest is near it, for this person */
function dealWide(c, own) {
  const strict = specific() && S.sp.any, share = SDAlgo.lean(knownOf()), core = K.within(S.person, S.seed, SHOW / 2, share, S.sp, a => own.has(a), a => c.isCore.has(a) ? c.fit[a.n] : 0), had = new Set(core.map(x => x.a.id));
  const not = a => own.has(a) || c.isCore.has(a) || !c.has(a), near = [], add = l => l.forEach(x => { if (near.length < SHOW && !had.has(x.a.id)) { had.add(x.a.id); near.push({ ...x, scoped: true, near: true }); } });
  if (strict) add(K.specific(S.person, S.seed, SHOW, not));           // the ones with a direct reason first
  add(K.within(S.person, S.seed + 1, SHOW, share, S.sp, not, a => c.fit[a.n]));
  const out = [], step = core.length / SHOW; let d = .5; while (out.length < SHOW && (core.length || near.length)) { d += step; if (d >= 1 && core.length) { d -= 1; out.push(core.shift()); } else if (near.length) out.push(near.shift()); else out.push(core.shift()); }
  return out;
}
/* HOW THE LIST IS MADE, step by step, on the map and in words upper left (#how):
   everything that belongs lights up, then what's close to this person stays lit and the
   rest dims, then the picks land. STEPS = when each starts, in seconds. */
const STEPS = 1.5;
let stage2 = [], stepNo = 0;
const isNear = a => S.sp.any && S.sp.rank[a.artist.n] >= .8 && S.sp.hop[a.artist.n] <= 2;
function lightStep(k) {
  const deal1 = new Set(S.lists.today.filter(x => x.you).map(x => x.a)), c = S.scope, last = S.sp.any && k >= stage2.length - 2; if (!c) return;
  for (let i = 0; i < n; i++) { const f = Math.min(1, Math.max(0, (U.uT.value - when[i]) / .45)); lit0[i] += (lit1[i] - lit0[i]) * f * f * (3 - 2 * f); }
  L.forEach((a, i) => { const inn = c.has(a), seed = c.vibe && c.seeds.has(a.artist.n); lit1[i] = !inn ? 0 : last ? c.isCore.has(a) && c.wide ? 1 : (specific() ? deal1.has(a) : isNear(a)) ? 1 : .16 : c.wide ? c.isCore.has(a) ? 1 : k ? .6 : .06 : c.vibe && k === 0 && c.seeds.size ? seed ? 1 : .08 : seed ? 1 : .6; when[i] = Math.max(0, U.uT.value) + (inn ? (i * .618 % 1) * .5 : 0); });
  ['aFrom', 'aTo', 'aWhen'].forEach(x => { geo.attributes[x].needsUpdate = true; });
}
function paintGot() { const c = S.scope, el = $('#how'); if (S.from || !c || !c.got || el.hidden || el.querySelector('.got')) return; el.insertAdjacentHTML('beforeend', `<p class="got on"><b>+${c.got}</b> from Deezer’s own ${esc(c.label)} list, on the phone</p>`); }
function paintHow() {
  const el = $('#how'), p = S.pick, c = S.scope; el.hidden = !p && !S.from; stage2 = [];
  if (S.from) { stage2.push(''); el.innerHTML = `<p class="on">From <b>${esc(S.from.title)}</b>, nearest first</p>`; stepNo = -1; return; }
  if (!p) return;
  const you = S.who === 'eric', l = S.lists.today, mine = l.filter(x => x.you).length, num = v => `<b>${v.toLocaleString('en')}</b>`, name = `<button type="button">${esc(p.sub || p.w)}</button>`;
  if (!c) { el.innerHTML = name + `<p class="on">${p.tab === 'Vibe' && (VIBE[p.w + '|' + p.sub] || {}).never ? 'Needs actual Christmas records, and the map has almost none.' : `The map has too few ${esc(p.sub || p.w)} albums.`} The phone plays its usual Deezer list.</p>`; return; }
  const near = new Set(c.albums.filter(isNear).map(a => a.artist.n)).size, rest = c.who.size - c.seeds.size;
  if (c.wide) {
    const top = {}; c.albums.forEach(a => { if (!c.isCore.has(a)) { const g = map.mains[mainOf(a)].name; top[g] = (top[g] || 0) + 1; } }); const g3 = Object.keys(top).sort((x, y) => top[y] - top[x]).slice(0, 3);
    stage2.push(c.coreWho.size ? `Only ${num(c.coreWho.size)} ${esc(c.label)} artist${c.coreWho.size === 1 ? '' : 's'} on the map` : `No ${esc(c.label)} on the map yet`); stage2.push(`+ ${num(c.who.size - c.coreWho.size)} near it: ${esc(g3.join(', '))}`);
  } else if (c.vibe) { if (c.seeds.size) stage2.push(`${num(c.seeds.size)} artist${c.seeds.size === 1 ? '' : 's'} on Deezer’s ${esc(c.label)} playlist`); if (rest) stage2.push(`${c.seeds.size ? '+ ' : ''}${num(rest)} more that ${c.vibe.only ? 'fit' : 'feel like'} it: ${moodWords(c.vibe.mood)}${c.vibe.years ? `, ${c.vibe.years.join(' to ')}` : ''}`); }
  else stage2.push(`${num(c.albums.length)} ${esc(c.label)} albums by ${num(c.who.size)} artists`);
  if (specific() && S.sp.any) stage2.push(`${num(mine)} linked to what ${you ? 'you' : S.name ? esc(S.name) : 'they'} play${you || !S.name ? '' : 's'}, up to 3 steps away`);
  else if (S.sp.any) stage2.push(`${num(near)} artist${near === 1 ? '' : 's'} close to what ${you ? 'you' : S.name ? esc(S.name) : 'they'} play${you || !S.name ? '' : 's'}`);
  if (c.wide) { const k = l.filter(x => !x.near).length; stage2.push(`${num(l.length)} dealt: ${k ? `${k} ${esc(c.label)}, ` : ''}${l.length - k} near it`); }
  else stage2.push(`${num(l.length)} dealt: ${mine ? `${mine} for ${you ? 'you' : 'them'}${l.length > mine ? ', ' : ''}` : ''}${l.length > mine ? `${l.length - mine} ${c.vibe ? 'others that fit' : 'popular ones'}` : ''}`);
  el.innerHTML = name + stage2.map(t => `<p>${t}</p>`).join('');
  stepNo = -1; paintGot();
}
$('#how').addEventListener('click', e => { if (e.target.closest('button')) viewPick(); });
// the picked genre, sub-genre or vibe, open on the map
function viewPick(fresh) {
  const p = S.pick, c = S.scope; S.path = S.only = false; S.art = -1; paintShow(); hideTip();
  if (!S.group && p) setGroup(1);
  S.focus = !p ? -1 : c && (c.wide || p.tab === 'Vibe') ? V : p.tab === 'Vibe' ? -1 : map.mains.findIndex(m => m.name === p.w); S.sub = p && p.tab === 'Genre' && p.sub && c && !c.wide ? PICKED : -1;
  if (!fresh) { paintSide(); run(true, true); if (S.focus < 0) goHome(); }
}
let quiet = false;                                                  // the phone asked: it deals by itself after this
function setPick(p) {
  if (!p && !S.pick && !S.from) return true;
  quiet = true; S.from = null; S.pick = p; S.scope = p ? scopeOf(p) : null; now = -1; viewPick(true); paintSide(); run(false); if (S.focus < 0) goHome(); quiet = false;
  return !p || !!S.scope;
}
const cornerBox = () => { const c = $('#corner'), k = c.firstElementChild, h = $('#how'); return k.hasAttribute('hidden') && h.hidden ? [] : [[0, 0, (h.hidden ? k.getBoundingClientRect().width : c.offsetWidth) + 26, c.offsetHeight + 16]]; };
/* quick = a slider or a small change: no wave, the picks land fast */
function run(quick, keep) {
  S.mode = S.only ? 'mine' : 'today';
  document.body.classList.toggle('only', S.only); U.uOnly.value = S.only || S.path ? 1 : 0; document.body.classList.toggle('path', S.path);
  deal(keep);

  for (let i = 0; i < n; i++) { const f = Math.min(1, Math.max(0, (U.uT.value - when[i]) / .45)); lit0[i] += (lit1[i] - lit0[i]) * f * f * (3 - 2 * f); }
  const sp = S.sp; let last = 0;
  const own = new Map(S.lists.mine.map(x => [x.a, x.w])), top = S.lists.mine.length ? S.lists.mine[0].w : 1;
  L.forEach((a, i) => {
    if (S.path) { lit1[i] = 0; when[i] = 0; return; }
    if (S.only) { lit1[i] = own.has(a) ? .55 + .45 * own.get(a) / top : 0; when[i] = 0; return; }
    const h = sp.hop[a.artist.n], r = sp.rank[a.artist.n];
    lit1[i] = !sp.any ? .45 : h === 0 ? 1 : .9 * Math.pow(r, 5);
    when[i] = quick ? 0 : Math.min(h, 5) * STEP; last = Math.max(last, when[i]);
  });
  paintHow(); const steps = S.scope && !S.only && !S.path;
  if (steps) { lit1.set(lit0); U.uT.value = quick || still ? 99 : 0; when.fill(quick ? 0 : 99); if (quick || still) { lightStep(stage2.length); when.fill(0); stepNo = 99; } else { lightStep(0); stepNo = 0; last = STEPS * (stage2.length - 1) - .5; } }
  ['aFrom', 'aTo', 'aWhen'].forEach(x => { geo.attributes[x].needsUpdate = true; });
  takeShape(); drawLines(); countGenres();
  if ((S.focus >= 0 || S.time) && !stay) goFocus(); paintGenre();
  $('#picks').textContent = '';
  pickEls = list().slice(0, SHOW).map((x, i) => { const el = document.createElement('i'); el.style.backgroundImage = `url("${cover(x.a, 120)}")`; el.style.display = 'none'; $('#picks').append(el); return { el, p: new THREE.Vector3(...x.a.p), a: x.a, s: 0, box: null, i }; }).filter(p => { const ok = inNow(p.a) && S.art < 0; if (!ok) p.el.remove(); return ok; });
  hot = -1; t0 = clock; U.uT.value = still ? 99 : 0; pickAt = still ? -99 : quick ? .1 : last + .5;
  paintArts(); paintFeeds(); dealDeck(); paintNow(); followInfo(); paintBars();
}
function paintFeeds() {
  document.querySelectorAll('.feed').forEach(f => {
    const m = f.dataset.m, l = S.lists[m], on = m === S.mode;
    f.classList.toggle('on', on);
    if (m === 'mine') f.querySelector('.fh span').textContent = `${l.length.toLocaleString('en')} album${l.length === 1 ? '' : 's'}`; else { const b = f.querySelector('.fh b'), k = l.filter(x => x.you).length; b.textContent = l.length ? `${k}/${l.length}` : ''; $('#again').hidden = !l.length; b.title = `${k} of ${l.length} picked for ${S.who === 'eric' ? 'you' : 'them'}`; }
    const ol = f.querySelector('ol');
    ol.innerHTML = l.slice(0, 120).map((x, i) => `<li data-i="${i}" class="${on && !still ? 'wait' : ''}"><img src="${cover(x.a, 120)}" alt="${esc(x.a.title + ', ' + x.a.artist.name)}" loading="lazy" tabindex="0"></li>`).join('');
    ol.scrollLeft = 0;
  });
}
function landed() { return Math.floor((U.uT.value - pickAt) / GAP) + 1; }

/* ── why an album is here ── */
const G = map.genres;
/* one pick's reason, in words and as the artists behind it (`from`: theirs, most played
   first; `chain`: from theirs through the ones in between, when nobody links straight to it) */
function because(x) {
  if (x.why === 'from' && !x.first && S.from) { const a = S.from, k = K.N[a.artist.n].has ? K.N[a.artist.n].has(x.a.artist.n) : [...K.N[a.artist.n]].includes(x.a.artist.n); return k ? { from: [a.artist], chain: null, text: `Fans of ${a.artist.name} also like ${x.a.artist.name}.` } : { from: [], chain: null, text: x.a.artist === a.artist ? `Also by ${a.artist.name}.` : `Close to ${a.title}: ${moodWords(moodL[x.a.n])}.` }; }
  if (x.first) return { from: [], chain: null, text: '' };
  const b = reason(x), c = x.scoped && S.scope; if (c && x.near) { const w = `Near ${c.label}: ${map.subs[x.a.artist.sub].name}, ${moodWords(moodL[x.a.n])}.`; return x.you ? { ...b, text: b.text + ' ' + w } : { from: [], chain: null, text: w }; }
  if (!c || !c.vibe || !x.you) return b;
  return { ...b, text: b.text + (c.seeds.has(x.a.artist.n) ? ` On Deezer’s ${c.label} playlist.` : ` Fits ${c.label}: ${moodWords(c.vibe.mood)}.`) };
}
function reason(x) {
  const you = S.who === 'eric', a = x.a.artist, W = new Map(S.person.artists.map(p => [p.a.n, p.w])), none = { from: [], chain: null }, and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
  if (x.why === 'specific') {                                        // dealt for this reason, so it's said as it was
    const c = [x.from[0], ...x.chain], n = c.map(y => y.name);
    if (!x.chain.length) return { from: x.from, chain: null, text: `Fans of ${and(x.from.map(f => f.name))} also like ${a.name}.` };
    return { from: [], chain: c, text: n.length === 2 ? `Fans of ${n[0]} also like ${n[1]}, whose fans also like ${a.name}.` : `Fans of ${n[0]} also like ${n[1]}, whose fans like ${n[2]}, whose fans like ${a.name}.` };
  }
  if (x.why === 'scope' && S.scope) { const c = S.scope; return { ...none, text: !c.vibe ? `Popular in ${c.label}.` : c.seeds.has(a.n) ? `On Deezer’s ${c.label} playlist.` : `Feels like ${c.label}: ${moodWords(c.vibe.mood)}.` }; }
  if (!x.you) return { ...none, text: x.why === 'genre' && G[x.genre] ? `Popular in ${G[x.genre]}, a genre ${you ? 'you like' : 'they like'}.` : 'Popular with everyone, not picked for ' + (you ? 'you.' : 'them.') };
  if (W.has(a.n)) return { ...none, text: `${you ? 'You' : 'They'} already listen to ${a.name}.` };
  const all = [...K.N[a.n]].filter(n => W.has(n)).sort((p, q) => W.get(q) - W.get(p)), from = all.filter(n => K.OUT[n].includes(a.n)).slice(0, 3).map(n => A[n]), back = all.filter(n => K.OUT[a.n].includes(n)).slice(0, 3).map(n => A[n]);
  if (!from.length && back.length) return { from: back, chain: null, text: `Fans of ${a.name} also like ${and(back.map(f => f.name))}.` };      // the list only runs the other way
  if (from.length) return { from, chain: null, text: `Fans of ${and(from.map(f => f.name))} also like ${a.name}.` };
  const p = K.path(S.sp, a);
  if (p.length === 3) return { from: [], chain: p.slice(0, 2), text: `${p[0].name} and ${a.name} both share fans with ${p[1].name}.` };
  return { ...none, text: `Close to what ${you ? 'you' : 'they'} listen to.` };
}
function why(a, x) {
  const you = S.who === 'eric', h = S.sp.hop[a.artist.n], bits = [];
  if (S.only) return x && x.what ? x.what.filter(Boolean).join(', ') + '.' : '';
  if (x && (S.sp.any || x.scoped)) return because(x).text;
  if (x) {
    bits.push(x.you ? `Picked for ${you ? 'your' : 'their'} taste.` : x.why === 'genre' ? `Dealt from ${G[x.genre] || 'a picked genre'}, a genre ${you ? 'you' : 'they'} would pick in onboarding.` : x.why === 'chart' ? 'From the most-fanned albums, mixed in every other card.' : 'Popular, no genre match.');
  }
  if (S.sp.any) {
    if (h === 0) bits.push(you ? 'One of your artists.' : 'One of their artists.');
    else if (h < 99) { const p = K.path(S.sp, a.artist); bits.push(p.length > 1 && p.length < 6 ? 'Fans of ' + p.slice(0, -1).map(y => esc(y.name)).join(' also like ') + ' also like ' + esc(a.artist.name) + '.' : h === 1 ? 'Linked to an artist who is not on the map.' : `${h} steps from ${you ? 'your' : 'their'} artists.`); }
  }
  return bits.join(' ');
}
/* THE ALBUM'S FACTS (Eric 12-29: not a box, lower right above the bottom row, phone above):
   cover, title, artist, then only: fans also like, their own artists like it, their plays, genre
   (simplified later that day: the reason is on the phone's card). Goes along with what's playing;
   any album pressed, in any mode, takes its place. To add more: one more row in `ties`
   (infoRoom = the room the phone leaves for it). */
const infoEl = $('#info'), infoRoom = () => { const u = parseFloat(getComputedStyle(infoEl).fontSize); return { w: 27 * u, h: 20.9 * u }; };      // its size follows the window's (algo.css), so a 4K screen gets bigger words
function ties(a) {
  const you = S.who === 'eric', x = a.artist, own = S.person.artists, has = new Map(own.map(p => [p.a.n, p.w])), lib = you ? (on.has('youtube') ? YT : null) : LIB[S.who];
  const other = SEC[x.n], plays = (r, k) => !r ? '' : lib.plays === 0 ? r[3] ? `${r[3]} liked song${r[3] === 1 ? '' : 's'}${k}` : '' : r[1] >= 1 ? `${Math.round(r[1]).toLocaleString('en')} play${Math.round(r[1]) === 1 ? '' : 's'}${k}` : '';
  const heard = lib ? [a.disc ? '' : plays(lib.albums.find(r => r[0] === a.n), ' of this album'), plays(lib.artists.find(r => r[0] === x.n), ` of ${x.name}`)].filter(Boolean).join(', ') : '';
  const linked = own.filter(p => p.a !== x && (K.OUT[p.a.n].includes(x.n) || K.OUT[x.n].includes(p.a.n))).sort((p, q) => q.w - p.w).map(p => p.a);
  return [
    [`Fans also like`, K.OUT[x.n].filter(n => !has.has(n)).map(n => A[n])],
    [`${you ? 'Your' : 'Their'} artists`, linked],
    [you ? 'You' : S.name || 'They', heard ? [heard] : []],
    ['Genre', [`${map.subs[x.sub].name}, ${map.mains[map.subs[x.sub].g].name}${other ? ' and ' + map.mains[other.h].name : ''}`]],
  ].filter(r => r[1].length);
}
function showInfo(a) {
  if (!a) return; const t = ties(a);
  infoEl.innerHTML = `${a.artist.fans ? `<p class="fans"><b>${short(a.artist.fans)}</b> fans on Deezer</p>` : ''}<div class="top"><img src="${cover(a, 250)}" alt=""><div><b>${esc(a.title)}</b><button type="button" class="by" data-art="${a.artist.n}" aria-label="${esc(a.artist.name)}, every album">${esc(a.artist.name)}</button><span class="dim">${a.year ? a.year + ' · ' : ''}${short(a.fans)} album fans</span></div></div>`
    + t.map(([k, v]) => `<p class="row"><i>${esc(k)}</i> ${v.map(y => typeof y === 'string' ? `<span>${esc(y)}</span>` : `<button type="button" data-n="${y.n}">${esc(y.name)}</button>`).join(' ')}</p>`).join('');
  infoEl.querySelectorAll('.row').forEach(r => {                     // three lines at most, then how many more
    const most = parseFloat(getComputedStyle(r).lineHeight) * 3 + 2, b = [...r.querySelectorAll('button')]; if (r.offsetHeight <= most || !b.length) return;
    const n = document.createElement('i'); n.className = 'n'; r.append(' ', n); let cut = 0;
    while (b.length > 1 && r.offsetHeight > most) { b.pop().remove(); n.textContent = '+' + ++cut; }
  });
  placeInfo();
}
// a record from Deezer's list that isn't on the map: just what's known
function showGuest(a) {
  infoEl.innerHTML = `<div class="top"><img src="${esc(a.image || '')}" alt=""><div><b>${esc(a.album)}</b><span>${esc(a.artist)}</span><span class="dim">${a.year || ''}</span></div></div>`;
  placeInfo();
}
document.fonts.ready.then(() => followInfo());
function followInfo() { if (guest) { showGuest(guest); return; } const l = S.lists.today, x = l[now] || l[0]; if (x) showInfo(x.a); else infoEl.textContent = ''; }      // what's playing, else the first one up
/* the corner, under the phone. A phone in its way (a short window, or dragged there) = just left of it. */
function placeInfo() {
  const { w: INFO_W, h: INFO_H } = infoRoom(), d = deck.getBoundingClientRect(), f = innerHeight - dockH - 14, under = !d.width || d.bottom <= f - INFO_H || d.right < innerWidth - 20 - INFO_W || d.left - INFO_W - 16 < innerWidth - stage.w;
  document.body.classList.toggle('info-left', !under);      // beside the phone: no room for it over the bars
  infoEl.style.right = (under ? 20 : Math.round(innerWidth - d.left + 18)) + 'px';
}
infoEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.art) { setArt(+b.dataset.art); return; }
  const a = [...A[+b.dataset.n].albums].sort((p, q) => q.fans - p.fans)[0]; if (!a) return;
  showInfo(a); if (!S.path && !S.only && inNow(a)) flyTo(a);
});
const tip = $('#tip');
function showTip(a, X, Y, x) {
  tip.innerHTML = `<b>${esc(a.title)}</b><span>${esc(a.artist.name)}${a.year ? ' · ' + a.year : ''}</span><span>${esc(map.subs[a.artist.sub].name)}, ${esc(map.mains[map.subs[a.artist.sub].g].name)}${SEC[a.artist.n] ? ' and ' + esc(map.mains[SEC[a.artist.n].h].name) : ''}${a.artist.guess ? ' (guessed from linked artists)' : ''}</span><span>${short(a.fans)} fans on Deezer</span>${(w => w ? `<p>${w}</p>` : '')(why(a, x))}`;
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, X + 16))}px,${Math.max(8, Y + h + 20 > innerHeight ? Y - h - 14 : Y + 16)}px)`;
}
const hideTip = () => { tip.hidden = true; canvas.classList.remove('hit'); setHot(-1); };
function setHot(i) { if (i === hot) return; hot = i; pickEls.forEach(p => p.el.classList.toggle('hot', p.i === i)); document.querySelectorAll('.feed.on li').forEach(l => l.classList.toggle('hot', +l.dataset.i === i)); }
function under(e) {
  const r = canvas.getBoundingClientRect(), X = e.clientX - r.left, Y = e.clientY - r.top;
  const p = pickEls.filter(q => q.box && X >= q.box[0] && X <= q.box[0] + q.box[2] && Y >= q.box[1] && Y <= q.box[1] + q.box[3]).sort((a, b) => a.z - b.z)[0];
  if (p) return { a: list()[p.i].a, i: p.i };
  let best = null, bd = 1e9;
  for (const a of S.path ? [] : S.only ? list().map(x => x.a) : L) {
    if (!inNow(a)) continue;
    const [x, y, z] = project(v3.set(...a.p)); if (z > 1) continue;
    const d = Math.hypot(x - X, y - Y); if (d < 12 && d + z * 40 < bd) { bd = d + z * 40; best = a; }
  }
  return best && { a: best, i: list().findIndex(x => x.a === best) };
}
/* one genre open: the ball under the pointer, the nearest if two */
function ballAt(e) {
  if (!goal.blobs || shift < 1) return null;
  const r = canvas.getBoundingClientRect(), X = e.clientX - r.left, Y = e.clientY - r.top, px = stage.h / 2 / Math.tan(cam.fov * Math.PI / 360);
  return goal.blobs.flatMap(b => (b.line || [b]).map(q => { const d = cam.position.distanceTo(v3.set(...q.p)), [x, y] = project(v3); return { b, d, in: Math.hypot(x - X, y - Y) < Math.max(5, q.r * 1.1 * px / d) }; })).filter(x => x.in).sort((a, b) => a.d - b.d).map(x => x.b)[0] || null;
}
subs.forEach(x => x.el.addEventListener('click', () => { if (x.b) setSub(x.b.b); }));
addEventListener('keydown', e => { if (e.key !== 'Escape' || S.focus < 0) return; goUp(); });
let down = null;
canvas.addEventListener('pointermove', e => {
  if (e.buttons) { hideTip(); return; }
  if (S.art >= 0) { const b = ballAt(e); if (!b) { hideTip(); return; } canvas.classList.add('hit'); showTip(asAlbum(b.rec, A[S.art]), e.clientX, e.clientY, b.what ? { what: [b.what] } : null); return; }
  const h = under(e); if (!h) { hideTip(); canvas.classList.toggle('hit', !!ballAt(e)); return; }
  canvas.classList.add('hit'); setHot(h.i); showTip(h.a, e.clientX, e.clientY, list()[h.i]);
});
canvas.addEventListener('pointerleave', hideTip);
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {                       // press any album, on the whole map or in an open genre: it plays on the right
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const b = ballAt(e); if (S.art >= 0) { if (b) openBlob(b); return; }
  const h = under(e); if (h) showInfo(h.a);
  if (h) playFrom(h.a); else if (b) openBlob(b);
});
const feeds = $('#feeds');
const liOf = e => e.target.closest('.feed li');
function overLi(e) { const li = liOf(e); if (!li) { hideTip(); return; } const m = li.closest('.feed').dataset.m, x = S.lists[m][+li.dataset.i], r = li.getBoundingClientRect(); if (m === S.mode) { setHot(+li.dataset.i); } showTip(x.a, r.left - 16, r.top - 8, m === S.mode ? x : null); }
feeds.addEventListener('pointerover', overLi); feeds.addEventListener('focusin', overLi); feeds.addEventListener('pointerleave', hideTip); feeds.addEventListener('focusout', hideTip);
const goLi = e => { const li = liOf(e); if (!li) return; showInfo((li.closest('.feed').dataset.m === 'today' ? S.lists.today : S.lists.mine)[+li.dataset.i].a); if (li.closest('.feed').dataset.m === 'today') deckGo(+li.dataset.i); else { const a = S.lists.mine[+li.dataset.i].a; if (!inNow(a)) setFocus(-1); flyTo(a); } };
feeds.addEventListener('click', goLi);

/* ── the right side: the app's Swipe page (index.html in a frame) with this list ── */
const deck = $('#deck'), frameEl = $('#swipe'); let deckWho = '', dealt = '', now = -1, gone = new Set(), guest = null;
const deckApi = () => { try { return frameEl.contentWindow.sdDoomMap; } catch (e) { return null; } };
window.sdMapSwipe = {
  lean: () => specific() ? 1 : SDAlgo.lean(knownOf()),                              // the phone's feed is called For You from .5 up
  rows: () => S.lists.today.map(x => [x, x.a]).map(([x, a]) => ({ why: x.why === 'specific' || x.scoped ? because(x).text : '', t: a.title, id: a.id, img: cover(a, 1000), a: a.artist.name, aid: a.artist.id, y: a.year, g: map.subs[a.artist.sub].name })),
  real: got => { if (got && S.scope) { S.scope.got = got; paintGot(); } return !!(!S.from && S.scope && S.scope.real); },                         // too few here: the phone mixes in Deezer's own list
  on(i, a) { guest = i < 0 && a && !S.from && (S.scope ? S.scope.real : S.pick) ? a : null; deck.classList.add('on'); if (i !== now && now >= 0 && i >= 0) been = [now, ...been].slice(0, 2); now = i; paintNow(); followInfo(); },
  off: id => { const v = S.scope && S.scope.vibe, a = v && L.find(x => x.id === +id); return !!a && Math.exp(-((dist(moodL[a.n], v.mood) / REACH) ** 2)) <= .3; },      // on Deezer's list for one song, but the record is nothing like the vibe
  pick: setPick, picked: () => S.from ? { tab: 'Algo', w: 'Algo', sub: '' } : S.pick,                              // a genre or vibe chosen in the phone's picker (null = Popular)
  off(i) { gone.add(i); paintNow(); },                              // Deezer has no preview for it, so Swipe leaves it out
};
function dealDeck() {
  if (!deck.offsetWidth) return;
  const who = S.who === 'new' ? 'new' + S.born : S.who, key = S.lists.today.map(x => x.a.id).join();
  if (who === deckWho && key === dealt) return;
  dealt = key; now = -1; guest = null; been = []; gone = new Set();
  if (who === deckWho) { const d = quiet ? null : deckApi(); if (d) d.refresh(); return; }      // still opening: it asks for rows() itself
  deckWho = who; deck.classList.remove('on'); $('#deck-load').textContent = `Opening ${S.who === 'eric' ? 'your' : S.name ? S.name + '’s' : 'their'} Swipe`;
  frameEl.src = `index.html?screen=wall&norec&swipeof=${S.who}`;
}
function deckGo(i) { const d = deckApi(); if (d && !gone.has(i)) d.go(i); }
/* PLAYING, AND THE WAY TO THE NEXT (Eric 12-28): the album on the phone is big and
   gold on the map; a white line runs from it to the one a swipe brings (the next
   that has a preview). Drawn over the canvas each frame, so it follows the turning. */
let nextUp = -1, trailT = 0, tagBox = [], been = [];                       // been = the albums played before this one, newest first
const lineOn = $('#trail g'), backs = [$('#trail .b1'), $('#trail .b2')], tagNow = $('#tag-now'), tagNext = $('#tag-next'), va = new THREE.Vector3(), vb = new THREE.Vector3(), vm = new THREE.Vector3();
/* SWIPE PATH (S.path, Eric 12-29): only the 40, numbered, in the order you'd swipe them;
   the one playing (or under the pointer) says why it's there and is tied in gold to the
   artists of theirs that brought it. Everything stays where it is in space and may pass behind
   (Eric: moving the covers apart lost the depth); further back = smaller and fainter (`nearness`). */
const srcEls = [0, 1, 2].map(() => { const el = document.createElement('p'); el.className = 'src'; el.innerHTML = '<span></span><b></b>'; return el; });
let dNear = 0, dFar = 1;
const nearness = p => Math.max(0, Math.min(1, (dFar - cam.position.distanceTo(p)) / Math.max(.05, dFar - dNear)));      // 1 = the nearest of the 40, 0 = the furthest
const svgPath = c => { const el = document.createElementNS('http://www.w3.org/2000/svg', 'path'); el.setAttribute('class', c); $('#trail').prepend(el); return el; }, srcLines = srcEls.map(() => svgPath('src')), legs = Array.from({ length: SHOW - 1 }, () => svgPath('leg'));
let srcKey = '', srcNow = [], whyAt = null;
function setWhy() {
  if (S.path && !srcEls[0].isConnected) $('#picks').append(...srcEls);      // a new deal empties the layer
  const hit = S.path ? hot >= 0 ? hot : now : -1; whyAt = hit < 0 ? null : pickEls.find(p => p.i === hit && p.box) || null;
  const key = whyAt ? S.who + '|' + hit + '|' + whyAt.a.id : ''; if (key === srcKey) return; srcKey = key;
  const w = whyAt && S.sp.any ? because(S.lists.today[hit]) : { from: [], chain: null }; srcNow = (w.chain || w.from).filter(a => a.albums.length); srcNow.chain = !!w.chain;
  srcEls.forEach((el, k) => { const a = srcNow[k]; if (!a) return; el.children[0].style.backgroundImage = `url("${cover(a.albums[0], 120)}")`; el.children[1].textContent = a.name; el.style.width = ''; el._w = Math.max(48, el.offsetWidth + 1); el.style.width = el._w + 'px'; });
}
function drawWhy() {
  const show = S.path && whyAt && whyAt.box, stops = S.path ? pickEls.filter(p => p.box && !gone.has(p.i)) : [], cur = stops.findIndex(p => p.i === now);
  // the way ahead: clear for the next few, then fainter; and fainter the further back
  legs.forEach((el, k) => { const a = stops[k], b = stops[k + 1]; el.style.visibility = b ? 'visible' : 'hidden'; if (!b) return; el.setAttribute('d', arc(a, b, 1).d); el.style.opacity = (k < cur ? .12 : Math.max(.16, .6 - .1 * (k - cur))) * (.3 + .35 * (nearness(a.p) + nearness(b.p))); });
  const spot = srcNow.map(a => { const q = new THREE.Vector3(...a.albums[0].p), [x, y, z] = project(q); return { x, y, z, n: nearness(q) }; });
  srcEls.forEach((el, k) => {
    const o = show && spot[k] && spot[k].z < 1 ? spot[k] : null, ln = srcLines[k]; el.style.visibility = ln.style.visibility = o ? 'visible' : 'hidden'; if (!o) return;
    const to = srcNow.chain && spot[k + 1] ? spot[k + 1] : { x: whyAt.box[0] + whyAt.box[2] / 2, y: whyAt.box[1] + whyAt.box[3] / 2 };
    el.style.transform = `translate(${o.x - el._w / 2}px,${o.y - 20}px) scale(${(.75 + .45 * o.n).toFixed(3)})`; el.style.filter = `brightness(${(.5 + .5 * o.n).toFixed(3)})`; el.style.zIndex = Math.round(o.n * 9000) + 1;
    ln.setAttribute('d', `M${o.x.toFixed(1)} ${o.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`); ln.style.opacity = .45 + .5 * o.n; tagBox.push([o.x - el._w / 2, o.y - 22, el._w, 62]);
  });
}
function drawTrail() {
  const f = i => S.only || i < 0 ? null : pickEls.find(p => p.i === i && p.box), a = f(now), b = f(nextUp); tagBox = [];
  const tag = (el, p) => { el.style.visibility = p ? '' : 'hidden'; if (!p) return; const w = el.offsetWidth, x = Math.max(4, p.box[0] + p.box[2] / 2 - w / 2), y = p.box[1] + p.box[3] + 8; el.style.transform = `translate(${x}px,${y}px)`; tagBox.push([x, y, w, el.offsetHeight], p.box); };
  tag(tagNow, a); tag(tagNext, S.path ? null : b); drawWhy();
  const ok = a && b, s = clock - trailT, e = still ? 1 : Math.min(1, s / .9), end = e * (2 - e), hops = [now, ...been].map(f);
  // the last two moves stay behind, faint, the older one fainter
  backs.forEach((el, k) => { const p = hops[k + 1], q = hops[k], on = p && q; el.style.visibility = on ? '' : 'hidden'; if (on) el.setAttribute('d', arc(p, q, 1).d); });
  lineOn.style.visibility = ok ? '' : 'hidden'; if (!ok) return;
  const { d, at } = arc(a, b, end); lineOn.firstChild.setAttribute('d', d);
  const go = s < .9 ? end : ((s - .9) % 2.2) / 2.2, [x, y] = at(still ? 1 : go * go * (3 - 2 * go)); lineOn.lastChild.setAttribute('cx', x); lineOn.lastChild.setAttribute('cy', y);
}
function arc(a, b, end) {
  va.set(...a.a.p); vb.set(...b.a.p); vm.copy(va).add(vb).multiplyScalar(.5);
  const bow = va.distanceTo(vb) * .22; vm.addScaledVector(v3.set(0, 1, 0).applyQuaternion(cam.quaternion), bow);   // a slight arch
  const at = t => { const u = 1 - t; v3.set(0, 0, 0).addScaledVector(va, u * u).addScaledVector(vm, 2 * u * t).addScaledVector(vb, t * t).project(cam); return [(v3.x + 1) / 2 * stage.w, (1 - v3.y) / 2 * stage.h]; };
  const N = 28; let d = '';
  for (let k = 0; k <= N; k++) { const [x, y] = at(end * k / N); d += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }
  return { d, at };
}
function paintNow() {
  const was = now + '|' + nextUp, l = S.lists.today; nextUp = -1;
  if (now >= 0) for (let i = now + 1; i < l.length; i++) if (!gone.has(i)) { nextUp = i; break; }
  if (was !== paintNow.was || now + '|' + nextUp !== was) trailT = clock;
  paintNow.was = now + '|' + nextUp;
  if (now >= 0) { tagNow.children[0].textContent = l[now].a.title; tagNow.children[1].textContent = l[now].a.artist.name; }
  if (nextUp >= 0) tagNext.lastChild.textContent = l[nextUp].a.title;
  let nth = 0; const order = l.map((x, i) => gone.has(i) ? 0 : ++nth); if (S.path) pickEls.forEach(p => { p.el.dataset.n = order[p.i]; });
  pickEls.forEach(p => { p.el.classList.toggle('now', !S.only && p.i === now); p.el.classList.toggle('next', !S.only && p.i === nextUp); });
  document.querySelectorAll('.feed[data-m="today"] li').forEach((l, i) => {
    l.classList.toggle('now', i === now); l.classList.toggle('gone', gone.has(i));
    if (i === now) { const o = l.parentNode, x = l.offsetLeft - o.offsetLeft; if (x < o.scrollLeft || x + 60 > o.scrollLeft + o.clientWidth) o.scrollTo({ left: x - o.clientWidth / 2, behavior: still ? 'auto' : 'smooth' }); }
  });
}
feeds.addEventListener('keydown', e => { if (e.key === 'Enter' && liOf(e)) goLi(e); });
function flyTo(a, far = .55) {
  orbit.autoRotate = false; const to = new THREE.Vector3(...a.p), d = cam.position.clone().sub(orbit.target).normalize().multiplyScalar(far);
  fly = { t: 0, a0: orbit.target.clone(), a1: to, c0: cam.position.clone(), c1: to.clone().add(d) };
  if (still) { orbit.target.copy(to); cam.position.copy(fly.c1); fly = null; }
}

/* ONE GENRE ALONE (Eric 12-28: "pick by genre to see that genre bubble for u specifically") */
function goFocus() {                                                  // face on, in the room beside the phone
  const m = goal.c, c = new THREE.Vector3(...m.slice(0, 3)), free = (stage.w - ($('#deck').offsetWidth + 20)) / stage.h, d = Math.max(goal.reach[1] * 1.2, goal.reach[0] * 1.12 / Math.max(.4, free)) / Math.tan(cam.fov * Math.PI / 360) + m[3] * .3;
  orbit.autoRotate = !still; fly = { t: 0, a0: orbit.target.clone(), a1: c, c0: cam.position.clone(), c1: c.clone().add(new THREE.Vector3(...(S.time ? [.3, .3, 1] : [.55, .3, 1])).setLength(d)) };
  if (still) { orbit.target.copy(fly.a1); cam.position.copy(fly.c1); fly = null; }
}
function setFocus(g) {
  if (g >= 0 && !S.group) setGroup(1);
  if (g >= 0 && S.path) { S.path = false; paintShow(); }
  S.focus = g; S.sub = S.art = -1; hideTip(); paintSide(); run(true, true);
  if (g < 0) goHome();
}
function setSub(b) { if (S.focus === V && b >= 0) { if (b >= NS) return; S.focus = map.subs[b].g; } S.sub = b; S.art = -1; hideTip(); run(true, true); }
// one artist (n = their place in A), from anywhere: opens the sub-genre they're in first. -1 = back to it
function setArt(n) {
  if (n >= 0) {
    const a = A[n]; if (!a.albums.length) return; if (!S.group) setGroup(1); if (S.path) { S.path = false; paintShow(); }
    if (S.focus < 0 || S.focus === V || !a.albums.some(x => isIn(x, S.focus))) { S.focus = map.subs[a.sub].g; S.sub = a.sub; }
  }
  S.art = n; hideTip(); run(true, true);
}
const goUp = () => S.art >= 0 ? setArt(-1) : S.sub >= 0 && S.sub !== PICKED ? setSub(-1) : setFocus(-1);
// a ball, a river or its name pressed: one step further in; a record plays
function openBlob(b) {
  if (S.art >= 0) { const a = asAlbum(b.rec, A[S.art]); showInfo(a); playFrom(a); }
  else if (S.sub >= 0) b.alb !== undefined ? (showInfo(L[b.alb]), playFrom(L[b.alb])) : setArt(b.b);
  else S.focus >= 0 ? setSub(b.b) : setFocus(b.b);
}
// far enough back that every bubble fits in the room beside the phone, whoever's shape it is
function homeAt() {
  const wide = Math.max(...goal.m.slice(0, V).map(m => Math.hypot(m[0], m[2] * .5) + m[3])), free = (stage.w - ($('#deck').offsetWidth + 20) - 16) / stage.h;
  const h = new THREE.Vector3(...HOME), need = wide * 1.12 / (Math.tan(cam.fov * Math.PI / 360) * Math.max(.4, free));
  return h.setLength(Math.min(4.8, Math.max(h.length(), need)));
}
function goHome() {
  if (S.time) { goFocus(); return; }
  orbit.autoRotate = !still;
  fly = { t: 0, a0: orbit.target.clone(), a1: new THREE.Vector3(), c0: cam.position.clone(), c1: S.group ? homeAt() : new THREE.Vector3(.3, .3, 2.5) };
  if (still) { orbit.target.copy(fly.a1); cam.position.copy(fly.c1); fly = null; }
}
function setGroup(g) {                                             // 0 listeners, 1 genre, 2 over time
  const t = g === 2, turn = t !== S.time; S.time = t; if (t) g = 1; if (!g) S.sub = S.art = -1;
  S.group = morphTo = g; hideTip(); if (turn) { takeShape(); drawLines(); countGenres(); } if (still) { morph = g; place(); geo.attributes.position.needsUpdate = true; drawLines(); }
  S.focus >= 0 && g ? goFocus() : goHome();
  document.querySelectorAll('#group button').forEach(b => b.classList.toggle('on', +b.dataset.g === (t ? 2 : g)));
  if (!g && S.focus >= 0) setFocus(-1);
}
$('#show').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setShow(+b.dataset.o); });
const showing = () => S.path ? 2 : S.only ? 1 : 0;
function paintShow() { document.querySelectorAll('#show button').forEach(x => x.classList.toggle('on', +x.dataset.o === showing())); }
function setShow(o) {                                              // the path is the whole map's: it closes an open genre
  if (o === showing()) return; S.only = o === 1; S.path = o === 2; hideTip(); paintShow();
  if (S.path && S.focus >= 0) setFocus(-1); else run(true, true);
}
$('#mixed').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !!+b.dataset.m === S.mixed) return; S.mixed = !!+b.dataset.m; document.querySelectorAll('#mixed button').forEach(x => x.classList.toggle('on', x === b)); if (!S.group) setGroup(1); hideTip(); takeShape(); drawLines(); countGenres(); paintGenre(); paintSide(); S.focus < 0 ? goHome() : goFocus(); });
$('#group').addEventListener('click', e => { const b = e.target.closest('button'); if (b && +b.dataset.g !== (S.time ? 2 : S.group)) setGroup(+b.dataset.g); });

/* BARS (Eric 12-30: "can we turn this data cloud into a readable bar graph"): the same person
   and the same open genre as the cloud, counted. Genres = `share` / the balls' own parts, so
   the two views can't disagree. Pressing a bar opens it, as pressing its ball would. Every
   artist weighs what this person's taste gives them; nobody known = the whole map, by albums. */
const barsEl = $('#bars'), TOP_BARS = 9, FANS = [[1e4, 'Under 10k'], [1e5, '10k to 100k'], [1e6, '100k to 1M'], [1e7, '1M to 10M'], [1 / 0, 'Over 10M']], REACHES = [null, '1 step', '2 steps', '3 steps', '4 or more', 'Not linked'];
let barTips = [];
function paintBars() {
  if (!S.bars) return;
  const w = new Float64Array(A.length), open = S.focus >= 0, tidy = l => l.sort((a, b) => b.v - a.v);
  S.person.artists.forEach(x => { w[x.a.n] += x.w; }); S.person.via.forEach(v => v.near.forEach(a => { w[a.n] += v.w / v.near.length; }));
  const any = w.some(v => v > 0), of = any ? 'taste' : 'albums'; if (!any) A.forEach(a => { w[a.n] = a.albums.length; });
  const here = A.filter(a => !open || a.albums.some(inNow)), all = here.reduce((t, a) => t + w[a.n], 0) || 1, part = l => l.reduce((t, a) => t + w[a.n], 0) / all;
  const lead = l => [...l].filter(a => w[a.n] > 0).sort((a, b) => w[b.n] - w[a.n]).slice(0, 5).map(a => a.name).join(', ');
  const cards = []; barTips = [];
  const row = (label, v, most, says, names, go) => {
    const i = barTips.push({ label, says, names }) - 1, tag = go === undefined ? 'div tabindex="0"' : `button type="button" data-go="${go}"`;
    return `<${tag} class="bar" data-i="${i}"><span class="l">${esc(label)}</span><span class="t"><i style="width:${most ? Math.max(v ? .6 : 0, v / most * 100).toFixed(2) : 0}%"></i></span><span class="v">${says}</span></${tag.split(' ')[0]}>`;
  };
  const card = (title, sub, rows) => cards.push(`<section><h3>${title}<small>${sub}</small></h3>${rows}</section>`);

  if (S.art >= 0) { barRecords(row, card, cards); return; }
  // 1: the genres; one open: its sub-genres; one of those (or a picked one) open: its artists
  let l, what = 'Genres';
  if (!open) { const n = map.mains.reduce((t, m) => t + m.n, 0); l = map.mains.map((m, g) => ({ label: m.name, v: share ? share[g] : m.n / n, go: g, names: lead(A.filter(a => map.subs[a.sub].g === g || (SEC[a.n] && SEC[a.n].h === g))) })); }
  else if (S.sub < 0 && goal.blobs) { what = 'Sub-genres'; const n = goal.blobs.reduce((t, b) => t + b.n, 0); l = goal.blobs.map(b => ({ label: b.b >= NS && b.b !== PICKED && S.focus !== V ? '+ ' + PAIRS[b.b - NS].filter(g => g !== S.focus).map(g => map.mains[g].name).join(' + ') : nameOf(b.b), v: any ? b.part : b.n / n, go: b.b, names: lead([...b.arts].map(i => A[i])) })); }
  else { what = 'Artists'; l = here.map(a => ({ label: a.name, v: w[a.n] / all, go: a.n, names: map.subs[a.sub].name })); }
  l = tidy(l.filter(x => x.v > 0)); const rest = l.slice(TOP_BARS); l = l.slice(0, TOP_BARS); const other = rest.reduce((t, x) => t + x.v, 0), most = Math.max(other, ...l.map(x => x.v));
  card(what, `% of ${of}`, l.length ? l.map(x => row(x.label, x.v, most, pct(x.v), x.names, x.go)).join('') + (rest.length ? row(`${rest.length} more`, other, most, pct(other), rest.slice(0, 5).map(x => x.label).join(', ')) : '') : '<p>Nothing of theirs in here.</p>');

  // 2: mood, either side of the middle (moodA, 0 to 10; 4 to 6 = neither)
  const sides = AXES.map((n, k) => [here.filter(a => moodA[a.n][k] < 4), here.filter(a => moodA[a.n][k] > 6)]), wide = Math.max(.01, ...sides.flat().map(part));
  card('Mood', `% of ${of}, the rest is in between`, AXES.map((n, k) => [0, 1].map(s => { const v = part(sides[k][s]), i = barTips.push({ label: n[s], says: pct(v), names: lead(sides[k][s]) }) - 1; return `<div class="half ${s ? 'r' : 'l'}" tabindex="0" data-i="${i}"><span class="l">${esc(n[s])} <b>${pct(v)}</b></span><span class="t"><i style="width:${(v / wide * 100).toFixed(2)}%"></i></span></div>`; }).join('')).map(x => `<div class="pair">${x}</div>`).join(''));

  // 3: how far the links go: the audiences next door, nearest first
  if (any) {
    const H = [[], [], [], [], [], []]; here.forEach(a => { const h = S.sp.hop[a.n]; H[h === 99 ? 5 : Math.min(h, 4)].push(a); });
    const top = Math.max(1, ...H.map(x => x.length)), close = x => [...x].sort((a, b) => S.sp.rank[b.n] - S.sp.rank[a.n]).slice(0, 5).map(a => a.name).join(', ');
    card('Reach', 'artists, by steps of shared fans', H.map((x, i) => i === 5 && !x.length ? '' : row(i ? REACHES[i] : S.who === 'eric' ? 'Yours' : 'Theirs', x.length, top, x.length.toLocaleString('en'), i ? close(x) : lead(x))).join(''));
  }

  // 4: how big the artists are
  const B = FANS.map(() => []); here.forEach(a => { if (a.fans > 0) B[FANS.findIndex(f => a.fans < f[0])].push(a); }); const parts = B.map(part), big = Math.max(...parts);
  card('Artist size', `% of ${of}, by Deezer fans`, B.map((x, i) => row(FANS[i][1], parts[i], big, pct(parts[i]), lead(x))).join(''));

  const up = !open ? '' : `<button type="button" class="up" data-up>All ${S.sub >= 0 && S.sub !== PICKED && S.focus !== V ? esc(map.mains[S.focus].name) : 'genres'}</button><h2>${esc(S.sub >= 0 ? nameOf(S.sub) : S.focus === V ? S.scope ? S.scope.label : '' : map.mains[S.focus].name)}</h2>`;
  const h = `<header>${up}</header><div class="cards">${cards.join('')}</div>`;
  if (barsEl._h !== h) { const f = barsEl.contains(document.activeElement); barsEl._h = h; barsEl.innerHTML = h; if (f) { const b = barsEl.querySelector('button'); if (b) b.focus({ preventScroll: true }); } }
}
// one artist: their records by fans, and how many came out when
function barRecords(row, card, cards) {
  const l = goal.blobs.map(b => ({ b, r: b.rec })), top = [...l].sort((p, q) => q.r.fans - p.r.fans), most = top.length ? top[0].r.fans : 1, by = new Map(); l.forEach(x => { const y = Math.floor(x.r.at / 5) * 5; by.set(y, [...(by.get(y) || []), x.b.lead.name]); });
  card('Records', 'fans on Deezer, press one to play it', top.length ? top.slice(0, 14).map(x => row(x.b.lead.name, x.r.fans, most, short(x.r.fans), `${Math.floor(x.r.at)}${x.b.what ? ', ' + x.b.what : ''}`, goal.blobs.indexOf(x.b))).join('') : '<p>Nothing of theirs in here.</p>');
  const ys = [...by.keys()].sort((p, q) => p - q), hi = Math.max(1, ...[...by.values()].map(v => v.length)); if (ys.length) { const rows = []; for (let y = ys[0]; y <= ys[ys.length - 1]; y += 5) { const v = by.get(y) || []; rows.push(row(`${y} to ${y + 4}`, v.length, hi, String(v.length), v.slice(0, 5).join(', '))); } card('Over time', 'records', rows.join('')); }
  const h = `<header><button type="button" class="up" data-up>${esc(nameOf(S.sub))}</button><h2>${esc(A[S.art].name)}</h2></header><div class="cards">${cards.join('')}</div>`; if (barsEl._h !== h) { barsEl._h = h; barsEl.innerHTML = h; }
}
function setBars(on) {
  if (S.bars === on) return; S.bars = on; hideTip(); document.body.classList.toggle('bars', on); barsEl.hidden = !on;
  document.querySelectorAll('#view button').forEach(b => { b.classList.toggle('on', !!+b.dataset.b === on); b.setAttribute('aria-pressed', !!+b.dataset.b === on); });
  paintBars();
}
$('#view').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setBars(!!+b.dataset.b); });
barsEl.addEventListener('click', e => {
  if (e.target.closest('[data-up]')) { goUp(); return; }
  const b = e.target.closest('[data-go]'), g = b && +b.dataset.go; if (b) S.art >= 0 ? openBlob(goal.blobs[g]) : S.focus < 0 ? setFocus(g) : S.sub < 0 ? setSub(g) : setArt(g);
});
function barTip(e) {
  const b = e.target.closest('[data-i]'); if (!b) { tip.hidden = true; return; } const x = barTips[b.dataset.i], r = b.getBoundingClientRect();
  tip.innerHTML = `<b>${esc(x.label)}: ${x.says}</b>${x.names ? `<span>${esc(x.names)}</span>` : ''}`; tip.hidden = false;
  tip.style.transform = `translate(${Math.min(innerWidth - tip.offsetWidth - 8, e.clientX ? e.clientX + 14 : r.left + 90)}px,${r.bottom + tip.offsetHeight + 10 > innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6}px)`;
}
barsEl.addEventListener('pointermove', barTip); barsEl.addEventListener('focusin', barTip); barsEl.addEventListener('pointerleave', hideTip); barsEl.addEventListener('focusout', hideTip);

/* ── the side ── */
function paintSide() {
  const you = S.who === 'eric', p = S.person, k = p.artists.length + p.via.length;
  $('#who').innerHTML = PEOPLE.map(x => `<button type="button" data-w="${x.id}" class="${x.id === S.who ? 'on' : ''}">${x.name}</button>`).join('') + `<button type="button" data-w="new" class="${S.who === 'new' ? 'on' : ''}">New person</button><button type="button" data-w="blank" class="${S.who === 'blank' ? 'on' : ''}">Blank</button>`;
  const me = PEOPLE.find(x => x.id === S.who), c = `${k} artist${k === 1 ? '' : 's'}`;
  $('#user b').textContent = me ? (me.at ? '@' + me.at : me.name) : S.who === 'new' ? 'Made-up person' : k ? 'Custom person' : 'Nobody yet';
  paintFrom();
  const lib = LIB[S.who], src = FROM.filter(([k]) => on.has(k) && countOf(k)[0]).map(x => x[1]);
  $('#user span').textContent = S.who === 'eric' ? (src.length ? c : 'Popularity only')
    : lib && !lib.plays ? `${lib.songs} liked songs on ${lib.source}`
    : lib ? `${lib.plays.toLocaleString('en')} plays on Apple Music` : S.who === 'thomas' ? `${c} from their Apple Music` : S.who === 'new' ? `${c}, picked at random` : S.who === 'blank' ? 'Popularity only' : `${c}, a made-up profile`;
  paintArts(); paintPicksBy();
  document.querySelector('.feed[data-m="mine"] b').textContent = you ? 'Your history' : 'Their history'; $('#show button[data-o="1"]').textContent = you ? 'Only yours' : 'Only theirs';
}
/* their artists: one a line, most played first, eight in view and the rest by scrolling (Eric
   12-29: no heading). With a genre or a sub-genre open, only the ones in it. */
const MANY = 120;
function paintArts() {
  const p = S.person, el = $('#arts'), l = p.artists.filter(x => S.art >= 0 ? x.a.albums.some(a => goal.body[a.n] === S.sub) : inNow(x.a.albums[0]));
  const h = l.slice(0, MANY).map(x => `<button type="button" data-n="${x.a.n}" class="${x.a.n === S.art ? 'on' : ''}">${esc(x.a.name)}</button>`).join('') + (S.focus < 0 && l.length < MANY ? p.via.map(x => `<span class="off" title="Not on the map">${esc(x.name)}</span>`).join('') : '');
  if (el._h !== h) { el._h = h; el.innerHTML = h; el.scrollTop = 0; } el.hidden = !h; fadeArts();
}
$('#arts').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setArt(+b.dataset.n === S.art ? -1 : +b.dataset.n); });
function fadeArts() { const el = $('#arts'); el.classList.toggle('l', el.scrollTop > 2); el.classList.toggle('r', el.scrollTop + el.clientHeight < el.scrollHeight - 2); }      // more above / below: that end fades
$('#arts').addEventListener('scroll', fadeArts, { passive: true });
function choose(id) {
  S.who = id; S.from = null; $('#note').textContent = '';
  if (id === 'blank') S.person = { artists: [], via: [] };
  else if (id === 'new') { S.born = S.seed = Math.floor(Math.random() * 1e9); S.person = { artists: K.invent(S.seed).map((a, i) => ({ a, w: K.weight(i) })), via: [] }; }
  else if (FROMS[id]) { FROM = FROMS[id]; on = ONS[id]; if (id === 'eric') base = known(id); S.person = yours(); }
  else S.person = known(id);
  S.name = (PEOPLE.find(x => x.id === id) || {}).name || '';
  paintSide(); run(false); placeMissing(); if (S.focus < 0) goHome();
}
/* GENRE and VIBE on the left (Eric 12-29) = the phone's own picker: a word here deals it there,
   and a choice made there lights up here. What's inside a word shows once it's chosen. The
   lit word again closes it; a name pressed on the map only opens that ball, the list stays. */
const INSIDE = { Genre: w => Object.keys(window.SD_GENRE_LISTS || {}).map(k => k.split('|')).filter(k => k[0] === w && k[1].toLowerCase() !== w.toLowerCase()).map(k => k[1]), Vibe: w => Object.keys(VIBE).map(k => k.split('|')).filter(k => k[0] === w && k[1]).map(k => k[1]) };
function chosen() {
  if (S.pick) return S.pick;
  if (S.focus < 0 || S.focus === V) return { tab: '', w: '', sub: '' };
  return { tab: 'Genre', w: map.mains[S.focus].name, sub: S.sub >= 0 && S.sub < NS ? map.subs[S.sub].name : '' };
}
function choosePick(p) {
  const d = deckApi(); if (d && d.pick) d.pick(p); else setPick(p);
  if (!p && S.focus >= 0) setFocus(-1);
}
function pickWord(e) {
  const b = e.target.closest('button'); if (!b) return;
  const tab = b.closest('#vibe') ? 'Vibe' : 'Genre', w = b.dataset.w, sub = b.dataset.s || '', at = chosen(), same = at.tab === tab && at.w === w;
  if (!w || (same && !at.sub && b.dataset.s === undefined)) choosePick(null);
  else if (same && at.sub === sub && S.pick && !S.from) viewPick();
  else choosePick({ tab, w, sub });
}
$('#genre').addEventListener('click', pickWord); $('#vibe').addEventListener('click', pickWord);
function paintGenre() {
  const at = chosen(), on = x => x ? 'on' : '', word = (tab, w, more, cls) => {
    const lit = at.tab === tab && at.w === w, l = lit ? INSIDE[tab](w) : [];
    return `<button type="button" data-w="${esc(w)}" class="${on(lit)}${cls || ''}" aria-expanded="${lit}">${esc(w)}${more || ''}</button>` + (l.length ? `<div class="in">${['', ...l].map(x => `<button type="button" data-w="${esc(w)}" data-s="${esc(x)}" class="${on(at.sub === x)}">${esc(x || 'All')}</button>`).join('')}</div>` : '');
  };
  const o = map.mains.map((m, i) => i).sort((a, b) => share ? share[b] - share[a] : map.mains[b].n - map.mains[a].n);
  const put = (el, h) => { if (el._h !== h) { const f = el.contains(document.activeElement) && document.activeElement.dataset; el._h = h; el.innerHTML = h; if (f) { const b = [...el.querySelectorAll('button')].find(x => x.dataset.w === f.w && x.dataset.s === f.s); if (b) b.focus({ preventScroll: true }); } } };
  put($('#genre'), `<button type="button" data-w="" class="${on(!at.tab)}">All</button>` + o.map(i => word('Genre', map.mains[i].name, share && share[i] >= .005 ? `<sup>${Math.round(share[i] * 100)}%</sup>` : '', share && !share[i] ? ' none' : '')).join(''));
  put($('#vibe'), Object.keys(VIBE).filter(k => k.endsWith('|')).map(k => word('Vibe', k.slice(0, -1))).join(''));
}
$('#who').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(b.dataset.w); });
$('#colour').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.colour = +b.dataset.c; U.uPop.value = S.colour; $('#ramp').hidden = !S.colour; document.querySelectorAll('#colour button').forEach(x => x.classList.toggle('on', x === b)); });
$('#again').addEventListener('click', () => { S.seed = Math.floor(Math.random() * 1e9); run(false); });

/* ── Spotify's own files (or any export the app's Import page reads): read here, sent nowhere ── */
$('#up').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async e => {
  const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  const note = $('#note'); note.textContent = 'Reading…';
  if (!window.sdImportRead) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'import.js?v=13'; s.onload = ok; s.onerror = ok; document.head.append(s); });
  const W = new Map(), hit = (nm, w) => { if (nm) W.set(nm, (W.get(nm) || 0) + w); };
  for (const f of files) {
    const got = window.sdImportRead ? window.sdImportRead(f.name, await f.text()) : null; if (!got) continue;
    // plays come sorted, most first, so an early row counts for more
    [...got.albums, ...got.tracks].forEach((x, i) => hit(x.artist, 1 / (i + 12)));
    got.artists.forEach(nm => hit(nm, .02));
  }
  const top = [...W].sort((x, y) => y[1] - x[1]).slice(0, 60);
  if (!top.length) { note.textContent = 'No artists in there. From Spotify’s download, use YourLibrary.json or the StreamingHistory files.'; return; }
  const p = { artists: [], via: [] }, max = top[0][1];
  top.forEach(([nm, w]) => { const a = K.find(nm); if (a) { if (!p.artists.some(x => x.a === a)) p.artists.push({ a, w: w / max }); } else p.via.push({ name: nm, near: [], w: w / max }); });
  S.who = 'eric'; FROM = FROMS.eric; on = ONS.eric; base = p; base.file = true; on.add('spotify'); S.person = yours(); S.name = 'Eric';
  note.textContent = `Your top ${top.length} artists of ${W.size}. The file stayed in this browser.`;
  paintSide(); run(false); placeMissing();
});

/* ── frame ── */
function size() {
  const r = canvas.getBoundingClientRect(); stage.w = r.width; stage.h = r.height;
  gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(r.width, r.height, false);
  cam.aspect = r.width / r.height; cam.updateProjectionMatrix();
  U.uPx.value = gl.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360));
}
// the phone is always laid out at 380 x 740, scaled to the room above the album's facts (never under .56);
// the map's middle moves over so the bubbles sit beside it, not under it
function fitDeck() {
  const s = Math.max(.1, Math.min(1, (stage.h - 32) / 740, Math.max(.56, (stage.h - infoRoom().h - 34) / 740))), d = $('#deck'); d.style.width = 380 * s + 'px'; d.style.height = 740 * s + 'px'; $('#swipe').style.transform = `scale(${s})`;
  document.body.style.setProperty('--deck', Math.max(d.offsetWidth, d.offsetWidth && infoRoom().w) + 'px');
  placeDeck(); dodge = dodgeTo(); lookPast();
}
/* MOVING THE PHONE (Eric 12-28: "drag the mobile player … from the top middle area"): #grip.
   spot = where it was left, as 0-1 of the room there is, so a resize keeps it on screen (null =
   its own place on the right). It stays right of the side column and can hang over the bottom row, its
   top always in reach. When it's let go the map eases over to the roomier side (dodge). */
const SPOT = 'sdbeta:sd-map-phone-2'; let dodge = 0;
let spot = (() => { try { const p = JSON.parse(localStorage.getItem(SPOT)); return p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? p : null; } catch (e) { return null; } })();
const room = () => { const x0 = innerWidth - stage.w + 8; return { x0, y0: 8, w: Math.max(1, innerWidth - 8 - deck.offsetWidth - x0), h: Math.max(1, innerHeight - 88) }; };
function placeDeck() {
  const st = deck.style; if (!spot) { st.left = st.top = st.right = st.transform = ''; placeInfo(); return; }
  const r = room(); st.right = 'auto'; st.transform = 'none'; st.left = r.x0 + spot.x * r.w + 'px'; st.top = r.y0 + spot.y * r.h + 'px'; placeInfo();
}
function dodgeTo() {
  if (!deck.offsetWidth) return 0; const w = spot ? deck.offsetWidth : Math.max(deck.offsetWidth, infoRoom().w);      // in its own place, the facts under it count too
  const l = spot ? deck.getBoundingClientRect().left - (innerWidth - stage.w) : stage.w - 20 - w, r = stage.w - l - w, most = (w + 20) / 2;
  return Math.max(-most, Math.min(most, l >= r ? (stage.w - l) / 2 : (r - stage.w) / 2));
}
function lookPast() { if (deck.offsetWidth) cam.setViewOffset(stage.w, stage.h, dodge, 0, stage.w, stage.h); else cam.clearViewOffset(); }
function settle() {
  const a = dodge, b = dodgeTo(), t0 = performance.now(), me = settle.n = (settle.n || 0) + 1;
  (function go(t) { if (me !== settle.n) return; const k = still ? 1 : Math.min(1, Math.max(0, t - t0) / 600); dodge = a + (b - a) * (1 - (1 - k) ** 3); lookPast(); if (k < 1) requestAnimationFrame(go); })(t0);
}
{
  const g = $('#grip'); let from = null;
  g.addEventListener('pointerdown', e => { if (e.button) return; const b = deck.getBoundingClientRect(); from = { x: e.clientX - b.left, y: e.clientY - b.top, sx: e.clientX, sy: e.clientY, on: false }; g.setPointerCapture(e.pointerId); e.preventDefault(); });
  g.addEventListener('pointermove', e => {
    if (!from) return;
    if (!from.on) { if (Math.hypot(e.clientX - from.sx, e.clientY - from.sy) < 4) return; from.on = true; deck.classList.add('is-held'); hideTip(); }
    const r = room(), f = v => Math.max(0, Math.min(1, v)); spot = { x: f((e.clientX - from.x - r.x0) / r.w), y: f((e.clientY - from.y - r.y0) / r.h) }; placeDeck();
  });
  const drop = () => { if (!from) return; const moved = from.on; from = null; deck.classList.remove('is-held'); if (moved) { keep(); settle(); } };
  const keep = () => { try { spot ? localStorage.setItem(SPOT, JSON.stringify(spot)) : localStorage.removeItem(SPOT); } catch (e) {} };
  g.addEventListener('pointerup', drop); g.addEventListener('pointercancel', drop);
  g.addEventListener('dblclick', () => { spot = null; keep(); placeDeck(); settle(); });
}
/* THE BOTTOM ROW, lowered (Eric 12-29: "lower it or minimize it"): pull #dockgrip, or press it (or
   the row's name) to fold it to one line. dockH = its height now; folded = where it's left. */
const DOCK = 'sdbeta:sd-map-dock', FULL = 114, LOW = 38; let dockH = FULL;
const dockTo = h => { dockH = h; document.documentElement.style.setProperty('--dock', h + 'px'); feeds.classList.toggle('low', h < FULL - 30); size(); fitDeck(); };
function fold(low) {
  const a = dockH, b = low ? LOW : FULL, t0 = performance.now(), me = fold.n = (fold.n || 0) + 1;
  try { localStorage.setItem(DOCK, low ? '1' : ''); } catch (e) {} $('#dockgrip').setAttribute('aria-expanded', String(!low));
  (function go(t) { if (me !== fold.n) return; const k = still ? 1 : Math.min(1, Math.max(0, t - t0) / 260); dockTo(a + (b - a) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(go); })(t0);
}
{
  const g = $('#dockgrip'); let from = null;
  g.addEventListener('pointerdown', e => { if (e.button) return; from = { y: e.clientY, h: dockH, on: false }; fold.n = (fold.n || 0) + 1; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', e => { if (!from) return; const d = from.y - e.clientY; if (!from.on && Math.abs(d) < 4) return; from.on = true; hideTip(); dockTo(Math.max(LOW, Math.min(FULL, from.h + d))); });
  g.addEventListener('pointerup', () => { if (!from) return; const f = from; from = null; g.dataset.drag = f.on ? '1' : ''; if (f.on) fold(Math.abs(dockH - f.h) < 12 ? f.h < FULL - 30 : dockH < f.h); });
  g.addEventListener('pointercancel', () => { from = null; fold(dockH < FULL - 30); });
  g.addEventListener('click', () => { if (g.dataset.drag) { g.dataset.drag = ''; return; } fold(dockH > FULL - 30); });
  feeds.addEventListener('click', e => { if (e.target.closest('.fh b')) fold(dockH > FULL - 30); });
  try { if (localStorage.getItem(DOCK)) { g.setAttribute('aria-expanded', 'false'); dockTo(LOW); } } catch (e) {}
}
addEventListener('resize', () => { size(); fitDeck(); }); size(); fitDeck();
let prev = performance.now();
function frame(ms) {
  const dt = Math.min(.05, (ms - prev) / 1000); prev = ms; clock += dt;
  if (!still) U.uT.value = clock - t0;
  if (fly) { fly.t = Math.min(1, fly.t + dt / 1.1); const e = 1 - Math.pow(1 - fly.t, 3); orbit.target.lerpVectors(fly.a0, fly.a1, e); cam.position.lerpVectors(fly.c0, fly.c1, e); if (fly.t === 1) fly = null; }
  if (morph !== morphTo || shift < 1) {
    if (shift < 1) { shift = Math.min(1, shift + dt / 1.5); reshape(); }
    if (morph !== morphTo) morph = morphTo ? Math.min(1, morph + dt / 2.2) : Math.max(0, morph - dt / 2.2);
    place(); moved();
  }
  U.uGenre.value = morph;
  if (S.scope && stepNo >= 0 && stepNo < stage2.length - 1 && U.uT.value >= STEPS * (stepNo + 1)) { stepNo++; if (stepNo < stage2.length - 1) lightStep(stepNo); }
  if (S.scope) { const k = stepNo; if (paintHow.k !== k || paintHow.el !== $('#how').lastChild) { paintHow.k = k; paintHow.el = $('#how').lastChild; document.querySelectorAll('#how p:not(.got)').forEach((p, i) => p.classList.toggle('on', i <= k)); } }
  drawMini();
  orbit.autoRotateSpeed = S.path ? .3 : S.time ? .3 * Math.cos(clock * .14) : S.focus < 0 ? .45 : .6 * Math.cos(clock * .14);   // one genre sways, so dark stays left and bright right; drag to go round it
  if (skin && goal.blobs) { skin.material.uniforms.uD.value = cam.position.distanceTo(orbit.target); skin.material.uniforms.uR.value = goal.c[3]; }
  axisLines.material.opacity = !goal.axes ? 0 : (S.time ? .75 : .38) * Math.max(0, shift * 2.5 - 1.5);
  farLines.material.opacity = axisLines.material.opacity * (S.time ? .55 : 1.1); yearLines.material.opacity = axisLines.material.opacity * .28;
  if (skin) skin.material.uniforms.uA.value = !goal.blobs ? 0 : Math.max(0, shift * 2.5 - 1.5) * Math.max(0, morph * 4 - 3) * (S.time && S.art < 0 ? 1.5 : 1);
  U.uFloor.value = .3 + .16 * morph;
  rings.children.forEach((l, i) => { const m = shape.m[i]; l.position.set(m[0], m[1], m[2]); l.scale.setScalar(m[3]); l.visible = S.focus < 0 && !S.time; l.quaternion.copy(cam.quaternion); l.material.opacity = Math.max(0, morph * 4 - 3) * Math.max(.25, Math.min(1, 1.9 - cam.position.distanceTo(l.position) * .42)); }); rings.visible = morph > .75;
  pickEls.forEach(p => p.p.set(...p.a.p));
  orbit.update(dt); cam.updateMatrixWorld();
  const done = landed();
  const end = Math.max(0, Math.min(SHOW, done)), tail = Math.max(0, done - 7);   // only the last few jumps, gone once it's dealt
  walk.visible = !S.only && !S.path && S.focus < 0 && now < 0;
  walk.geometry.setDrawRange(tail, Math.max(0, end - tail));
  if (S.path) { const D = pickEls.map(p => cam.position.distanceTo(p.p)); dNear = Math.min(...D); dFar = Math.max(...D); }
  pickEls.forEach(p => {
    const big = !S.only && p.i === now, nx = !S.only && p.i === nextUp, on = (p.i < done || big || nx) && !(S.path && gone.has(p.i)), [x, y, z] = project(p.p); p.z = z;
    if (!on || z > 1 || x < -30 || y < -30 || x > stage.w + 30 || y > stage.h + 30) { p.el.style.display = 'none'; p.box = null; return; }
    p.s = Math.min(1, p.s + dt / .28);
    const d = cam.position.distanceTo(p.p), near = S.path ? nearness(p.p) : 1, w = (S.path ? 15 + 17 * near : Math.max(15, Math.min(76, (S.group ? 52 : 46) / d))) * (still ? 1 : 1 + .5 * Math.sin(p.s * Math.PI) * (1 - p.s)) * (big ? 1 : p.i === hot ? S.path ? 1.9 : 1.35 : 1), q = p.w = (p.w || 0) + ((big ? Math.max(62, w * 1.9) : nx ? S.path ? Math.max(24, w * 1.15) : Math.max(38, w * 1.3) : w) - (p.w || w)) * (p.w ? Math.min(1, dt * 9) : 1) + (p.w ? 0 : w);
    p.el.style.display = ''; p.el.style.width = p.el.style.height = q + 'px';
    p.el.style.transform = `translate(${x - q / 2}px,${y - q / 2}px)`; p.el.style.zIndex = big ? 10001 : nx ? 10000 : p.i === hot ? 9999 : Math.round((1 - z) * 9000);
    if (S.path) { p.el.style.filter = big || p.i === hot ? '' : `brightness(${Math.max(nx ? .75 : 0, .2 + .8 * near).toFixed(3)})`; if (!big && p.i !== hot) p.el.style.zIndex = Math.round(near * 9000) + 1; }      // faded toward the dark but solid, so what's in front hides what's behind
    p.box = [x - q / 2, y - q / 2, q, q];
  });
  document.querySelectorAll('.feed.on li.wait').forEach(l => { if (+l.dataset.i < done) l.classList.remove('wait'); });
  if (S.path) setWhy(); drawTrail(); placeNames();
  if (!S.bars) gl.render(scene, cam);
  requestAnimationFrame(frame);
}

base = known('eric'); S.person = yours(); paintSide(); run(false); goHome();
requestAnimationFrame(frame);
placeMissing();
window.__algo = { shape: () => ({ now: shape, base: BASE, share, APART, tie, links, goal }), shapeOf, gOf: i => mainOf(L[i]), S, K, run, choose, setFocus, setSub, setArt, setGroup, discOf, openBlob, setShow, setPick, viewPick, playFrom, moodL, moodA, rated, ratedAlb, scopeOf, because, VIBE, vibes, U, cam, orbit };
