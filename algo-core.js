/* ============================================================
   HOW SWIPE PICKS, the rules only (no drawing; algo.js draws, algo.html hosts).
   Runs in node too, so the numbers can be checked without a browser.

   TWO RULES, on the same albums (algo-map.json, tools/build_algo_map.py):
   · today()   what doomscroll.js does now. listFor('foryou'): every album gets
               random^(1 / log10(popularity + 10)), the genres picked in
               onboarding are dealt in turn, one lane each, then everything
               else; extendWith(): Deezer's chart is mixed in, every other card.
               It never looks at WHICH artists you play.
               Differences from the app, on purpose: popularity here is Deezer's
               real fan count (in the app a Deezer album's review count is made
               up from its title), and a person's onboarding genres are taken to
               be the three most common genres of their artists.
   · taste()   the proposal. Your artists are the source; listening "flows" out
               along Deezer's fans-also-like links (a random walk that keeps
               restarting at your artists = personalised PageRank), so an artist
               many of yours lead to scores high. Then
                 score  = (1 - mix) * popularity + mix * taste     (both ranks, 0-1)
                 chance = e^(LEAN * score), same random draw as Swipe's.
               One album per artist, never three in a row from one part of the
               map, artists you already play held to one card in OWN_EVERY.
   · feed()    the two woven together, and what Swipe now deals (swipe-taste.js,
               doomscroll.js): the more is known about you, the more of it is taste().
   ============================================================ */
(function (root) {
  const LEAN = 16, LEAN_YOU = 30, OWN_EVERY = 5, BACK = .15, ROUNDS = 24;
  /* POPULAR TURNS INTO FOR YOU (12-28): the share of the feed picked for you, from how much is
     known (a heart 1, Listened .35, …). 1 heart 6%, 5 hearts 27%, 20 hearts 65%, an import 80%. */
  const MAX = .8, KNOWN = 12, MIX = .85, CLOSE = .92, lean = known => known > 0 ? MAX * (1 - Math.exp(-known / KNOWN)) : 0;
  /* A for-you card only comes from the CLOSE artists (nearest 8% to your taste) and leans harder
     (LEAN_YOU): the popular cards already bring the big names, and without this five EDM
     hearts still dealt Lenny Kravitz (only 22% of picks were really near). */
  /* What somebody told us their lists leave out. Eric (12-28): "take a bit more hiphop out and add
     more electronic, thats what ive been listening to for last 4 years but i listen on youtube".
     His artists stay as they are; those in these genres count for more or less. */
  const TILT = { eric: { 'Electronic': 1.4, 'Hip-Hop': .65 } }, tilt = (who, genre) => (TILT[who] || {})[genre] || 1;
  // l1 = popular picks, l2 = for you; share s of the second, evenly spread
  function weave(l1, l2, s, n = Infinity) {
    const out = [], a = l1.slice(), b = l2.slice(); let d = .5;
    while (out.length < n && (a.length || b.length)) { d += s; if (d >= 1) { d -= 1; if (b.length) { out.push(b.shift()); continue; } } if (a.length) out.push(a.shift()); else if (s <= 0 || !b.length) break; }
    return out;
  }

  function mulberry(seed) {
    let a = seed >>> 0;
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  // 0..1 by rank, ties share
  function ranks(v) {
    const o = Array.from(v.keys()).sort((a, b) => v[a] - v[b]), r = new Float32Array(v.length);
    for (let i = 0; i < o.length;) { let j = i; while (j < o.length && v[o[j]] === v[o[i]]) j++; for (let k = i; k < j; k++) r[o[k]] = (j - 1) / (o.length - 1); i = j; }
    return r;
  }

  function create(map) {
    const A = map.artists.map((a, n) => ({ n, id: a[0], name: a[1], fans: a[2], group: a[3], sub: a[4], guess: a[5], albums: [] }));
    const L = map.albums.map((r, n) => ({ n, artist: A[r[0]], title: r[1], id: r[2], fans: r[3], genre: r[4], year: r[5], img: r[6], p: [r[7], r[8], r[9]], color: r[10] }));
    L.forEach(al => al.artist.albums.push(al));
    // links both ways: "fans of A like B" also places A next to B
    const near = A.map(() => new Set());
    map.links.forEach((l, i) => l.forEach(j => { near[i].add(j); near[j].add(i); }));
    const N = near.map(s => [...s]);
    // one way only, strongest first: OUT[A] = who fans of A also like (nobody for the few linked by radio)
    const byRadio = new Set(map.radio || []), OUT = map.links.map((l, i) => byRadio.has(i) ? [] : l);
    const byId = new Map(A.map(a => [a.id, a]));
    const key = s => String(s).normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]/gu, '') || String(s).toLowerCase();
    const byName = new Map(); [...A].sort((a, b) => a.fans - b.fans).forEach(a => byName.set(key(a.name), a));
    const pop = ranks(Float64Array.from(L, a => a.fans));
    const popA = ranks(Float64Array.from(A, a => a.fans));

    /* person = { artists: [{ a, w }], via: [{ name, near: [artist], w }] }
       via = an artist who isn't on the map: their weight goes to the ones they link to. */
    function sources(person) {
      const s = new Float64Array(A.length); let sum = 0;
      const add = (n, w) => { s[n] += w; sum += w; };
      person.artists.forEach(x => add(x.a.n, x.w));
      (person.via || []).forEach(v => v.near.forEach(a => add(a.n, v.w / v.near.length)));
      if (sum) for (let i = 0; i < s.length; i++) s[i] /= sum;
      return { s, any: sum > 0 };
    }
    function spread(person) {
      const { s, any } = sources(person), hop = new Int8Array(A.length).fill(99), from = new Int32Array(A.length).fill(-1);
      if (!any) return { flow: s, rank: new Float32Array(A.length), hop, from, any };
      let v = s.slice();
      for (let r = 0; r < ROUNDS; r++) {
        const x = new Float64Array(A.length);
        for (let i = 0; i < A.length; i++) if (v[i]) { const sh = v[i] * (1 - BACK) / (N[i].length || 1); for (const j of N[i]) x[j] += sh; }
        for (let i = 0; i < A.length; i++) x[i] += BACK * s[i];
        v = x;
      }
      /* Checked by hiding each artist of the five profiles in turn and ranking them
         among everyone not listed (2026-12-28). Dividing by an artist's number of
         links made every profile worse, so the flow is used as it comes. Median place:
         kpop / hyperpop / oldies .98, thomas .93, Eric .72 (.5 = guessing): Eric's 30
         artists sit in 12 of the 21 parts of the map and only 11 link to each other. */
      const flow = v;
      // steps from the nearest of your artists, and which way back
      let q = [];
      for (let i = 0; i < A.length; i++) if (s[i] > 0) { hop[i] = 0; q.push(i); }
      q.sort((a, b) => s[b] - s[a]);
      (person.via || []).forEach(o => o.near.forEach(a => { if (!person.artists.some(x => x.a === a)) hop[a.n] = 1; }));
      while (q.length) { const nx = []; for (const i of q) for (const j of N[i]) if (hop[j] > hop[i] + 1) { hop[j] = hop[i] + 1; from[j] = i; nx.push(j); } q = nx; }
      return { flow, rank: ranks(flow), hop, from, any };
    }
    // the genres this person would have pressed in onboarding
    function genresOf(person) {
      const c = {};
      const count = (a, w) => a.albums.forEach(al => { if (al.genre > 0) c[al.genre] = (c[al.genre] || 0) + w / a.albums.length; });
      person.artists.forEach(x => count(x.a, x.w));
      (person.via || []).forEach(v => v.near.forEach(a => count(a, v.w / v.near.length)));
      return Object.keys(c).sort((x, y) => c[y] - c[x]).slice(0, 3).map(Number);
    }
    const chart = (() => { const seen = new Set(); return [...L].sort((a, b) => b.fans - a.fans).filter(a => !seen.has(a.artist.n) && seen.add(a.artist.n)).slice(0, 120); })();

    /* STARTING OUT (Eric 12-29: "it has to look and feel good when they dont have data points"):
       nothing known = records people recognise; the less known ones come in as more is.
       fame(share) = how hard the popular lane leans on fans: 1 at nothing .. 0 at the most. */
    const fame = share => Math.max(0, 1 - share / MAX) ** 1.5;
    function today(person, seed, n, f = 0) {
      const rnd = mulberry(seed), sc = L.map(a => Math.pow(rnd(), Math.exp(-f * 9 * popA[a.artist.n]) / Math.log10(a.fans + 10)));
      const by = (a, b) => sc[b.n] - sc[a.n], gs = genresOf(person), seen = new Set(), shelf = [];
      const lanes = gs.map(g => L.filter(a => a.genre === g).sort(by));
      for (let r = 0; r < n && lanes.length; r++) lanes.forEach((l, k) => { const a = l[r]; if (a && !seen.has(a)) { seen.add(a); shelf.push({ a, why: 'genre', genre: gs[k] }); } });
      if (shelf.length < n) L.filter(a => !seen.has(a)).sort(by).slice(0, n).forEach(a => shelf.push({ a, why: 'popular' }));
      const ch = chart.map(a => [rnd(), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      const out = [], have = new Set(), who = new Set(), again = a => f > 0 && (who.has(a.artist.n) || !who.add(a.artist.n));      // starting out: one record an artist
      for (let i = 0; out.length < n; i++) {
        const s = shelf[i], c = ch[i]; if (!s && !c) break;
        if (s && !have.has(s.a) && !again(s.a)) { have.add(s.a); out.push(s); }
        if (c && !have.has(c) && !again(c)) { have.add(c); out.push({ a: c, why: 'chart' }); }
      }
      return out.slice(0, n);
    }
    function taste(person, seed, n, mix, sp, not, you) {
      sp = sp || spread(person);
      const rnd = mulberry(seed), m = sp.any ? mix : 0;
      const sc = L.filter(a => !(not && not(a)) && !(you && sp.any && sp.rank[a.artist.n] < CLOSE)).map(a => {
        const s = (1 - m) * pop[a.n] + m * sp.rank[a.artist.n];
        return [Math.log(-Math.log(rnd() || 1e-12)) - (you ? LEAN_YOU : LEAN) * s, a];        // = random^(1 / e^(LEAN s)), in logs
      }).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      const out = [], used = new Set(), left = sc.slice();
      while (out.length < n && left.length) {
        const own = out.slice(-(OWN_EVERY - 1)).some(o => o.hop === 0);
        const g1 = out[out.length - 1], g2 = out[out.length - 2];
        const i = left.findIndex(a => !used.has(a.artist.n) && !(own && sp.hop[a.artist.n] === 0) &&
          !(g1 && g2 && g1.a.artist.group === a.artist.group && g2.a.artist.group === a.artist.group));
        const a = left.splice(i < 0 ? 0 : i, 1)[0];
        if (used.has(a.artist.n)) continue;
        used.add(a.artist.n);
        const hop = sp.hop[a.artist.n];
        out.push({ a, hop, why: hop === 0 ? 'yours' : hop <= 2 ? 'near' : 'popular' });
      }
      return out;
    }
    // what Swipe deals: today()'s popular picks and taste()'s, woven by how much is known
    function feed(person, seed, n, share, sp, not) {
      const mine = share > 0 ? taste(person, seed, n, MIX, sp, not, true).map(x => ({ ...x, you: true })) : [], ids = new Set(mine.map(x => x.a));
      return weave(today(person, seed, n * 2, fame(share)).filter(x => !ids.has(x.a)), mine, mine.length ? share : 0, n);
    }
    // your artist → … → this one
    /* HYPER SPECIFIC (Eric 12-29): every pick has a reason, nothing is there for being popular.
       Step 1 = fans of an artist of theirs also like it, whatever its genre. Only when those
       run out, step 2 and then 3 (fans of that artist also like...), and those must share a
       genre with the artist it all started from. Artists they already have are never dealt.
       Each pick leans on the artist of theirs used least so far, so all of them get a say. */
    const homes = A.map(a => new Set(map.subs ? [map.subs[a.sub].g] : [])); (map.subs && map.mix || []).forEach(([i, sub]) => homes[i].add(map.subs[sub].g));
    const kin = (a, b) => { for (const g of homes[a]) if (homes[b].has(g)) return true; return false; };
    function specific(person, seed, n, not, reach = 3) {
      const rnd = mulberry(seed), have = new Set(person.artists.map(x => x.a.n)), taken = new Set(have), used = new Map(), out = [];
      const src = person.artists.map(x => ({ a: x.a, w: x.w, l: OUT[x.a.n] })).concat((person.via || []).map(v => ({ a: { name: v.name, n: -1, albums: [] }, w: v.w, l: v.near.map(a => a.n) }))).filter(s => s.l.length && s.w > 0);
      const top = Math.max(1e-9, ...src.map(s => s.w)), pull = s => Math.sqrt(s.w / top), near = r => 1 - r / 26, album = i => { const l = A[i].albums.filter(a => !(not && not(a))).sort((a, b) => b.fans - a.fans); return l[Math.floor(rnd() * rnd() * l.length)]; };
      let edge = new Map();                                                    // artist -> the ways there: [{ s, chain, v }]
      src.forEach(s => s.l.forEach((j, r) => { if (!have.has(j)) edge.set(j, [...(edge.get(j) || []), { s, chain: [], v: pull(s) * near(r) }]); }));
      for (let step = 1; step <= reach && out.length < n; step++) {
        const pool = [...edge].filter(([j]) => !taken.has(j)).map(([j, ways]) => ({ j, ways, luck: .15 + 1.7 * rnd() }));
        while (out.length < n && pool.length) {
          const last = out[out.length - 1]; let best = -1, at = -1;
          pool.forEach((p, k) => { const v = p.luck * p.ways.reduce((t, w) => t + w.v / (1 + (used.get(w.s) || 0)), 0) * (last && last.a.artist.group === A[p.j].group ? .6 : 1); if (v > best) { best = v; at = k; } });
          const p = pool.splice(at, 1)[0], a = album(p.j); taken.add(p.j); if (!a) continue;
          const ways = p.ways.sort((x, y) => y.v - x.v), show = step === 1 ? ways.slice(0, 3) : ways.slice(0, 1);
          show.forEach((w, k) => used.set(w.s, (used.get(w.s) || 0) + (k ? .5 : 1)));
          out.push({ a, you: true, why: 'specific', step, from: show.map(w => w.s.a), chain: show[0].chain.map(i => A[i]) });
        }
        const next = new Map();
        edge.forEach((ways, i) => { const w = ways.reduce((x, y) => y.v > x.v ? y : x); OUT[i].forEach((j, r) => { if (have.has(j) || edge.has(j) || taken.has(j) || w.chain.includes(i) || !(w.s.a.n < 0 ? kin(w.chain[0] ?? i, j) : kin(w.s.a.n, j))) return; next.set(j, [...(next.get(j) || []), { s: w.s, chain: [...w.chain, i], v: w.v * near(r) }]); }); });
        edge = next;
      }
      return out;
    }
    /* ONE GENRE, SUB-GENRE OR VIBE (Eric 12-29): the same two lanes as `feed` (for you and
       popular, woven by how much is known), but only out of the albums that belong:
       fit(album) = 0 (not in it) .. 1 (right in the middle of it). One album an artist
       until they run out. */
    const FIT = 5, IN = .8;                                                       // how much fitting counts; a for-you pick is in the nearest fifth of all artists
    function within(person, seed, n, share, sp, not, fit) {
      const rnd = mulberry(seed), pool = L.filter(a => fit(a) > 0 && !(not && not(a)));
      const luck = pool.map(() => Math.log(-Math.log(rnd() || 1e-12))), by = f => pool.map((a, i) => [luck[i] - f(a), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      const hit = by(a => LEAN * .6 * pop[a.n] + fame(share) * 9 * popA[a.artist.n] + FIT * fit(a)), near = sp.any ? by(a => LEAN_YOU * ((1 - MIX) * pop[a.n] + MIX * sp.rank[a.artist.n]) + FIT * fit(a)).filter(a => sp.rank[a.artist.n] >= IN && sp.hop[a.artist.n] <= 2) : [];
      const out = [], got = new Set(), who = new Map(); let d = .5;
      for (let round = 1; out.length < n && round <= 3; round++) {
        const take = (l, you) => { const own = you && out.slice(-(OWN_EVERY - 1)).some(o => o.hop === 0), a = l.find(a => !got.has(a.id) && (who.get(a.artist.n) || 0) < round && !(own && sp.hop[a.artist.n] === 0)); if (!a) return false; got.add(a.id); who.set(a.artist.n, (who.get(a.artist.n) || 0) + 1); out.push({ a, you, why: you ? 'near' : 'scope', scoped: true, hop: sp.any ? sp.hop[a.artist.n] : 99 }); return true; };
        while (out.length < n) { d += near.length ? share : 0; if (d >= 1) { d -= 1; if (take(near, true)) continue; } if (!take(hit, false)) break; }
      }
      return out;
    }
    function path(sp, artist) { const p = [artist]; let i = artist.n; while (sp.from[i] >= 0 && p.length < 9) { i = sp.from[i]; p.unshift(A[i]); } return p; }
    // near = from the tenth of all artists that scores highest for this person's taste
    function stats(list, sp) {
      const f = list.map(x => x.a.fans).sort((a, b) => a - b);
      return { n: list.length, near: list.filter(x => sp.rank[x.a.artist.n] >= .9).length, median: f[f.length >> 1] || 0 };
    }
    const find = name => byName.get(key(name)) || null;
    // a made-up person: a few parts of the map, and artists out of each
    function invent(seed) {
      const rnd = mulberry(seed), gs = map.groups.map((g, i) => i).filter(i => map.groups[i].n >= 25);
      const mine = []; while (mine.length < Math.min(gs.length, 2 + (rnd() < .5))) { const g = gs[Math.floor(rnd() * gs.length)]; if (!mine.includes(g)) mine.push(g); }
      const out = [];
      mine.forEach(g => A.filter(a => a.group === g).map(a => [Math.pow(rnd(), 1 / (popA[a.n] + .15)), a]).sort((x, y) => y[0] - x[0]).slice(0, 4 + Math.floor(rnd() * 3)).forEach(x => out.push(x[1])));
      return out.map(a => [rnd(), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    }
    return { A, L, N, OUT, specific, within, pop, popA, byId, find, key, spread, genresOf, today, taste, feed, path, stats, invent, weight: i => 1 / (1 + i * .08) };
  }
  // play counts → how much each artist says about you (0..1): all of it and the last year both count, softened so one song on repeat isn't everything. rows = [key, plays, lately]
  const watched = rows => { const m = i => Math.max(1, ...rows.map(r => r[i])), P = m(1), Y = m(2); return rows.map(r => [r[0], .7 * Math.sqrt(r[1] / P) + .3 * Math.sqrt(r[2] / Y)]); };
  root.SDAlgo = { create, lean, weave, tilt, watched, MAX, MIX };
  if (typeof module !== 'undefined') module.exports = root.SDAlgo;
})(typeof window !== 'undefined' ? window : globalThis);
