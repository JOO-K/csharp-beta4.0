/* ============================================================
   POPULAR TURNS INTO FOR YOU (csharp-beta, Eric 12-28: "i want the popular to turn
   into for you … over time as u use it or import music").
   What Swipe has learned about you, and the albums that follow from it. One feed: each
   card is a popular pick or a for-you pick, and lean() = the share that is for you. It
   grows with what is known (0 = all popular, never past SDAlgo.MAX = 80%), so there is
   no switch: a new person sees Popular, an import moves it at once.
     learned from  your drafts (hearts, ratings, reviews, Listened, Listen later, liked
                   songs, artist hearts; an import writes the same drafts), and what you
                   do in Swipe: staying STAY seconds on an album counts a little, a
                   rating under 2.5 or flicking past an artist twice keeps them out.
     picks         SDAlgo.taste (algo-core.js, the same rule algo.html draws) over
                   swipe-map.json (tools/build_swipe_map.py; no personal data in it).
   Everything stays on the phone: localStorage `sd-swipe-learned-v1`.
   window.SDTaste = { lean, load, ready, picks(n), stay(a), skip(a), touch, onchange }
   ============================================================ */
(function () {
  'use strict';
  const KEY = 'sd-swipe-learned-v1', REL = 'sd-swipe-related-v1', MAX = 300, LOOKUPS = 12;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const low = s => String(s || '').toLowerCase();
  let OWN = [], K = null, MAINS = [], loading = null, memo = null, touchT = 0;

  /* → { arts: Map(artist → { name, id, w }), out: Set(artists to leave out), have: Set("artist|album"), known } */
  function you() {
    if (memo) return memo;
    const arts = new Map(), out = new Set(), have = new Set(); let known = 0;
    const add = (name, id, w) => { if (!name) return; const k = low(name), o = arts.get(k) || { name, id: 0, w: 0 }; o.w += w; o.id = o.id || id || 0; arts.set(k, o); };
    let D = {}; try { D = logDrafts() || {}; } catch (e) {}
    let byAlbum = null;                                   // a song's draft names its album, not its artist
    const artistOf = al => { if (!byAlbum) byAlbum = new Map((window.ARCHIVE || []).map(a => [low(a.album), a])); return byAlbum.get(low(al)); };
    for (const key in D) {
      const d = D[key], p = key.split('::');
      if (d.seed && d.seed !== window.ACTIVE_PERSONA) continue;              // Eric's shelf is only Eric's
      if (p[0] === 'album') {
        const w = Math.max(d.fav ? 1 : 0, d.rating >= 2.5 ? .35 + .65 * (d.rating - 2.5) / 2.5 : 0, (d.text || '').trim() && !d.rating ? .35 : 0, d.listened && !d.rating ? .35 : 0, d.later && !d.rating ? .25 : 0);
        have.add(low(p[2] + '|' + p[1]));
        if (w) { known += w; add(p[2], d.snap && d.snap.artistId, w); }
        else if (d.rating > 0) { known += .35; out.add(low(p[2])); }
      } else if (p[0] === 'artist' && d.fav) { known += 1; add(p[1], 0, 1); }
      else if (p[0] === 'song' && d.fav) { const a = artistOf(p[2]); known += .5; if (a) add(a.artist, a.artistId, .5); }
    }
    // what you play elsewhere (swipe-own.json: Eric's YouTube): an artist counts once, by how much
    OWN.forEach(([n, id, w]) => { if (!arts.has(low(n))) known += .35; add(n, id, w); });
    const L = get(KEY, {});
    for (const k in L) {
      const o = L[k], w = Math.min(1, o.s * .2);
      if (w) { known += w; add(o.n, o.id, w); }
      if (o.k >= 2 && !o.s && !arts.has(k)) out.add(k);
    }
    out.forEach(k => { const a = arts.get(k); if (a && a.w >= 1) out.delete(k); else arts.delete(k); });      // one bad album by someone you love isn't a no
    return (memo = { arts, out, have, known });
  }

  function learn(a, f) {
    if (!a || !a.artist) return;
    const L = get(KEY, {}), k = low(a.artist), o = L[k] || { n: a.artist, id: a.artistId || 0, s: 0, k: 0 };
    o[f] = Math.min(9, o[f] + 1); o.at = Date.now(); L[k] = o;
    const ks = Object.keys(L); if (ks.length > MAX) ks.sort((x, y) => L[x].at - L[y].at).slice(0, ks.length - MAX).forEach(x => { delete L[x]; });
    put(KEY, L); touch();
  }
  function touch() { memo = null; clearTimeout(touchT); touchT = setTimeout(() => { memo = null; if (T.onchange) T.onchange(); }, 900); }

  function load() {
    return loading || (loading = fetch('swipe-map.json?v=4').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(async m => {
        if (window.ACTIVE_PERSONA === 'eric') try { const o = (await (await fetch('swipe-own.json?v=2')).json())[window.ACTIVE_PERSONA]; if (o) { OWN = SDAlgo.watched(o.artists.map(r => [r, r[2], r[3]])).map(([r, w]) => [r[0], r[1], w]); memo = null; } } catch (e) {}
        MAINS = m.mains; K = SDAlgo.create({ ...m, groups: [] }); return related(); }).then(() => true).catch(() => { loading = null; return false; }));
  }
  // artists of yours who aren't on the map: who Deezer says their fans also like, asked once and kept
  function offMap() { return [...you().arts.values()].filter(x => x.id && !K.byId.get(x.id) && !K.find(x.name)).sort((x, y) => y.w - x.w); }
  async function related() {
    if (typeof dz !== 'function') return;
    const R = get(REL, {}), ask = offMap().filter(x => !R[x.id]).slice(0, LOOKUPS); if (!ask.length) return;
    const wait = new Promise(r => setTimeout(r, 2500));
    await Promise.race([wait, Promise.all(ask.map(x => dz('artist/' + x.id + '/related?limit=20').then(r => { const l = ((r && r.data) || []).map(y => y.id); if (l.length) { R[x.id] = l; put(REL, R); } }).catch(() => {})))]);
  }
  function person() {
    const R = get(REL, {}), artists = [], via = [], seen = new Set();
    you().arts.forEach(x => {
      const a = K.byId.get(x.id) || K.find(x.name);
      if (a) { if (!seen.has(a)) { seen.add(a); artists.push({ a, w: x.w * SDAlgo.tilt(window.ACTIVE_PERSONA, MAINS[a.sub]) }); } return; }
      const near = (R[x.id] || []).map(i => K.byId.get(i)).filter(Boolean); if (near.length) via.push({ name: x.name, near, w: x.w });
    });
    return { artists, via };
  }
  // n albums for you, as the rows adoptGenre (doomscroll.js) takes; not what you've already logged or just seen
  function picks(n) {
    if (!K) return [];
    const Y = you(), p = person(); if (!p.artists.length && !p.via.length) return [];
    const F = window.sdFresh, not = al => Y.out.has(low(al.artist.name)) || Y.have.has(low(al.artist.name + '|' + al.title)) || (F && F.ago({ artist: al.artist.name, album: al.title }) < 72);
    return K.taste(p, Math.floor(Math.random() * 1e9), n, SDAlgo.MIX, null, not, true)
      .map(({ a }) => ({ t: a.title, id: a.id, img: `https://cdn-images.dzcdn.net/images/cover/${a.img}/1000x1000-000000-80-0-0.jpg`, a: a.artist.name, aid: a.artist.id, gid: a.genre > 0 ? a.genre : 0, y: a.year }));
  }
  const T = window.SDTaste = { lean: () => SDAlgo.lean(you().known), known: () => you().known, load, ready: () => !!K, picks, touch, stay: a => learn(a, 's'), skip: a => learn(a, 'k'), onchange: null };
  // fetched quietly once the app has settled, and only for someone it would change anything for
  window.addEventListener('load', () => setTimeout(() => { if (!window.SD_MAP && T.lean() > 0) load(); }, 300));
})();
