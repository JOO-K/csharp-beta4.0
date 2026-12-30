/* ══════════════════════════════════════════════════════════════════════════
   SCROLL MODE — the Trending page's full-screen "doomscroll" (2026-11-03)
   ══════════════════════════════════════════════════════════════════════════
   Eric: a button at the top of Trending turns on a TikTok-style feed. One album
   per screen as a CD that spins while its 30s Deezer preview plays; the score
   above the disc, the songs below it; a right-hand rail with heart, comment,
   + (review) and the streaming services; the background takes the cover's
   colours (the same computeAlbumColors the bento uses). When a preview ends the
   feed moves on to the next album.

   Round 26: Share above Reviews (share.js's sheet); 3px more between the
   action icons.

   Round 25: the action icons are centred on the CD; For You moved into
   the genre sheet (first, default, never mixed); "Previews by Deezer" at the top.

   Round 24: the five action icons are smaller; liking shows the album's
   like count over the heart.

   Round 23: albums with no preview are taken out of the feed (prune);
   Deezer's tile is the real 2023 mark (SD_SERVICES, screens.js).

   Round 22: a cover spins in only once loaded (it used to leave the disc
   see-through); Reviews opens a sheet inside the feed so you read while
   the preview plays.

   Round 20: the CD stays put while the pages swipe under it; changing
   album spins the old disc out and the new one in (placeFixCd / swapFixCd).

   Round 19: the album name stays between the rails — it shrinks to fit two
   lines (fitTitle), and is clamped at two.

   Round 18: back from a page whose cover is out of sight (the Reviews
   button's scrolled album page, the artist page) opens the feed with a
   circle reveal out of the CD; the score block sits 8px higher.

   Round 17: Trending's entry reads "Swipe" with a small beta tag at its
   lower right; the right rail is Like · Listened · Later, and Reviews · Review
   moved to a left rail on Listened's and Later's rows.

   Round 16: Trending's entry is a swipe icon + Beta in the tab row (the
   Genre tab's place); Back from the album page glides the cover into the CD.

   Round 15: no sparks from the playhead (old peaks still shed a few);
   FOR YOU is the base feed — onboarding's genres first (see tasteGenres) —
   with a For You bubble beside an icon-only Genres button.

   Round 14: the level line is a liquid ribbon with sparks rising off the
   peaks; no volume control (phones use their own buttons; desktop 25%); the
   album name opens the album page and the artist name the artist page, and
   Back returns here from both.

   Round 13: the bottom line is the old flat grey line ahead of the
   playhead and, behind it, a smooth filled area whose height is the music's
   loudness as it played (drawViz).

   Round 11: a genre pick the shelf can't fill is topped up from Deezer and
   cached per genre for 3 days (GENRES FROM DEEZER, CACHED).

   Round 10: Genres is the app's full list (SD_GENRE_TREE, the wall's
   matcher) in a bottom sheet; Reviews opens the album page at its reviews and
   Back returns here where you were (DS.resume + the goBack wrapper).

   Round 9: narrower chat icon; the score + count centred as a pair with
   "ratings" on the number's baseline; Genres left of the volume; a finished
   preview plays the next song, not the next album.

   Round 8: the score, CD and title are centred on the SCREEN (the rail no
   longer pushes them left; only the song list keeps clear of it), and the
   count is stacked again, 89k over "ratings".

   Round 7 (same day): "Songs" label left of the song toggle, which now reads
   Chrono · Popular; a Genres button under the volume opens a popup that
   filters the feed (sdDoomGenre).

   Round 5 (same day): smaller rail labels; songs + streaming icons 10px
   lower (the three actions stay); "89k ratings" on one line on the big
   number's baseline; no dot before the year, year smaller; the song sort is a
   small segmented toggle.

   Round 4 (same day): like column fixed width; no circles behind the rail's
   three icons; services Deezer · Apple Music · Spotify · YouTube Music; five
   songs show, the list fades when more are below; bigger score with the
   ratings count beside it; discs closer together; bigger CD, centred.

   Round 3 (same day): the song list scrolls on its own; each song shows a
   heart + like count left of its length (tap = favourite that song); no EQ
   bars (the colour says which is playing); the bottom progress line is a row
   of bars that move with the music (drawViz).

   Round 2 (same day, Eric): the score is ONE big number with the discs under
   it (the discs are also the quick-rate control); the Popular / Chronological
   toggle sorts the SONGS and sits over the tracklist; track numbers stay put
   when a row is playing and the list is flush left; volume starts at 25% with
   a slider.

   ⚠ VOLUME ON iOS: Safari ignores audio.volume. The element is routed through
   a Web Audio GainNode instead, which iOS does honour. That needs the preview
   to be CORS-readable (crossOrigin = 'anonymous'): Deezer's preview CDN sends
   Access-Control-Allow-Origin: * (checked 2026-11-03). If the AudioContext
   can't be made, it falls back to audio.volume (fine on desktop / Android).

   Self-contained on purpose: app.js's own preview engine is switched off
   (PREVIEWS_ENABLED) and stays that way — this mode has its own <audio>.
   Entering the mode is the user's tap, so audio is allowed (unlocked inside
   that gesture).

   Leans on these app.js globals: dz, (sdDzAlbumId if present), computeAlbumColors,
   writeDraftFlag, logDrafts, logKey, openLogSheet, openAlbumPage, serviceGo,
   silentClipUrl, SD_SERVICES, svcMarkHtml, sdHaptic, applyAlbumColorsUrl.

   Preview links from Deezer EXPIRE, so tracks are fetched with a 10-minute
   bucket in the path (dz caches by path) instead of being stored. Previews are
   Deezer's 128 kbps MP3s — that is the ceiling, not a setting here. */
(function () {
  'use strict';

  const BATCH = 8;                       // cards appended at a time
  const FRESH_MS = 10 * 60 * 1000;       // how long a preview link is trusted
  const VOL_KEY = 'sd-doom-vol', SORT_KEY = 'sd-doom-songsort';
  const SONG_SORTS = [['order', 'Chrono'], ['popular', 'Popular']];

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  const DS = {
    root: null, scroller: null, list: [], shown: 0, active: -1,
    side: (() => { try { return localStorage.getItem('sd-doom-side') === 'left' ? 'left' : 'right'; } catch (e) { return 'right'; } })(),   // one-hand switch (11-25)
    audio: null, ctx: null, gain: null, an: null, bins: null, raf: 0, gen: 0, track: -1, obs: null, watch: null,
    // No volume control (round 14): a phone's own buttons set the level, so
    // touch devices play at full; desktop sits at 25%.
    vol: (window.matchMedia && matchMedia('(pointer: coarse)').matches) ? 1 : 0.25,
    parts: [],                              // the level line's sparkles
    songSort: store.get(SORT_KEY, 'popular') === 'order' ? 'order' : 'popular',
    mode: 'foryou',                         // 'foryou' (onboarding's genres) · 'genres' (the sheet's picks) · 'pick' (the picker's) · 'all' · 'disco' (12-01)
    pick: null,                             // mode 'pick': { tab, w, sub, list } — a vibe / genre / decade (picks.js)
    disco: null,                            // mode 'disco': { name, list } — an artist's albums in release order
    genres: [],                             // the sheet's committed picks (mode 'genres')
    resume: null,                           // where to land when Back returns from the album page
    gfTok: 0, fxTok: 0,                               // the latest genre pick (a slow fetch for an older one is dropped)
    promos: (() => { try { return localStorage.getItem('sd-doom-promos') === '1'; } catch (e) { return false; } })(),   // artist promos every 4th card (12-10, promos.js)
  };

  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
                  : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n || 0);
  const fmtT = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
  const subjOf = a => ({ title: a.album, subtitle: a.artist, image: a.image, year: a.year || '' });
  const draftOf = a => {
    try { return (logDrafts()[logKey(subjOf(a))]) || {}; } catch (e) { return {}; }
  };
  /* Song likes. A song's own draft is song::<title>::<album> (the key the
     song sheet, the tracklist heart and the profile's Fav songs read), so a
     heart here is the same favourite as everywhere else. The count is mock,
     like every count in the app: derived from Deezer's real per-song
     popularity (rank), plus one if you liked it. */
  const songSubj = (a, t) => ({ title: t.title, subtitle: a.album, image: a.image, isSong: true });
  const songFav = (a, t) => {
    try { return !!((logDrafts()[logKey(songSubj(a, t))]) || {}).fav; } catch (e) { return false; }
  };
  const songLikes = (a, t) => Math.max(3, Math.round((t.rank || 0) / 240)) + (songFav(a, t) ? 1 : 0);
  const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>';
  const haptic = () => { try { if (typeof sdHaptic === 'function') sdHaptic(8); } catch (e) {} };

  /* ── the album list: most reviewed first ─────────────────────────────── */
  /* ── FRESH ORDER (Eric, 11-06: "i have been getting the same albums over and
     over") ── Swipe, Comments and Player all sorted the shelf by review count,
     so every open dealt the same top albums. Now each OPEN draws a weighted
     shuffle (Efraimidis–Spirakis: random^(1/weight), weight = log of the review
     count, so popular albums still lean early), and an album you've had on
     screen in ANY of the three modes in the last 3 days is pushed back
     (sd-seen-albums, shared). Scores are fixed per mode until the next fresh
     open, so a resume (Back from the album page) or a re-deal keeps its order.
     window.sdFresh = { score(a, tag), reset(tag), seen(a) } */
  (function () {
    const KEY = 'sd-seen-albums', MAX = 400, HOURS = 72;
    const ak = a => a.artist + '|' + a.album;
    let seen = null, saveT = 0;
    const load = () => seen || (seen = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
    const memo = new Map();
    window.sdFresh = {
      reset(tag) { memo.delete(tag); },
      ago(a) { const t = load()[ak(a)]; return t ? (Date.now() - t) / 36e5 : Infinity; },   // hours since it was on screen
      seen(a) {
        if (!a || !a.album) return;
        load()[ak(a)] = Date.now();
        clearTimeout(saveT);
        saveT = setTimeout(() => {
          try {
            const ks = Object.keys(seen).sort((x, y) => seen[y] - seen[x]);
            ks.slice(MAX).forEach(k => { delete seen[k]; });
            localStorage.setItem(KEY, JSON.stringify(seen));
          } catch (e) {}
        }, 400);
      },
      score(a, tag) {
        let m = memo.get(tag);
        if (!m) { m = new Map(); memo.set(tag, m); }
        const k = ak(a);
        if (!m.has(k)) {
          const w = Math.log10((a.reviewCount || 0) + 10);
          const at = load()[k], ago = at ? (Date.now() - at) / 36e5 : Infinity;
          const stale = ago < HOURS ? 0.05 + 0.5 * ago / HOURS : 1;
          m.set(k, Math.pow(Math.random(), 1 / w) * stale);
        }
        return m.get(k);
      },
    };
  })();

  function allAlbums() {
    const all = (window.ARCHIVE || []).filter(a => a && a.album && a.image);
    const seen = new Set();
    return all.filter(a => { const k = a.artist + '|' + a.album; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  /* Genres = the app's own list (SD_GENRE_TREE, the Trending wall's and
     onboarding's: mains, each with its subgenres) and the wall's own matcher
     (wallPickedPool: loose, case-blind, a thin subgenre widens to its family),
     so a pick here means exactly what it means on the wall. */
  const GENRE_TREE = () => (typeof SD_GENRE_TREE !== 'undefined' ? SD_GENRE_TREE : {});   // a top-level const
  // A pick's search terms: a main brings its subgenres (the wall's rule).
  function genreTerms(picks) {
    const T = GENRE_TREE();
    return [...new Set(picks.flatMap(g => (g in T) ? [g, ...T[g]] : [g]))].map(x => x.toLowerCase());
  }
  // EXACT matches only (no family widening) — what decides whether to ask Deezer.
  function exactMatches(picks) {
    const terms = genreTerms(picks);
    return allAlbums().filter(a => { const g = String(a.genre || '').toLowerCase(); return g && terms.some(t => g.includes(t)); });
  }
  /* mode/genres/tag default to Swipe's own; the Player deals through it too
     (window.sdGenreList, 11-06) with its own mode, picks and fresh-order tag. */
  function listFor(mode = DS.mode, genres = DS.genres, tag = 'ds') {
    if (mode === 'disco' && tag === 'ds' && DS.disco) return DS.disco.list.slice();   // release order, never shuffled
    if (mode === 'pick' && tag === 'ds' && DS.pick) return (DS.pick.list || []).slice();
    if (mode === 'foryou' && tag === 'ds' && DS.given) return DS.given.slice();   // the map's list (sdDoomMap)
    const byReviews = (a, b) => window.sdFresh.score(b, tag) - window.sdFresh.score(a, tag);   // fresh order, not review count
    const picks = mode === 'genres' ? genres : mode === 'foryou' ? tasteGenres() : [];
    if (!picks.length) return mode === 'foryou' ? forYou(allAlbums().sort(byReviews), tag) : allAlbums().sort(byReviews);
    const exact = exactMatches(picks).sort(byReviews);
    if (mode === 'foryou') {
      // Your genres first, taken in turn (one Jazz, one Shoegaze, …) so one
      // genre can't bury the others; then the rest of the shelf.
      const lanes = picks.map(g => exactMatches([g]).sort(byReviews));
      const seen = new Set(), mixed = [];
      for (let r = 0; lanes.some(l => l.length > r); r++)
        lanes.forEach(l => { const a = l[r]; if (a && !seen.has(a)) { seen.add(a); mixed.push(a); } });
      return forYou(mixed.concat(allAlbums().filter(a => !seen.has(a)).sort(byReviews)), tag);
    }
    if (exact.length) return exact;
    // nothing exact (Deezer had nothing either): the wall's widened pool
    const pool = typeof wallPickedPool === 'function' ? new Set(wallPickedPool(picks)) : new Set();
    return allAlbums().filter(a => pool.has(a)).sort(byReviews);
  }

  /* POPULAR TURNS INTO FOR YOU (12-28; swipe-taste.js says how). DS.fy = the albums picked
     for you in this deal, DS.lean = the share of the feed they get. They are woven into the
     popular list, again after Deezer's albums join it, and again (only what's still ahead)
     when you heart, rate, import or stay on something. */
  function freshPicks() {
    DS.lean = window.SDTaste ? SDTaste.lean() : 0;
    if (DS.lean && !SDTaste.ready()) SDTaste.load().then(ok => { if (ok) reweave(); });      // Swipe opened before the data came
    if (!DS.lean || !SDTaste.ready()) { DS.fy = []; return; }
    const was = new Set(window.ARCHIVE || []);
    DS.fy = adoptGenre(DZ_ALL, SDTaste.picks(80));
    DS.fy.forEach(a => { if (!was.has(a)) a._fy = true; });      // new to the shelf: for you, so not a popular pick later
  }
  function forYou(list, tag) {
    if (tag !== 'ds' || window.SD_MAP) return list;
    freshPicks();
    return weaveIn([], list);
  }
  // head = cards already made (kept as they are); the rest is popular and for you, by DS.lean
  function weaveIn(head, rest) {
    const mine = new Set(DS.fy || []), had = new Set(head);
    return SDAlgo.weave(rest.filter(a => !a._fy && !mine.has(a)), (DS.fy || []).filter(a => !had.has(a)), (DS.fy || []).length ? DS.lean : 0);
  }
  function reweave() {
    if (!DS.root || DS.mode !== 'foryou' || onMap() || !DS.list.length) { paintModeBtns(); return; }
    const first = !(DS.fy || []).length && DS.active === 0 && DS.shown <= 11;   // nobody has swiped yet: the cards waiting below can still change
    freshPicks();
    if (first && DS.fy.length) { [...DS.scroller.querySelectorAll('.ds-card')].forEach(c => { if (+c.dataset.i > 0) { [DS.obs, DS.nearObs, DS.prepObs].forEach(o => o && o.unobserve(c)); c.remove(); } }); DS.shown = 1; }
    const rest = DS.list.splice(DS.shown);
    DS.list.push(...weaveIn(DS.list, rest));
    if (DS.shown === 1) appendBatch();
    paintModeBtns();
  }
  if (window.SDTaste) SDTaste.onchange = () => { if (window.SD_MAP) return; if (SDTaste.lean() > 0 && !SDTaste.ready()) SDTaste.load().then(reweave); else reweave(); };
  /* What a card on screen says about you: STAY_S seconds with the music playing = a little
     yes; gone in under SKIP_S = a little no. Popular / For You feed only for the no. */
  const STAY_S = 20, SKIP_S = 2;
  function leaveCard(closing) {
    const h = DS.onCard; DS.onCard = null;
    if (!h || !window.SDTaste || window.SD_MAP) return;
    const s = (performance.now() - h.at) / 1000;
    if (s >= STAY_S && !document.hidden && DS.audio && !DS.audio.paused) SDTaste.stay(h.a);
    else if (!closing && s < SKIP_S && DS.mode === 'foryou') SDTaste.skip(h.a);
  }
  if (window.SDTaste) SDTaste.now = () => ({ lean: DS.lean || 0, shown: DS.shown, at: DS.active, cards: DS.list.map(a => [a.artist, a.album, (DS.fy || []).includes(a)]) });   // for checking
  const popName = () => (window.SD_MAP ? SD_MAP.lean() : window.SDTaste ? SDTaste.lean() : 0) >= .5 ? 'For You' : 'Popular';   // the feed's name once most of it is yours

  /* ── GENRES FROM DEEZER, CACHED (round 11) ──────────────────────────────
     A pick the shelf can't fill (fewer than GF_ENOUGH exact albums) is
     topped up from Deezer, and the answer is KEPT so the same pick never asks
     again for GC_TTL — on this device, across reloads. Cost per genre:
       · a main with a Deezer genre id → ONE call: chart/<id>/albums (50).
       · a subgenre / a main Deezer has no id for (Shoegaze, Punk, Indie…) →
         TWO calls: the top playlist for that name, then its tracks' albums.
     So a pick costs 1–2 requests the first time and 0 after; at most
     GF_MAX_FETCH genres are fetched per Pick, in-flight lookups are shared,
     and dz() already paces every call inside Deezer's ~50 per 5s.
     ⚠ Only a NON-EMPTY answer is cached (a throttled or failed call must not
     pin "nothing" for three days — the trap dz() documents).
     The cache stores the minimum (title, ids, cover, artist, year) and
     rebuilds each record through dzRecord, whose rating / reviews are seeded
     off the title, so a cached album reads identically every time.
     Records join ARCHIVE (not the bento's queue), tagged with the pick as
     their genre so the wall's genre matching finds them too.
     NEXT STEP FOR SCALE: the same cache in a Supabase table keyed by genre,
     filled by whoever asks first — then a genre costs Deezer 1–2 calls per
     TTL for EVERY user, not per device. */
  const GC_KEY = 'sd-genre-cache-v1', GC_TTL = 3 * 864e5, GC_MAX = 40;
  const GF_PER = 40, GF_ENOUGH = 15, GF_MAX_FETCH = 4;
  const DZ_ALL = '__everything';             // cache key: Deezer's overall chart + new releases (11-30)
  const DZ_GENRE_ID = {                      // our main genre → Deezer's genre id (stable; see DZ_GID in app.js)
    'Electronic': 106, 'Rock': 152, 'Alternative': 85, 'Pop': 132, 'Hip-Hop': 116, 'R&B': 165,
    'Jazz': 129, 'Metal': 464, 'Folk': 466, 'Country': 84, 'Classical': 98, 'Soundtrack': 173,
  };
  const GF_PENDING = new Map();
  const gcRead = () => { try { return JSON.parse(localStorage.getItem(GC_KEY)) || {}; } catch (e) { return {}; } };
  function gcPut(key, albums) {
    const all = gcRead();
    all[key] = { at: Date.now(), albums };
    Object.keys(all).sort((x, y) => all[y].at - all[x].at).slice(GC_MAX).forEach(k => { delete all[k]; });
    try { localStorage.setItem(GC_KEY, JSON.stringify(all)); } catch (e) {}
  }
  const slim = (al, ar) => al && ar && al.title && ar.name && (al.cover_xl || al.cover_big) ? {
    t: al.title, id: al.id, img: al.cover_xl || al.cover_big, a: ar.name, aid: ar.id, gid: al.genre_id || 0,
    y: parseInt(String(al.release_date || '').slice(0, 4), 10) || 0,
  } : null;
  async function fetchGenre(g) {
    if (typeof dz !== 'function') return [];
    let out = [];
    const gid = DZ_GENRE_ID[g];
    if (g === DZ_ALL) {
      /* EVERYTHING = DEEZER'S OWN FRONT PAGE (11-30): the overall album chart
         and the editors' new releases, not just the persona's shelf. */
      const [ch, ed] = await Promise.all([dz('chart/0/albums?limit=100'), dz('editorial/0/releases?limit=60')]);
      out = [...((ch && ch.data) || []), ...((ed && ed.data) || [])]
        .filter(al => typeof dzGoodAlbum !== 'function' || dzGoodAlbum(al))
        .map(al => slim(al, al.artist));
      const seen0 = new Set();
      return out.filter(m => m && !seen0.has(m.a.toLowerCase()) && seen0.add(m.a.toLowerCase())).slice(0, 120);
    }
    if (gid) {
      const r = await dz('chart/' + gid + '/albums?limit=50');
      out = ((r && r.data) || []).filter(al => typeof dzGoodAlbum !== 'function' || dzGoodAlbum(al))
        .map(al => slim(al, al.artist));
    } else {
      const sr = await dz('search/playlist?limit=6&q=' + encodeURIComponent(g));
      const pls = (sr && sr.data) || [];
      const pl = pls.find(x => (x.nb_tracks || 0) >= 30) || pls[0];
      if (pl) {
        const tr = await dz('playlist/' + pl.id + '/tracks?limit=100');
        const junk = typeof DZ_JUNK !== 'undefined' ? DZ_JUNK : null;
        out = ((tr && tr.data) || []).map(t => t.album && (!junk || !junk.test(t.album.title || '')) ? slim(t.album, t.artist) : null);
      }
    }
    const seen = new Set();                  // one album per artist, like the rec deal
    return out.filter(m => m && !seen.has(m.a.toLowerCase()) && seen.add(m.a.toLowerCase())).slice(0, GF_PER);
  }
  function genreAlbums(g) {
    const key = g.toLowerCase();
    const hit = gcRead()[key];
    if (hit && Date.now() - hit.at < GC_TTL) return Promise.resolve(hit.albums);
    if (GF_PENDING.has(key)) return GF_PENDING.get(key);
    const p = fetchGenre(g).catch(() => []).then(albums => {
      GF_PENDING.delete(key);
      if (albums.length) gcPut(key, albums);
      return albums;
    });
    GF_PENDING.set(key, p);
    return p;
  }
  // Slim cache rows → app records in ARCHIVE (skipping anything already there).
  function adoptGenre(g, albums) {
    if (typeof dzRecord !== 'function') return [];
    const A = window.ARCHIVE || [];
    const k = (ar, al) => String(ar).toLowerCase() + '::' + String(al).toLowerCase();
    const have = new Map(A.map(a => [k(a.artist, a.album), a]));
    const fresh = [], out = [];
    albums.forEach(m => {
      const old = have.get(k(m.a, m.t));
      if (old) { out.push(old); return; }
      const r = dzRecord({ title: m.t, id: m.id, cover_xl: m.img, release_date: m.y ? String(m.y) : '', genre_id: m.gid || 0 }, { name: m.a, id: m.aid });
      if (g !== DZ_ALL) r.genre = g;
      r._gfill = true;                     // fetched to fill a genre, not a recommendation (player.js's tags)
      have.set(k(m.a, m.t), r);
      fresh.push(r); out.push(r);
    });
    if (fresh.length) {
      window.ARCHIVE = A.concat(fresh);
      window.SEARCH_INDEX = null;            // search memoises the archive
    }
    return out;                              // every record for this pick, new or already shelved
  }
  // Top the picks up from Deezer when the shelf is thin. Resolves when done.
  function topUpGenres(picks) {
    if (exactMatches(picks).length >= GF_ENOUGH) return Promise.resolve(false);
    const want = picks.slice(0, GF_MAX_FETCH);
    return Promise.all(want.map(g => genreAlbums(g).then(al => adoptGenre(g, al)))).then(() => true);
  }
  /* FOR YOU (round 15) — the feed's base. It is the genres picked in
     ONBOARDING (OB.genres, app.js — in memory only, so a copy is kept here
     and survives a reload): albums in those genres lead, topped up from
     Deezer through the same cache when the shelf is thin, then everything
     else follows so the feed never runs dry. No onboarding picks → the
     shelf, most reviewed first. */
  const TASTE_KEY_DS = 'sd-doom-taste';
  function tasteGenres() {
    const ob = (typeof OB !== 'undefined' && OB.genres) ? [...OB.genres] : [];
    if (ob.length) { store.set(TASTE_KEY_DS, JSON.stringify(ob)); return ob; }
    try { return JSON.parse(store.get(TASTE_KEY_DS, '[]')) || []; } catch (e) { return []; }
  }
  // The picks the current mode deals from.
  const activePicks = () => DS.mode === 'genres' ? DS.genres : DS.mode === 'foryou' ? tasteGenres() : [];
  const genreLabel = () => DS.mode === 'disco' && DS.disco ? DS.disco.name : DS.mode === 'genres' && DS.genres.length
    ? DS.genres[0] + (DS.genres.length > 1 ? ' +' + (DS.genres.length - 1) : '')
    : DS.mode === 'pick' && DS.pick ? DS.pick.sub || DS.pick.w
    : DS.mode === 'all' ? 'Everything' : popName();   // csharp-beta 12-26: the website Discover's name for this feed (mode is still 'foryou')

  /* ── Deezer album id ──────────────────────────────────────────────────────
     Uses app.js's sdDzAlbumId when the build has it; otherwise its own match:
     the strict artist + album search, then a plain one, keeping only the right
     artist (a bare search returns covers and tribute records first). Exposed as
     sdDzFindAlbum so fetchPreviewUrl (app.js) shares it. */
  const norm = x => String(x || '').toLowerCase().replace(/&/g, 'and').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]/g, '');
  function albumId(a) {
    if (a.deezerId) return Promise.resolve(a.deezerId);
    if (typeof sdDzAlbumId === 'function') return sdDzAlbumId(a);
    if (typeof dz !== 'function') return Promise.resolve(null);
    const A = norm(a.artist), B = norm(a.album);
    const pick = r => {
      const mine = ((r && r.data) || []).filter(x => norm(x.artist && x.artist.name) === A);
      return mine.find(x => norm(x.title) === B) || mine.find(x => B && norm(x.title).startsWith(B)) || null;
    };
    return dz('search/album?limit=15&q=' + encodeURIComponent('artist:"' + a.artist + '" album:"' + a.album + '"'))
      .then(r => pick(r) || dz('search/album?limit=25&q=' + encodeURIComponent(a.artist + ' ' + a.album)).then(pick))
      .then(hit => { if (hit) a.deezerId = hit.id; return hit ? hit.id : null; })
      .catch(() => null);
  }
  window.sdDzFindAlbum = albumId;

  /* ── tracks + previews (Deezer) ───────────────────────────────────────── */
  const TRACKS = new Map();   // "artist|album" → { at, list | null, p }
  function tracksFor(a) {
    const k = a.artist + '|' + a.album;
    const hit = TRACKS.get(k);
    if (hit && (hit.p || Date.now() - hit.at < FRESH_MS)) return hit.p || Promise.resolve(hit.list);
    if (typeof dz !== 'function') return Promise.resolve(null);
    const bucket = Math.floor(Date.now() / FRESH_MS);
    const p = albumId(a)
      .then(id => id ? dz('album/' + id + '/tracks?limit=60&b=' + bucket) : null)
      .then(r => {
        const list = ((r && r.data) || []).map((x, n) => ({
          n, pos: x.track_position || n + 1, rank: x.rank || 0,
          id: x.id || 0, title: x.title_short || x.title || '', dur: x.duration || 0, preview: x.preview || '',
        }));
        return list.length ? list : null;
      })
      .catch(() => null)
      .then(list => { TRACKS.set(k, { at: Date.now(), list }); return list; });
    TRACKS.set(k, { at: Date.now(), list: null, p });
    return p;
  }
  /* On the map a silent answer is asked again (twice, a few seconds apart) before the
     album is taken out: Deezer's rate limit answers with nothing, not with "no preview". */
  function sureTracks(a, n) {
    return tracksFor(a).then(l => {
      if (l || (n || 0) >= 2) return l;
      return new Promise(r => setTimeout(r, 2600)).then(() => {
        const k = a.artist + '|' + a.album, h = TRACKS.get(k);
        if (h && !h.p && !h.list) TRACKS.delete(k);
        return sureTracks(a, (n || 0) + 1);
      });
    });
  }
  const cachedTracks = a => { const h = TRACKS.get(a.artist + '|' + a.album); return h && !h.p ? h.list : null; };
  window.sdGenreTopUp = picks => topUpGenres(picks);
  window.sdGenreList = (mode, genres, tag) => listFor(mode, genres || [], tag || 'ds');
  window.sdGenrePicks = (mode, genres) => mode === 'genres' ? (genres || []) : mode === 'foryou' ? tasteGenres() : [];
  window.sdGenreThin = picks => picks.length > 0 && exactMatches(picks).length < GF_ENOUGH;   // player.js's genre picker shares the Deezer genre cache
  window.sdDzTracks = tracksFor;            // quotes.js (the Comments feed) shares this cache
  // Display order. Popular = Deezer's rank, most played first; numbers stay the album's own.
  const ordered = list => DS.songSort === 'popular'
    ? list.slice().sort((x, y) => (y.rank - x.rank) || (x.n - y.n)) : list;

  /* ── markup ───────────────────────────────────────────────────────────── */
  const ICO = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>',
    cmt: '<svg viewBox="0 0 24 24"><path d="M6.5 5.5h11A1.5 1.5 0 0 1 19 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-5l-4 3.2V17H6.5A1.5 1.5 0 0 1 5 15.5V7a1.5 1.5 0 0 1 1.5-1.5z"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    // quick review: a bare + (12-26), drawn 1.2 low so its foot is level with the Reviews bubble's tail
    qrev: '<svg viewBox="0 0 24 24"><path d="M12 6.2v14M5 13.2h14"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    quote: '<svg viewBox="0 0 24 24"><path d="M5.5 4.5h13A1.5 1.5 0 0 1 20 6v9a1.5 1.5 0 0 1-1.5 1.5H13l-4.5 3.5v-3.5h-3A1.5 1.5 0 0 1 4 15V6a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/></svg>',
    disc: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 5.8a6.2 6.2 0 0 1 6.2 6.2"/></svg>',
    genre: '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    swap: '<svg viewBox="0 0 24 24"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chevL: '<svg class="pk-arr is-l" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>',   // the side the icons stand on (12-26: an arrow with no tail)
    chevR: '<svg class="pk-arr is-r" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',
    plane: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 3 10.2 13.8"/><path d="M21.5 3 14.8 21l-4.6-7.2L3 9.3z"/></svg>',   // screens.js's .v3-bubble--dm
    find: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    caret: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>',   // the website Discover's (web/swipe.js paintBtn)
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',   // 12-11: the one-hand switch is just an arrow
    // the app's own Listened / Listen later glyphs (SD_LINE_ICONS ear / clock, screens.js)
    ear: '<svg viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z"/><path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 3.5v11"/><path d="m7.5 8 4.5-4.5L16.5 8"/><path d="M5 13.5v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>',   // share.js's SHARE_ICON
    sound: '<svg viewBox="0 0 24 24"><path class="ds-spk" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path class="ds-wave" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="ds-x" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  };

  function shellHtml() {
    return `
      <div class="ds-top">
        <!-- csharpdeveloper (Eric 11-09): "get rid of the x and put the other
             experiences there" - Comments and Player (beta) sit where the X was;
             the nav is the way out now. No backticks: template literal. -->
        <!-- csharpversioncontrol (Eric 11-23): the Deezer credit is gone, the
             genre pill sits top right, and Lyrics mode moved inside the
             Genres sheet so the top bar stays quiet. -->
        <!-- csharpuser (Eric 11-24): "genres in the upper left and the modes in
             the upper right again instead of having modes inside genres". The
             Deezer credit stays gone. -->
        <div class="ds-topl">
          <button class="ds-genbtn" aria-haspopup="dialog" onclick="event.stopPropagation(); sdDoomGenreSheet()">${btnInner(false)}</button>
        </div>
        <div class="ds-topr">
          <!-- ONE SPOT (Eric 12-30): Messages, which turns into Search while the
               picker is open (.is-find, paintModeBtns). -->
          <button class="ds-findbtn" aria-label="Search artists, songs and albums" onclick="event.stopPropagation(); sdDoomFind()">${ICO.find}</button>
          <button class="ds-findbtn ds-dmbtn" aria-label="Messages" onclick="event.stopPropagation(); sdDoomDms(this)">${ICO.plane}</button>
        </div>
      </div>
      <div class="ds-scroll"></div>
      <div class="ds-scrub" aria-label="Seek" role="slider"></div>
      <div class="ds-rsheet" hidden>
        <div class="ds-rscrim" onclick="event.stopPropagation(); sdDoomReviewsClose()"></div>
        <div class="ds-rpanel">
          <div class="ds-gnub" onclick="sdDoomReviewsClose()"></div>
          <div class="ds-rhd">
            <div class="ds-rhd-t"><b>Reviews</b><span class="v3-rev-count"></span></div>
            <!-- + Add review in place of "Album page ›" (Eric 11-24); sdDoomReviewsPage is kept, unused. -->
            <button class="ds-radd" aria-label="Add a review" onclick="event.stopPropagation(); sdDoomReviewAdd(this)">${ICO.plus}</button>
          </div>
          <div class="ds-rbody"><div class="v3-rev-list"></div></div>
        </div>
      </div>
      <div class="ds-veil" aria-hidden="true" hidden><i class="ds-veil-disc"></i><div class="ds-veil-face"></div></div>
      <div class="ds-fixcd" aria-hidden="true">
        <canvas class="ds-glow" width="64" height="64"></canvas>
        <div class="ds-fx cur"><div class="ds-disc"><span class="ds-hole"></span></div></div>
        <div class="ds-fx"><div class="ds-disc"><span class="ds-hole"></span></div></div>
        <span class="ds-pause"></span>
      </div>
      <div class="ds-pick" hidden></div>`;
  }

  function discsHtml(r) {
    let s = '';
    for (let i = 1; i <= 5; i++) {
      const cls = r >= i ? 'full' : r >= i - 0.5 ? 'half' : 'empty';
      s += `<span class="ds-star" data-v="${i}"><span class="hstar ${cls}"></span></span>`;   // display only (Eric 12-07: no rating from the vinyls)
    }
    return s;
  }
  // The score block: the big number, the discs under it, one caption line.
  // Before you rate: the community score in gold. After: yours, in green.
  function scoreInner(a, d) {
    const mine = d.rating > 0, avg = +a.rating || 0;
    return `
      <div class="ds-score-row">
        <div class="ds-big">${(mine ? d.rating : avg).toFixed(1)}</div>
        <div class="ds-side">${mine
          ? `<b>Your rating</b><span>avg ${avg.toFixed(1)}</span>`
          : `<b>${fmtN(a.reviewCount)}</b><span>ratings</span>`}</div>
      </div>
      <div class="ds-discs">${discsHtml(mine ? d.rating : avg)}</div>`;
  }

  function songSortHtml() {
    return SONG_SORTS.map(([id, label]) =>
      `<button class="ds-ss${id === DS.songSort ? ' on' : ''}" data-s="${id}" onclick="event.stopPropagation(); sdDoomSongSort('${id}')">${label}</button>`).join('');
  }

  // the streaming icons live in the Songs row (12-26), so they are always level with the Chrono / Popular bubble
  function svcsHtml(i) {
    const ORDER = ['deezer', 'apple', 'spotify', 'ytmusic'];
    const svc = (typeof SD_SERVICES !== 'undefined' ? SD_SERVICES : [])   // a top-level const: never on window
      .slice().sort((x, y) => ORDER.indexOf(x.id) - ORDER.indexOf(y.id))
      .map(sv => `<button class="ds-svc" aria-label="Open in ${esc(sv.name)}" onclick="event.stopPropagation(); sdDoomService(this, ${i}, '${sv.id}')">${
        typeof svcMarkHtml === 'function' ? svcMarkHtml(sv, 'ds-svc-ico') : ''}</button>`).join('');
    return `<div class="ds-rail-svcs">${svc}</div>`;
  }
  function railHtml(i, d) {
    return `
      <div class="ds-rail">
        <button class="ds-rbtn ds-fav${d.fav ? ' on' : ''}" aria-label="Favorite" onclick="event.stopPropagation(); sdDoomFav(this, ${i})"><b class="ds-likes">${albumLikes(i)}</b>${ICO.heart}<span>Like</span></button>
        <button class="ds-rbtn ds-listened${d.listened ? ' on' : ''}" aria-label="Listened" onclick="event.stopPropagation(); sdDoomFlag(this, ${i}, 'listened')">${ICO.ear}<span>Listened</span></button>
        <button class="ds-rbtn ds-later${d.later ? ' on' : ''}" aria-label="Listen later" onclick="event.stopPropagation(); sdDoomFlag(this, ${i}, 'later')">${ICO.clock}<span>Later</span></button>
        <!-- ONE RAIL (csharpdeveloper, Eric 11-23: "get rid of the quick review
             button … put reviews and share on the right side below listened and
             later with reviews above the share"). The left rail and its Review
             (+) button are gone; since 12-26 it is back under the friends (qrevHtml). -->
        <button class="ds-rbtn ds-share" aria-label="Share" onclick="event.stopPropagation(); sdDoomShare(this, ${i})">${ICO.share}<span>Share</span></button>
        <!-- Reviews last, its count under the icon (Eric 11-24) — the like count over the heart caps the other end. -->
        <button class="ds-rbtn ds-cmt${(d.text || '').trim() ? ' mine' : ''}" aria-label="Reviews and comments" onclick="event.stopPropagation(); sdDoomReviews(${i})">${ICO.cmt}<span>Reviews</span><b class="ds-rcount">${reviewsN(i)}</b></button>
      </div>`;
  }


  /* BLUR CULL (Eric 11-06: still crashing after ~10s of scrolling on his iPhone).
     Every card carried its own full-size cover under a 40px+ blur, and cards are
     never removed, so iOS piled up GPU layers until it killed the tab. Now only
     the card on screen and its two neighbours draw that layer, from a 250px copy
     of the cover (Deezer serves any size; a blur that strong can't tell). */
  const smallCover = u => String(u || '').replace(/\/(\d+)x-/, '/250x250-');
  function cullBgs(root, sel, i) {
    if (!root) return;
    root.querySelectorAll(sel).forEach(bg => {
      const k = +bg.parentElement.dataset.i, near = Math.abs(k - i) <= 1;
      if (near && !bg._on) { bg.style.backgroundImage = `url("${smallCover(bg.dataset.bg).replace(/"/g, '%22')}")`; bg._on = true; }
      else if (!near && bg._on) { bg.style.backgroundImage = ''; bg._on = false; }
    });
  }

  /* FRIENDS ON THIS ALBUM (Eric 12-04: "on the swipe page i want to know if
     friends listened to this album or left a review"). Round 2, same day ("the
     friends circles on the sides [are] kinda ugly … put the circles around the
     cd in the upper left, on the left side of the ratings, like 18px from it,
     going around it like a circle, and the number of friends on the left
     running down the side"): the faces sit on a RING 18px outside the disc,
     from just left of the score round toward the left; the count follows the
     same ring on down the left side as curved text. wallFriendsFor (app.js):
     real reviewers (gold ring, first) + seeded listeners. Placed by
     placeFriends (from alignRail); mirrored to the upper right when the icons
     are on the left. A tap opens the reviews sheet. */
  /* Round 3 (Eric 12-04: "put … 1+ near the circles … as a blanket, and show
     all interactions with the album — review, fav, listen later etc — and if
     u click on the bubbles a popup … shows a list of what the friend did,
     similar to the homepage, and u can see the review as well"). The curved
     words are gone; a "N+" chip follows the faces. friendsOn(a) gathers every
     friend who touched the album: reviewed / rated (FRIEND_ACTIVITY), listened
     and favourited (wallFriendsFor), saved for later (seeded from the rest). */
  function friendsOn(a) {
    let F = { reviewed: [], listened: [], favorited: [] };
    try { if (typeof wallFriendsFor === 'function') F = wallFriendsFor(a); } catch (e) {}
    const src = (window.FRIEND_ACTIVITY || []).filter(f => f && f.album === a.album && f.artist === a.artist);
    const roster = [...new Set((window.FRIEND_ACTIVITY || []).map(f => f.user))];
    const rnd = typeof seedRand === 'function' ? seedRand('dsfr::' + a.album + '::' + a.artist) : Math.random;
    const later = roster.filter(u => !F.listened.includes(u) && rnd() < 0.22).slice(0, 3);
    const M = new Map();
    const get = u => { if (!M.has(u)) M.set(u, { user: u, did: new Set() }); return M.get(u); };
    src.forEach(f => { const p = get(f.user); if (+f.rating > 0) p.rating = +f.rating; if (f.quote) { p.quote = String(f.quote).replace(/^"|"$/g, ''); p.did.add('review'); } else if (+f.rating > 0) p.did.add('rated'); if (f.ago) p.ago = f.ago; });
    F.reviewed.forEach(u => get(u).did.add('review'));
    F.listened.forEach(u => get(u).did.add('listened'));
    F.favorited.forEach(u => get(u).did.add('fav'));
    later.forEach(u => get(u).did.add('later'));
    /* MORE FRIEND REVIEWS (Eric 12-04: "can we have more reviews lmao its
       devoid of reviews from friends"). FRIEND_ACTIVITY only reviews a handful
       of albums, so about half the friends who listened (at least two) get a
       review, seeded per album: the words and score are the album's own
       review list (revsFor), each used once. MOCK. */
    let pool = [];
    try { pool = typeof revsFor === 'function' ? revsFor(a).filter(r => r && r.text) : []; } catch (e) {}
    const AGO = ['2h', '5h', '9h', '1d', '2d', '3d', '5d', '1w', '2w'];
    let used = 0;
    [...M.values()].filter(p => p.did.has('listened') && !p.quote).forEach((p, n) => {
      if (used >= pool.length || (n >= 2 && rnd() >= 0.5)) return;
      const r = pool[used++];
      p.quote = String(r.text).replace(/^"|"$/g, '');
      p.rating = p.rating || +r.rating || 0;
      p.ago = p.ago || AGO[Math.floor(rnd() * AGO.length)];
      p.did.add('review');
    });
    const rank = p => p.did.has('review') ? 0 : p.did.has('rated') ? 1 : p.did.has('fav') ? 2 : p.did.has('listened') ? 3 : 4;
    return [...M.values()].sort((x, y) => rank(x) - rank(y));
  }
  const frPic = u => { try { return typeof feedFace === 'function' ? feedFace(u) : ''; } catch (e) { return ''; } };
  /* THE FRIENDS' BUBBLES (csharp-beta, Eric 12-26: "up to two friends before it shows
     the +"). One button, a column: two faces, then +N. placeFriends sets its spot. The
     12-04 ring round the CD (and its orbit) is in git before this. */
  function friendsColHtml(a, i) {
    const P = friendsOn(a);
    if (!P.length) return '';
    const more = P.length - 2;
    return `<button class="ds-friends" aria-label="What your friends did with this album" onclick="event.stopPropagation(); sdDoomFriends(${i})">
      ${P.slice(0, 2).map(p => `<span class="ds-fr-face" style="background-image:url('${esc(frPic(p.user))}')"></span>`).join('')}${more > 0 ? `<span class="ds-fr-face ds-fr-more">+${more}</span>` : ''}
    </button>`;
  }
  /* QUICK REVIEW (csharp-beta, Eric 12-26): under the friends, its bottom level with the
     Reviews icon's (placeFriends). Opens the log sheet for this album: score + review. */
  const qrevHtml = i => `<button class="ds-rbtn ds-orbit ds-qrev" aria-label="Quick review" onclick="event.stopPropagation(); sdDoomReview(this, ${i})">${ICO.qrev}</button>`;
  /* THE FRIENDS POPUP: the reviews sheet's chrome (+ .ds-fsheet). Its top row sorts
     it (12-26): Reviews · Favorite · Listened · Listen later, each with its count. */
  const FR_TABS = [
    ['review', 'Reviews', '', 'No reviews from friends yet'],
    ['fav', 'Favorited', 'heart', 'No friends have favorited this yet'],
    ['listened', 'Listened', 'ear', 'No friends have listened to this yet'],
    ['later', 'Listen later', 'clock', 'No friends have saved this for later yet'],
  ];
  const frIn = (p, t) => t === 'review' ? p.did.has('review') || p.did.has('rated') : p.did.has(t);
  window.sdDoomFriends = function (i) {
    const a = DS.list[i]; if (!a || !DS.root) return;
    let sh = DS.root.querySelector('.ds-fsheet');
    if (!sh) {
      DS.root.insertAdjacentHTML('beforeend', `<div class="ds-rsheet ds-fsheet" hidden>
        <div class="ds-rscrim" onclick="event.stopPropagation(); sdDoomFriendsClose()"></div>
        <div class="ds-rpanel">
          <div class="ds-gnub" onclick="sdDoomFriendsClose()"></div>
          <div class="ds-fr-tabs" role="tablist" aria-label="Friends on this album"></div>
          <div class="ds-rbody ds-fbody"></div>
        </div></div>`);
      sh = DS.root.querySelector('.ds-fsheet');
    }
    sh.querySelector('.ds-rpanel')._album = a;   // as the reviews sheet does, for anything that reads the host's album
    sh._on = { a, P: friendsOn(a) };
    const first = FR_TABS.find(t => sh._on.P.some(p => frIn(p, t[0]))) || FR_TABS[0];   // Reviews, unless nobody wrote one
    window.sdDoomFriendsTab(first[0]);
    sh.hidden = false;
    requestAnimationFrame(() => sh.classList.add('open'));
    haptic();
  };
  window.sdDoomFriendsTab = function (tab) {
    const sh = DS.root && DS.root.querySelector('.ds-fsheet');
    if (!sh || !sh._on) return;
    const { a, P } = sh._on, rec = { image: a.image, album: a.album, artist: a.artist, year: a.year };
    sh.querySelector('.ds-fr-tabs').innerHTML = FR_TABS.map(([id, label, ico]) =>
      `<button class="ds-fr-tab${id === tab ? ' on' : ''}" role="tab" aria-selected="${id === tab}" aria-label="${label}" onclick="event.stopPropagation(); sdDoomFriendsTab('${id}')">${ico ? ICO[ico] : `<b>${label}</b>`}<i>${P.filter(p => frIn(p, id)).length}</i></button>`).join('');
    /* REVIEWS AS THE ALBUM PAGE DRAWS THEM (Eric 12-04): each friend's review is
       populateReviewList's card — revCardHtml with the same flags, a REV_INDEX
       entry under its own key so the like, the thread and the review popup all
       work. Everyone else is a compact row: face, name, their score. */
    const L = P.filter(p => frIn(p, tab));
    const revs = tab === 'review' ? L.filter(p => p.quote) : [], rest = L.filter(p => !revs.includes(p));
    const seed = typeof seedRand === 'function' ? k => seedRand(k)() : () => Math.random();
    const cards = revs.map(p => {
      const key = 'dsfr::' + a.album + '::' + p.user;
      const likes = 2 + Math.floor(seed('dsfrl::' + key) * 40), comments = Math.floor(seed('dsfrc::' + key) * 6);
      if (typeof REV_INDEX !== 'undefined') REV_INDEX[key] = { key, album: a, name: p.user, rating: p.rating || 4, text: p.quote, ago: p.ago || '', likes, comments };
      return typeof revCardHtml === 'function' ? revCardHtml({
        key, cls: 'v3-rev-card--page v3-rev-card--split', split: true, record: rec, name: p.user, face: frPic(p.user), ago: p.ago || '',
        rating: p.rating || 4, text: p.quote, likes, comments, timeRight: true, actsTop: true,
        previewTotal: comments && typeof cmtCount === 'function' ? cmtCount(key, comments) : 0,
      }) : '';
    }).join('');
    const rows = rest.map(p => `
      <div class="ds-fr-row" data-user="${esc(p.user)}" onclick="sdPerson(this, event)">
        <span class="ds-fr-av" style="background-image:url('${esc(frPic(p.user))}')"></span>
        <b>${esc(p.user)}</b>${p.rating ? `<span class="ds-fr-score">${(+p.rating).toFixed(1)}</span>` : ''}
      </div>`).join('');
    const body = sh.querySelector('.ds-fbody');
    body.innerHTML = (cards ? `<div class="v3-rev-list">${cards}</div>` : '') + rows
      || `<div class="ds-fr-none">${FR_TABS.find(t => t[0] === tab)[3]}</div>`;
    const l = body.querySelector('.v3-rev-list');
    if (l && typeof markLongReviews === 'function') { markLongReviews(l); setTimeout(() => markLongReviews(l), 320); }
    body.scrollTop = 0;
  };
  window.sdDoomFriendsClose = function () {
    const sh = DS.root && DS.root.querySelector('.ds-fsheet');
    if (!sh || sh.hidden) return;
    sh.classList.remove('open');
    setTimeout(() => { if (!sh.classList.contains('open')) sh.hidden = true; }, 280);
  };
  /* Down the wall the icons aren't on (12-26): the first face's top level with the top of
     the DRAWN heart (its path starts 15% down its box), 8px up (Eric), as far in as the icons are + 3px (Eric). */
  function placeFriends(card, k, scale, inset) {
    const fr = card.querySelector('.ds-friends'), h = card.querySelector('.ds-rail .ds-fav svg');
    const PAD = 10, left = DS.side !== 'left';   // PAD = .ds-friends' finger room
    const q = card.querySelector('.ds-qrev'), qi = q && q.querySelector('svg'), rv = card.querySelector('.ds-rail .ds-cmt svg');
    if (qi && rv) {                               // there even when no friend is on this album
      const b = rv.getBoundingClientRect();
      if (b.height) {
        const w = b.width / scale, x = (inset + 18 - w / 2 - PAD).toFixed(1) + 'px';   // 18 = 3 + half a 30px face: centred under them
        q.style.top = ((b.bottom - k.top) / scale - b.height / scale - PAD).toFixed(1) + 'px';
        q.style.left = left ? x : 'auto';
        q.style.right = left ? 'auto' : x;
      }
    }
    if (!fr || !h) return;
    const r = h.getBoundingClientRect(); if (!r.height) return;
    fr.style.top = ((r.top + r.height * .15 - k.top) / scale - PAD - 8).toFixed(1) + 'px';
    fr.style.left = left ? (inset + 3 - PAD).toFixed(1) + 'px' : 'auto';
    fr.style.right = left ? 'auto' : (inset + 3 - PAD).toFixed(1) + 'px';
  }

  function cardHtml(a, i) {
    const d = draftOf(a);
    return `
      <section class="ds-card" data-i="${i}">
        <div class="ds-bg" data-bg="${esc(a.image)}"></div>
        <div class="ds-main">
          <div class="ds-score${d.rating > 0 ? ' is-mine' : ''}" onclick="event.stopPropagation()">${scoreInner(a, d)}</div>
          <div class="ds-cd" onclick="event.stopPropagation(); sdDoomToggle(${i})">
            <div class="ds-disc" style="background-image:url('${esc(a.image)}')"><span class="ds-hole"></span></div>
            <span class="ds-pause" aria-hidden="true"></span>
          </div>
          <div class="ds-title">
            <div class="ds-album"><span class="ds-link" onclick="event.stopPropagation(); sdDoomOpenAlbum(${i}, 'album')">${esc(a.album)}</span>${a.year ? `<span class="ds-year">${esc(a.year)}</span>` : ''}</div>
            <div class="ds-artist"><span class="ds-link" onclick="event.stopPropagation(); sdDoomOpenAlbum(${i}, 'artist')">${esc(a.artist)}</span></div>
            ${window.SD_MAP && a._why ? `<div class="ds-why">${esc(a._why)}</div>` : ''}
          </div>
          <div class="ds-songs-hd"><span class="ds-songs-lbl">Songs</span><div class="ds-ssw">${songSortHtml()}</div>${svcsHtml(i)}</div>
          <ol class="ds-tracks"><li class="ds-tr-msg">Loading songs…</li></ol>
        </div>
        ${railHtml(i, d)}
        ${friendsColHtml(a, i)}
        ${qrevHtml(i)}
        <canvas class="ds-viz" aria-hidden="true"></canvas>
      </section>`;
  }

  function paintTracks(card, list) {
    const ol = card.querySelector('.ds-tracks');
    if (!ol) return;
    if (!list) { ol.innerHTML = '<li class="ds-tr-msg">No preview for this one</li>'; return; }
    const a = DS.list[+card.dataset.i];
    // The saved drafts ONCE for the whole list (11-18): songFav / songLikes each parse the store, twice a song.
    let drafts = {}; try { drafts = logDrafts(); } catch (e) {}
    const fav = t => !!(drafts[logKey(songSubj(a, t))] || {}).fav;
    ol.innerHTML = ordered(list).map(t => `
      <li class="ds-tr${t.preview ? '' : ' none'}" data-n="${t.n}">
        <span class="ds-tr-n">${t.pos}</span><span class="ds-tr-t">${esc(t.title)}</span>
        <button class="ds-tr-like${fav(t) ? ' on' : ''}" data-n="${t.n}" aria-label="Like this song">${HEART}<span>${(Math.max(3, Math.round((t.rank || 0) / 240)) + (fav(t) ? 1 : 0)).toLocaleString('en-US')}</span></button>
        <span class="ds-tr-d">${fmtT(t.dur)}</span>
      </li>`).join('');
    ol.scrollTop = 0;
    fadeTracks(ol);
    alignRail(card);
    if (+card.dataset.i === DS.active && DS.track >= 0) paintTrack(card, DS.track);
  }

  /* The streaming icons' TOP lines up with the top of the first song's length
     (round 12). Measured, not hard-coded: the stack is centred, so where the
     songs land depends on the screen. Rects are divided by the frame's scale
     (the desktop viewer shrinks the phone) before becoming a CSS offset. */
  function alignRail(card) {
    if (card.classList.contains('is-far')) { card._stale = true; return; }   // put away: measured when it comes back (nearObs)
    if (+card.dataset.i === DS.active) requestAnimationFrame(placeFixCd);
    const scale0 = card.getBoundingClientRect().height / (card.offsetHeight || 1) || 1;
    /* Like · Listened · Later are centred on the CD (round 25), so both rails
       sit beside the disc; the streaming icons and the left rail are then
       lined up from there, as before. */
    /* (11-23 two wall-aligned columns, Reviews · Share on the left — replaced
       11-24 by the one right-hand column below.) */
    const rail = card.querySelector('.ds-rail'), cdEl = card.querySelector('.ds-cd');
    if (rail && cdEl) {
      /* ONE COLUMN ON THE RIGHT, AGAIN (csharpuser, Eric 11-24: "put all the
         icons on the right side again with the top matching the top of the
         cd"). Like · Listened · Later · Reviews · Share stand in one column
         EDGE px in from the right wall; the first icon's top sits level with
         the disc's top and each row follows at its natural pitch. The disc
         stays centred and only shrinks if it would reach the column. */
      const SPOTS = [['.ds-fav', 0], ['.ds-listened', 1], ['.ds-later', 2], ['.ds-share', 3], ['.ds-cmt', 4]];
      const GAP = 16;                               // space between one icon and the next (14 → 18, Eric 11-25; 18 → 16, 11-30)
      const k = card.getBoundingClientRect();
      let c = cdEl.getBoundingClientRect();
      if (c.height) {
        SPOTS.forEach(([sel]) => { const b = rail.querySelector(sel); if (b) b.classList.add('ds-orbit'); });   // measure at their column size
        const W = card.offsetWidth;
        const btns = SPOTS.map(([sel]) => rail.querySelector(sel));
        const half = Math.max(...btns.map(b => b ? b.offsetWidth / 2 : 0));
        const EDGE = half + 10;                     // right wall → column centre: the icons sit 10px off the wall (11-24)
        const Rmax = W / 2 - EDGE - half - 8;       // the disc stops 8px short of the widest label
        cdEl.style.maxWidth = '';
        c = cdEl.getBoundingClientRect();
        if (c.width / 2 / scale0 > Rmax) { cdEl.style.maxWidth = (2 * Rmax).toFixed(1) + 'px'; c = cdEl.getBoundingClientRect(); }
        rail.style.bottom = 'auto'; rail.style.transform = 'none';
        rail.style.top = ((c.top - k.top) / scale0).toFixed(1) + 'px';
        const rr = rail.getBoundingClientRect();
        const railLeft = (rr.left - k.left) / scale0;
        const top0 = (c.top - rr.top) / scale0;     // the disc's top, in the rail's px
        const STEP = Math.max(...btns.map(b => { const v = b && b.querySelector('svg'); return v ? v.getBoundingClientRect().height / scale0 : 0; })) + GAP;   // icon to icon (Reviews' count doesn't stretch it)
        SPOTS.forEach(([sel, row], n) => {
          const btn = btns[n], ico = btn && btn.querySelector('svg');
          if (!btn || !ico) return;
          const ib = ico.getBoundingClientRect(), bb = btn.getBoundingClientRect();   // an <svg> has no offsetTop
          const colX = DS.side === 'left' ? EDGE : W - EDGE;   // the one-hand switch (11-25)
          btn.style.left = (colX - railLeft - btn.offsetWidth / 2).toFixed(1) + 'px';
          btn.style.top = (top0 - (ib.top - bb.top) / scale0 + row * STEP + (row > 1 ? 2 : 0)).toFixed(1) + 'px';   // 2px more between Listened and Listen later (12-26)
        });
        /* CENTRED ON THE DISC (Eric 11-24: "center the icons with the verticality
           of the cd"). The whole column — like count on top to review count at
           the bottom — gets its middle on the disc's middle. */
        const capT = btns[0] && btns[0].querySelector('svg'), capB = btns[4] && btns[4].querySelector('svg');   // icons only: the counts are hidden until pressed (11-24)
        if (capT && capB) {
          const mid = (capT.getBoundingClientRect().top + capB.getBoundingClientRect().bottom) / 2;
          const dy = (c.top + c.height / 2 - mid) / scale0;
          btns.forEach(b => { if (b) b.style.top = (parseFloat(b.style.top) + dy).toFixed(1) + 'px'; });
        }
        { const h = btns[0] && btns[0].querySelector('svg'); placeFriends(card, k, scale0, EDGE - (h ? h.getBoundingClientRect().width / scale0 / 2 : half)); }
      }
    }
    const lr = card.querySelector('.ds-lrail'), lis = card.querySelector('.ds-listened'), rv = lr && lr.querySelector('.ds-cmt');
    if (lr && lis && rv) {                          // Share on Like's row, Reviews on Listened's, Review on Later's
      const cur = parseFloat(lr.style.top) || 0;
      lr.style.top = (cur + (lis.getBoundingClientRect().top - rv.getBoundingClientRect().top) / scale0).toFixed(1) + 'px';
    }
  }
  window.addEventListener('resize', () => {
    if (DS.scroller) DS.scroller.querySelectorAll('.ds-card').forEach(c => { if (c._prep) { fitTitle(c); alignRail(c); } });
  });
  /* ONE-HAND SWITCH (csharpdeveloper, Eric 11-25: "a switch button … that lets
     u move the icons to the other side so you can use it with one hand").
     Moves Like · Listened · Later · Share · Reviews to the left wall and back;
     the streaming icons stay by the songs. Remembered in sd-doom-side. */
  window.sdDoomSide = function () {
    DS.side = DS.side === 'left' ? 'right' : 'left';
    try { localStorage.setItem('sd-doom-side', DS.side); } catch (e) {}
    if (!DS.root) return;
    DS.root.classList.toggle('ds-left', DS.side === 'left');
    // (12-11) no Left/Right word any more: the arrow turns to the other wall (CSS, on .ds-left)
    const live = cardAt(DS.active);
    const was = live ? railSpots(live) : null;     // where the column stood, before it moves
    if (DS.scroller) DS.scroller.querySelectorAll('.ds-card').forEach(c => { if (c._prep) alignRail(c); });
    if (live && was) flyRail(live, was);
    if (live) live.querySelectorAll('.ds-friends, .ds-qrev').forEach(fr => fr.animate && fr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' }));   // on their new wall
    haptic();
  };
  /* V-FORMATION CROSSING (csharpdeveloper, Eric 11-30: "slides behind the cd in
     a staggered v shape kind of like birds"). Only the card on screen animates.
     Each icon (1) closes up toward Listen later, the middle one, without
     touching, (2) flies across behind the CD, and (3) spreads back out to its
     normal spot. Later leaves first, then the two beside it, then the outer
     two, so the column flies as a V with Later at the point. Done with
     transforms on top of the new left/top that alignRail already set, so the
     end state is exactly the normal layout. */
  const RAIL_ORDER = ['.ds-fav', '.ds-listened', '.ds-later', '.ds-share', '.ds-cmt'];
  function railSpots(card) {
    return RAIL_ORDER.map(sel => { const b = card.querySelector('.ds-rail ' + sel);
      return b ? { l: parseFloat(b.style.left) || 0, t: parseFloat(b.style.top) || 0 } : null; });
  }
  function flyRail(card, was) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const now = railSpots(card), mid = now[2];
    if (!mid) return;
    /* (11-30 later, Eric: "more fluid and not staggered … like curves not
       straight lines") One continuous curve per icon instead of three
       straight legs: across on a smooth ease-in-out, while the pull toward
       Later swells and fades on a sine arc, so each path bows in and back
       out. The V is softer: a small overlapping lead, not separate steps. */
    const SQUEEZE = 0.45, DUR = 533, STAGGER = 29, N = 32;   // 35% faster (Eric 12-01; was 820 / 45)
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    RAIL_ORDER.forEach((sel, n) => {
      const b = card.querySelector('.ds-rail ' + sel), a = was[n], z = now[n];
      if (!b || !a || !z) return;
      const dx = a.l - z.l, dy = a.t - z.t;
      const cy = (mid.t - z.t) * (1 - SQUEEZE);      // toward Later's row, still apart
      const frames = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, e = ease(t);
        const x = dx * (1 - e), y = dy * (1 - e) + cy * Math.sin(Math.PI * t);
        frames.push({ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)` });
      }
      if (b._fly) b._fly.cancel();
      b._fly = b.animate(frames, { duration: DUR, delay: Math.abs(n - 2) * STAGGER, fill: 'backwards', easing: 'linear' });
      b._fly.onfinish = () => { b._fly = null; };
    });
  }

  function prep(card) {
    if (!card || card._prep) return;
    card._prep = true;
    if (DS.prepObs) DS.prepObs.unobserve(card);
    card.classList.remove('is-far');
    tint(card, DS.list[+card.dataset.i]);
    fitTitle(card);
    alignRail(card);
  }
  function prepAround(i) { for (let k = i - 1; k <= i + 1; k++) prep(cardAt(k)); }

  /* A long album name steps its font down until it fits in two lines of the
     column between the rails (round 19); .ds-album's 2-line clamp catches
     anything still too long at the floor size. */
  const TITLE_MAX = 20, TITLE_MIN = 13;
  function fitTitle(card) {
    const el = card.querySelector('.ds-album');
    if (!el) return;
    let fs = TITLE_MAX;
    el.style.fontSize = fs + 'px';
    while (fs > TITLE_MIN && el.scrollHeight > fs * 1.2 * 2 + 2) { fs -= 1; el.style.fontSize = fs + 'px'; }
  }

  // Five rows show; the list fades out at the bottom while there is more below it.
  function fadeTracks(ol) {
    ol.classList.toggle('has-more', ol.scrollTop + ol.clientHeight < ol.scrollHeight - 2);
  }

  /* ── colours: the cover's palette, as the bento does ──────────────────── */
  function tint(card, a) {
    if (typeof computeAlbumColors !== 'function') return;
    computeAlbumColors(a.image).then(c => {
      if (!c) return;
      card.style.setProperty('--ds-accent', c.accent);
      card.style.setProperty('--ds-base', c.box1color);
      card.style.setProperty('--ds-star', c.star || c.accent);
      card.classList.add('tinted');
      if (+card.dataset.i === DS.active) placeFixCd();
    });
  }

  const hasPreview = l => !!(l && l.some(t => t.preview));
  // Take album j's card out of the feed. One you've already scrolled past stays
  // (removing it would shift the page under you); the one on screen goes and
  // the next slides into its place.
  function prune(j) {
    if (!DS.root || j < DS.active) return;
    const c = cardAt(j);
    if (!c) return;
    if (c.offsetTop < DS.scroller.scrollTop - 1) return;   // on a promo DS.active is -2, so the line above let cards ABOVE it go and the page jumped (12-26)
    if (DS.obs) DS.obs.unobserve(c);
    const wasActive = j === DS.active;
    c.remove();
    if (onMap()) SD_MAP.off(DS.given.indexOf(DS.list[j]));
    if (wasActive) {
      DS.onCard = null;                                 // it had no preview: not you skipping it
      DS.active = -2;                                   // not -1: the next disc should still spin in
      const nextCard = [...DS.scroller.querySelectorAll('.ds-card')].find(x => +x.dataset.i > j);
      if (nextCard) setActive(+nextCard.dataset.i);
    }
    const ahead = [...DS.scroller.querySelectorAll('.ds-card')].filter(x => +x.dataset.i > DS.active).length;
    if (ahead < 3) appendBatch();
  }

  function appendBatch(count) {
    if (DS.root && DS.list.length - DS.shown < 12) discover();   // never run dry: related artists (11-30)
    const from = DS.shown, to = Math.min(DS.list.length, from + (count || BATCH));
    if (from >= to) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = DS.list.slice(from, to).map((a, k) => cardHtml(a, from + k)).join('');
    /* LAZY PREP (csharpdeveloper, Eric 11-18: "when u go back from album it lags
       A LOT"). Every card used to be tinted (a canvas pass over its cover),
       title-fitted and rail-aligned the moment it was added — a dozen forced
       layouts each, interleaved with the next card's insert — and Back's resume
       adds every card up to the one you left: ~275ms in one block. Now the cards
       go in as ONE insert and each is prepared only as it nears the screen
       (DS.prepObs, 1.5 screens ahead), or at once when it is the one you land on
       (prepAround, from build). */
    const frag = document.createDocumentFragment();
    const cards = [...tmp.children];
    cards.forEach(card => { if (DS.nearObs) card.classList.add('is-far'); frag.appendChild(card); });
    DS.scroller.appendChild(frag);
    cards.forEach(card => { DS.obs.observe(card); if (DS.nearObs) DS.nearObs.observe(card); if (DS.prepObs) DS.prepObs.observe(card); else prep(card); });
    DS.shown = to;
    sprinkle();
    if (DS.active >= 0) cullBgs(DS.scroller, '.ds-bg', DS.active);
    // warm the next couple of tracklists so the songs are there on arrival
    /* NO PREVIEW, NO CARD (round 23: "its weird to get recommended something
       and it says preview not available"). Every new card's songs are asked
       for now, and a card whose album turns out to have no preview at all is
       taken out before you reach it (prune). Deezer calls are paced by dz(). */
    const tok = DS.buildTok;
    DS.list.slice(from, to).forEach((a, k) => sureTracks(a).then(l => { if (tok === DS.buildTok && DS.list[from + k] === a && !hasPreview(l)) prune(from + k); }));
    DS.list.slice(from, to).forEach(a => { const im = new Image(); im.src = a.image; });   // covers warm before they spin in
  }

  /* ── playback + volume ────────────────────────────────────────────────── */
  function audio() {
    if (!DS.audio) {
      const a = new Audio();
      a.preload = 'auto';
      a.crossOrigin = 'anonymous';           // needed for the GainNode route (see the header)
      a.setAttribute('playsinline', '');
      a.addEventListener('ended', () => nextSong());
      a.addEventListener('playing', () => { if (!DS.held) paintPlaying(true); });   // held: only the silent unlock clip
      a.addEventListener('pause', () => paintPlaying(false));
      DS.audio = a;
    }
    return DS.audio;
  }
  // Inside a tap only: build (once) and wake the GainNode route.
  function wakeVolume() {
    const el = audio();
    if (!DS.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        const ctx = new AC();
        const gain = ctx.createGain();
        const an = ctx.createAnalyser();          // before the gain: the levels don't follow the volume
        an.fftSize = 256; an.smoothingTimeConstant = 0.72;
        ctx.createMediaElementSource(el).connect(an);
        an.connect(gain);
        gain.connect(ctx.destination);
        DS.ctx = ctx; DS.gain = gain; DS.an = an; DS.bins = new Uint8Array(an.frequencyBinCount);
      } catch (e) { DS.ctx = null; DS.gain = null; }
    }
    if (DS.ctx && DS.ctx.state !== 'running') DS.ctx.resume().catch(() => {});
    applyVolume();
  }
  function applyVolume() {
    const el = audio();
    if (DS.gain) { DS.gain.gain.value = DS.vol; el.volume = 1; }
    else el.volume = DS.vol;
  }

  /* THE LEVEL LINE (round 13) — the progress line along the card's bottom
     edge. Ahead of the playhead it is the old flat grey line. Behind it is a
     filled area in the album's colour whose top edge is a smooth vector line:
     at each point along the line it holds the loudness the song had when the
     playhead passed there, so the peaks stay put and the area grows as the
     preview plays through. Levels are an average of the AnalyserNode's
     spectrum, recorded per slot (LV_N across the width) and reset per song.
     Without an analyser it is a plain progress bar. */
  const LV_N = 160, LINE_H = 2;
  function lvReset() { DS.lv = new Float32Array(LV_N); DS.lvAt = -1; DS.parts = []; }
  function lvLevel() {
    if (!DS.an || !DS.bins) return 0;
    DS.an.getByteFrequencyData(DS.bins);
    const n = Math.floor(DS.bins.length * 0.7);
    let sum = 0;
    for (let k = 1; k < n; k++) sum += DS.bins[k];
    return sum / ((n - 1) * 255);                   // raw loudness; drawViz scales it per song
  }
  /* Round 14 (Eric: "the vector shape sucks ... it can be stylized ...
     a dot effect at the peaks so it sprinkles upwards ... point clouds or
     fluid"): the played part is a LIQUID ribbon — the recorded levels
     smoothed hard (moving average, then Catmull-Rom curves), a slow ripple
     running along its top so it never sits still, a gradient fill and a soft
     glow — and the playhead throws SPARKS: little dots that rise, drift and
     fade, more of them the louder the moment. Old peaks shed the odd spark
     too, so the whole line breathes. Accuracy was traded for feel on purpose.
     The canvas is taller than the line (.ds-viz) to give the sparks air;
     reduce motion keeps the ribbon and drops the sparks and the ripple. */
  const SPARK_MAX = 160;
  function drawViz() {
    // The screen under the feed was replaced (a re-render): take the feed and its audio down with it.
    if (DS.root && !DS.root.isConnected) { window.sdDoomClose(); return; }
    DS.raf = requestAnimationFrame(drawViz);
    const card = cardAt(DS.active), cv = card && card.querySelector('.ds-viz');
    if (!cv) return;
    /* The canvas's size is read when the card changes (or every ~2s), not every
       frame: clientWidth forces a layout, and while cards were being added it
       paid for all of them, every frame (11-18, the Back lag). */
    if (cv !== DS.vizCv || !(DS.vizN = (DS.vizN || 0) + 1) || DS.vizN % 120 === 0) { DS.vizCv = cv; DS.vizW = cv.clientWidth; DS.vizH = cv.clientHeight; }
    const dpr = window.devicePixelRatio || 1, W = DS.vizW, H = DS.vizH;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!DS.lv) lvReset();
    const calm = document.documentElement.classList.contains('sd-reduce-motion');
    const el = DS.audio, playing = !!(el && !el.paused);
    const prog = el && el.duration ? Math.min(1, el.currentTime / el.duration) : 0;
    const at = Math.min(LV_N - 1, Math.floor(prog * LV_N));
    let now = 0;
    if (playing && at >= 0) {
      now = lvLevel();
      const from = DS.lvAt < 0 || DS.lvAt > at ? at : DS.lvAt + 1;
      for (let k = from; k <= at; k++) DS.lv[k] = Math.max(DS.lv[k], now);
      DS.lvAt = at;
    }
    const star = card.style.getPropertyValue('--ds-star') || '#e8a83c';
    const base = H - LINE_H;                          // the line's top edge
    const px = prog * W;
    // ahead: the flat grey line
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(px, base, W - px, LINE_H);

    // recorded levels → this song's own range → smoothed heights
    const last = Math.max(0, Math.ceil(prog * LV_N) - 1);
    let lo = 1, hi = 0;
    for (let k = 0; k <= last; k++) { const v = DS.lv[k]; if (v > 0) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    const span = Math.max(0.04, hi - lo), ROOM = 13;   /* 28 → 13: a shorter line under the nav (csharpdeveloper 11-09) */
    const norm = v => v > 0 ? Math.min(1, (v - lo) / span) : 0;
    const raw = [];
    for (let k = 0; k <= last; k++) raw.push(DS.lv[k] > 0 ? 0.24 + 0.76 * Math.pow(norm(DS.lv[k]), 1.15) : 0);
    const sm = raw.map((_, k) => {                    // 7-wide moving average: soft hills, not spikes
      let s2 = 0, n = 0;
      for (let j = Math.max(0, k - 3); j <= Math.min(raw.length - 1, k + 3); j++) { s2 += raw[j]; n++; }
      return s2 / n;
    });
    const t = performance.now() / 1000;
    const pts = [];
    const STEP = 3;                                   // every 3rd slot is a curve point
    for (let k = 0; k < sm.length; k += STEP) {
      const x = Math.min(px, (k + 0.5) * W / LV_N);
      const ripple = calm ? 0 : Math.sin(x * 0.07 - t * 3.2) * 1.2 * sm[k];
      pts.push([x, base - sm[k] * ROOM + ripple]);
    }
    if (px > 0) {
      const endY = base - (sm.length ? sm[sm.length - 1] : 0) * ROOM;
      pts.push([px, endY]);
      // the ribbon: Catmull-Rom through the points, closed down to the baseline
      const edge = new Path2D();                    // the curve alone (stroked as the glowing top edge)
      edge.moveTo(0, pts[0][1]);
      for (let k = 0; k < pts.length - 1; k++) {
        const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
        edge.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
                           p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
      }
      const path = new Path2D(edge);                // …and closed down to the baseline as the body
      path.lineTo(px, H); path.lineTo(0, H); path.closePath();
      const grad = g.createLinearGradient(0, base - ROOM, 0, H);
      grad.addColorStop(0, star);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = 0.35; g.fillStyle = star; g.fill(path);      // the body
      g.globalAlpha = 0.85; g.fillStyle = grad; g.fill(path);      // brighter toward the crest
      g.globalAlpha = 1; g.shadowColor = star; g.shadowBlur = 8;
      g.strokeStyle = star; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke(edge);
      g.restore();
      // a solid line along the bottom so the played length still reads as progress
      g.fillStyle = star;
      g.fillRect(0, base, px, LINE_H);
      // the playhead: a small bright bead
      g.beginPath(); g.arc(px, DS.scrubbing ? base + LINE_H / 2 : endY, DS.scrubbing ? 5 : 2.2, 0, Math.PI * 2);
      g.fillStyle = '#fff'; g.globalAlpha = 0.9; g.fill(); g.globalAlpha = 1;
    }

    // sparks: born at the playhead on loud moments, the odd one off an old peak
    const P = DS.parts;
    if (!calm && playing) {
      if (sm.length > 6 && Math.random() < 0.25 && P.length < SPARK_MAX) {
        const k = Math.floor(Math.random() * sm.length);
        if (sm[k] > 0.55) P.push({ x: (k + 0.5) * W / LV_N, y: base - sm[k] * ROOM, vx: (Math.random() - 0.5) * 0.3,
                                   vy: -(0.25 + Math.random() * 0.5), life: 0.8, r: 0.6 + Math.random() });
      }
    }
    g.fillStyle = star;
    for (let k = P.length - 1; k >= 0; k--) {
      const q = P[k];
      q.x += q.vx; q.y += q.vy; q.vy *= 0.985; q.life -= 0.012;
      if (q.life <= 0 || q.y < 0) { P.splice(k, 1); continue; }
      g.globalAlpha = Math.min(1, q.life * 1.4);
      g.beginPath(); g.arc(q.x, q.y, q.r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }

  const cardAt = i => DS.scroller && DS.scroller.querySelector(`.ds-card[data-i="${i}"]`);

  function paintPlaying(on) {
    DS.scroller && DS.scroller.querySelectorAll('.ds-card.is-playing').forEach(c => c.classList.remove('is-playing'));
    const c = cardAt(DS.active);
    if (c && on) c.classList.add('is-playing');
    if (DS.root) DS.root.classList.toggle('is-playing', !!(c && on));   // the fixed CD spins
  }

  /* THE CD STAYS (round 20). Eric: swiping sent everything up at once and it
     was a lot. So there is ONE CD, .ds-fixcd, laid over the feed at the CD's
     place; the pages (background, score, title, songs) still swipe underneath,
     and each card's own disc is only an invisible spacer + tap target. When
     the album changes the old disc spins out and fades while the new one
     spins and fades in (.ds-fx.in / .out). Its box is read off the ACTIVE
     card's spacer (relative to the card, which fills the feed when snapped),
     so a two-line title nudging the CD a few px is followed with a glide. */
  function placeFixCd() {
    const fx = DS.root && DS.root.querySelector('.ds-fixcd'), c = cardAt(DS.active);
    const cd = c && c.querySelector('.ds-cd');
    if (!fx || !cd) return;
    const scale = c.getBoundingClientRect().height / (c.offsetHeight || 1) || 1;
    const cr = c.getBoundingClientRect(), r = cd.getBoundingClientRect();
    if (!r.width) return;
    fx.style.left = ((r.left - cr.left) / scale).toFixed(1) + 'px';
    fx.style.top = ((r.top - cr.top) / scale).toFixed(1) + 'px';
    fx.style.width = fx.style.height = (r.width / scale).toFixed(1) + 'px';
    ['--ds-base', '--ds-star', '--ds-accent'].forEach(v => { const x = c.style.getPropertyValue(v); if (x) fx.style.setProperty(v, x); });
    // ⚠ The FIRST placement must not animate (it would grow from 0 and Back's
    // cover glide would land on a dot): apply, flush, then turn the glide on.
    if (!fx.classList.contains('placed')) { void fx.offsetWidth; fx.classList.add('placed'); }
  }
  /* ⚠ A cover that had not LOADED yet left the disc see-through — just the
     hole and the sheen over the page, i.e. "the album doesn't cover the whole
     CD" (round 22). Now the new disc waits for its image to decode (600ms at
     most) before it spins in, the discs have a dark vinyl base under the
     art, and covers a few cards ahead are warmed in appendBatch. */
  function swapFixCd(a, first) {
    if (!a) return;
    const tok = ++DS.fxTok;
    const im = new Image();
    im.src = a.image;
    const ready = im.decode ? im.decode().catch(() => {}) : Promise.resolve();
    if (first) { swapFixCdNow(a, true); return; }
    Promise.race([ready, new Promise(r => setTimeout(r, 600))]).then(() => { if (tok === DS.fxTok) swapFixCdNow(a, false); });
  }
  function swapFixCdNow(a, first) {
    const fx = DS.root && DS.root.querySelector('.ds-fixcd');
    if (!fx || !a) return;
    const img = `url("${String(a.image).replace(/"/g, '%22')}")`;
    const cur = fx.querySelector('.ds-fx.cur'), nxt = [...fx.querySelectorAll('.ds-fx')].find(e => e !== cur);
    const calm = document.documentElement.classList.contains('sd-reduce-motion');
    if (first || calm) {
      cur.querySelector('.ds-disc').style.backgroundImage = img;
      fx.querySelectorAll('.ds-fx').forEach(e => e.classList.remove('in', 'out'));
      return;
    }
    nxt.querySelector('.ds-disc').style.backgroundImage = img;
    cur.classList.remove('cur', 'in'); cur.classList.add('out');
    nxt.classList.remove('out'); nxt.classList.add('cur', 'in');
    clearTimeout(DS.fxT);
    DS.fxT = setTimeout(() => fx.querySelectorAll('.ds-fx').forEach(e => e.classList.remove('in', 'out')), 560);
  }
  function paintTrack(card, n) {
    card.querySelectorAll('.ds-tr.on').forEach(li => li.classList.remove('on'));
    const li = card.querySelector(`.ds-tr[data-n="${n}"]`);
    if (li) li.classList.add('on');
  }

  /* SWIPE STARTS PAUSED (csharp-beta, Eric 12-30). DS.held: set by a plain open
     (sdDoomOpen), it loads each album's song without starting it, however far you
     swipe. The first play lets go of it (the CD, a song), and from then on
     swiping plays as before. Opened to hear something (goWall) = never held. */
  function playTrack(i, n, startAt, songId) {
    const a = DS.list[i], card = cardAt(i);
    if (!a || !card) return;
    const gen = ++DS.gen;
    const el = audio();
    el.pause();
    sureTracks(a).then(list => {
      if (gen !== DS.gen || !DS.root) return;
      if (!hasPreview(list)) { prune(i); return; }   // nothing to play: the next album takes its place
      if (songId) { const k = list.findIndex(t => t.id === songId && t.preview); if (k >= 0) n = k; }   // a searched song (12-01)
      if (n == null) { const first = list && ordered(list).find(t => t.preview); DS.track = first ? first.n : -1; }
      else DS.track = n;
      paintTracks(card, list);
      const t = list && list[DS.track];
      if (!t || !t.preview) return;
      paintTrack(card, DS.track);
      el.src = t.preview;
      lvReset();                                    // the level line starts over with each song
      if (startAt > 0) el.addEventListener('loadedmetadata', () => { try { el.currentTime = startAt; } catch (e) {} }, { once: true });
      applyVolume();
      if (!DS.held) el.play().catch(() => {});
    });
  }

  function setActive(i) {
    if (i === DS.active) return;
    leaveCard(); DS.onCard = DS.list[i] ? { a: DS.list[i], at: performance.now() } : null;
    if (window.SDRain) { SDRain.hold(false); SDRain.album(DS.list[i]); }
    const fromPromo = !!(DS.root && DS.root.classList.contains('ds-on-promo'));
    if (fromPromo) { DS.root.classList.remove('ds-on-promo'); if (window.SDPromo) SDPromo.blur(); }
    /* back up from a promo to the album you were on: it simply carries on —
       same disc, no spin-in, the song resumes where it paused (12-10) */
    if (fromPromo && i === DS.lastAlbum && DS.audio && DS.track >= 0) {
      DS.active = i; cullBgs(DS.scroller, '.ds-bg', i); placeFixCd(); promoVeil();
      if (!DS.held) { DS.audio.play().catch(() => {}); paintPlaying(true); }
      return;
    }
    DS.lastAlbum = i;
    const first = DS.active === -1;                // a fresh deal (-2 = a pruned card handing over)
    DS.active = i;
    cullBgs(DS.scroller, '.ds-bg', i);
    if (window.SD_MAP) SD_MAP.on(onMap() ? DS.given.indexOf(DS.list[i]) : -1, DS.list[i]); else window.sdFresh.seen(DS.list[i]);
    swapFixCd(DS.list[i], first);
    placeFixCd();
    promoVeil();
    DS.track = -1;
    const r = DS.landing;
    if (r && r.i === i) { DS.landing = null; playTrack(i, r.n, r.t, r.id); }
    else {
      /* swiping fast: the old song stops at once, the new one is only looked up and painted
         when you stay on a card (12-26). A single swipe starts straight away, as before. */
      const now = performance.now(), quick = now - (DS.lastSwipe || 0) < 700;
      DS.lastSwipe = now; clearTimeout(DS.settleT);
      if (quick) { DS.gen++; if (DS.audio) DS.audio.pause(); DS.settleT = setTimeout(() => { if (DS.root && DS.active === i && DS.track === -1) playTrack(i); }, 450); }
      else playTrack(i);
    }
    // Top up the feed — a beat later unless you are already on the last card, so
    // landing (a fresh open, Back's resume) is not paying for the cards after it (11-18).
    if (i >= DS.shown - 3) {
      const tok = DS.buildTok;
      if (i >= DS.shown - 1) appendBatch();
      else setTimeout(() => { if (DS.root && tok === DS.buildTok && DS.active >= DS.shown - 3) appendBatch(); }, 250);
    }
    // the screen behind takes this album's colours too, like the deck does
    const a = DS.list[i], host = DS.root && DS.root.parentElement;
    clearTimeout(DS.tintT);   // it restyles the whole screen: once, when you stop (12-26)
    if (a && host && typeof applyAlbumColorsUrl === 'function') DS.tintT = setTimeout(() => { if (DS.root && DS.active === i) applyAlbumColorsUrl(host, a.image); }, first ? 0 : 500);
  }

  /* When a preview ends, the next song in the list's current order plays
     (round 9: "take you through the songs ... until u swipe"); after the last
     one it wraps to the first. The album only changes on a swipe. */
  function nextSong() {
    const i = DS.active, a = DS.list[i], card = cardAt(i);
    const list = a && cachedTracks(a);
    if (!list || !card) return;
    const ord = ordered(list).filter(t => t.preview);
    if (!ord.length) return;
    const at = ord.findIndex(t => t.n === DS.track);
    const t = ord[(at + 1) % ord.length];
    playTrack(i, t.n);
    const ol = card.querySelector('.ds-tracks'), li = ol && ol.querySelector(`.ds-tr[data-n="${t.n}"]`);
    if (li) ol.scrollTo({ top: Math.max(0, li.offsetTop - 32), behavior: 'smooth' });
  }

  /* ── ARTIST PROMOS (12-10, promos.js) ─────────────────────────────────────
     With the Genres page's switch on, a promo card goes in after every 4th
     album card. sprinkle() walks the feed in order and only ever inserts
     AHEAD of the card on screen (never above you: the page would jump), so it
     is safe to call after each batch and when the switch is turned on. A
     promo on screen (DS.obs, 60%) pauses the album and hides the fixed CD;
     DS.active = -2 so any album card, even the one you came from, takes over
     again on the way out (setActive). */
  const PROMO_EVERY = 4;
  function sprinkle() {
    if (!DS.promos || !window.SDPromo || !DS.scroller) return;
    const kids = [...DS.scroller.children];
    const here = kids.findIndex(k => k.classList.contains('ds-promo') ? k.classList.contains('pm-focus') : +k.dataset.i === DS.active);
    let run = 0;
    kids.forEach((k, at) => {
      if (k.classList.contains('ds-promo')) { run = 0; return; }
      if (!k.classList.contains('ds-card')) return;
      run++;
      const nx = k.nextElementSibling;
      if (run < PROMO_EVERY || !nx || nx.classList.contains('ds-promo') || at < here) return;   // only between two cards, ahead of you
      const t = document.createElement('div');
      t.innerHTML = SDPromo.html(SDPromo.pick());
      const pr = t.firstElementChild;
      k.after(pr);
      if (DS.obs) DS.obs.observe(pr);
      SDPromo.observe(pr, DS.scroller);
      run = 0;
    });
  }
  /* THE CD OPENS INTO THE PROMO (12-10, Eric picked "the CD opens into the
     page"). A promo has no CD, so the swipe to it is a circle that grows out
     of the CD: the disc stays where it is, a beige disc of the same size takes
     its place under it (the CD fades into it, swelling a touch), then the
     circle opens out to fill the screen and the promo's logo comes up last.
     Driven by the SCROLL POSITION, so it follows the finger and runs
     backwards if you swipe back (or down out of a promo into the next album:
     the circle closes onto that album's CD).
     · .ds-veil = a copy of the promo's face, laid over the feed (under the
       CD), clipped to circle(r at the CD's centre);
     · the promo card itself wears its neighbour album's colours during the
       swipe (so outside the circle the album's page just carries on) and
       shows its own face only once it's fully on screen (.is-on) — then the
       veil hides, so anything interactive later lives in the card. */
  /* SMOOTHER (12-10, Eric: "the frames are a bit laggy when the CD expands
     and goes back"). Round 1 animated a clip-path circle on a full-screen
     layer — a repaint of the whole screen on every scroll event — and read
     layout + rewrote styles each time. Now: the circle is a plain round
     DISC (.ds-veil-disc) grown with transform: scale (GPU-composited, no
     repaint), the logo layer only changes opacity, and everything is batched
     into ONE rAF per frame; the geometry (CD centre, sizes) and the
     neighbour's colours are worked out once per promo, not per frame.
     The disc is laid out at a third of its full size (memory: a full-size
     layer on a 3× phone is ~70 MB) and scaled from the CD's size up to 3×. */
  /* ROUND 3 (12-10, Eric: still not smooth on an older phone — "as smooth as
     possible"). Scrubbing the circle with the finger meant JS on every scroll
     frame, and on iOS scroll events lag the finger, so it can never be
     butter. Now it's TRIGGERED, like a native app: the swipe is a plain swipe
     (the promo card comes in wearing the album's colours, the CD rides on top),
     and once the swipe is past halfway the circle PLAYS by itself, as a CSS
     transition on transform/opacity only. Those run on the compositor thread,
     so they stay smooth even while JS or the scroll is busy. Swipe back
     before it lands and it plays closed again. Once landed, the veil hands
     over to the card (.is-on) and the beige page just scrolls away like any
     page when you leave; the CD fades back in on the album. */
  let veilRaf = 0, VG = null;   // VG: the state for the promo being swiped to
  function promoVeil() { if (!veilRaf) veilRaf = requestAnimationFrame(veilFrame); }
  function veilReset(veil) {
    if (VG) { clearTimeout(VG.tm); if (VG.pr) VG.pr.classList.remove('is-on'); }
    VG = null;
    veil.classList.remove('open'); veil.hidden = true;
    DS.root.classList.remove('ds-veil-open');
  }
  function veilFrame() {
    veilRaf = 0;
    const root = DS.root, sc = DS.scroller;
    const veil = root && root.querySelector('.ds-veil'), fx = root && root.querySelector('.ds-fixcd');
    if (!veil || !fx || !sc) return;
    if (!sc.querySelector('.ds-promo')) { if (VG || !veil.hidden) veilReset(veil); return; }   // no promos: nothing to measure on every scroll frame
    const H = sc.clientHeight || 1, st = sc.scrollTop;
    let pr = null, d = 2;
    sc.querySelectorAll('.ds-promo').forEach(p => { const dd = (p.offsetTop - st) / H; if (Math.abs(dd) < Math.abs(d)) { d = dd; pr = p; } });
    const k = pr ? Math.max(0, 1 - Math.abs(d)) : 0;
    if (!pr || k <= 0.001 || (VG && VG.pr !== pr)) { if (VG || !veil.hidden) veilReset(veil); if (!pr || k <= 0.001) return; }
    if (!VG) {
      // set up once per promo: colours, the disc's spot and its two scales
      const nb = d > 0 ? pr.previousElementSibling : pr.nextElementSibling;
      if (nb && nb.classList.contains('ds-card')) ['--ds-base', '--ds-accent'].forEach(v => { const x = nb.style.getPropertyValue(v); if (x) pr.style.setProperty(v, x); });
      const cw = parseFloat(fx.style.width) || 0, cx = (parseFloat(fx.style.left) || 0) + cw / 2, cy = (parseFloat(fx.style.top) || 0) + cw / 2;
      const W = root.clientWidth, Hr = root.clientHeight;
      const r1 = Math.hypot(Math.max(cx, W - cx), Math.max(cy, Hr - cy)) + 2, D = Math.ceil(r1 * 2 / 3);
      if (veil.dataset.promo !== pr.dataset.promo) { veil.dataset.promo = pr.dataset.promo; veil.className = 'ds-veil pm-' + pr.dataset.promo; const fc = veil.querySelector('.ds-veil-face'); if (window.SDPromo && SDPromo.face) SDPromo.face(pr, fc); else fc.innerHTML = pr.innerHTML; }
      const disc = veil.querySelector('.ds-veil-disc');
      disc.style.width = disc.style.height = D + 'px';
      disc.style.left = (cx - D / 2).toFixed(1) + 'px'; disc.style.top = (cy - D / 2).toFixed(1) + 'px';
      disc.style.setProperty('--s0', ((cw / 2) / (D / 2)).toFixed(4));
      disc.style.setProperty('--s1', (r1 / (D / 2)).toFixed(4));
      VG = { pr, open: false, done: false, landed: false, tm: 0 };
    }
    if (VG.landed) {   // the card has the beige now; only the CD follows the swipe
      root.classList.toggle('ds-veil-open', k >= 0.5);
      return;
    }
    if (!VG.open && k >= 0.5) {          // past halfway: play it open
      VG.open = true; VG.done = false;
      veil.hidden = false;
      void veil.offsetWidth;             // start from the CD's size
      veil.classList.add('open'); root.classList.add('ds-veil-open');
      const g = VG; clearTimeout(g.tm);
      g.tm = setTimeout(() => { if (VG === g) { g.done = true; promoVeil(); } }, 760);
    } else if (VG.open && k < 0.35) {    // swiped back before it landed: play it closed
      VG.open = false; VG.done = false;
      veil.classList.remove('open'); root.classList.remove('ds-veil-open');
      const g = VG; clearTimeout(g.tm);
      g.tm = setTimeout(() => { if (VG === g && !g.open) veil.hidden = true; }, 480);
    }
    if (VG.open && VG.done && k >= 0.999) {   // landed and finished: hand over to the card
      VG.landed = true;
      pr.classList.add('is-on');
      veil.hidden = true; veil.classList.remove('open');
    }
  }
  function promoOn(el) {
    if (!DS.root) return;
    DS.active = -2;
    if (DS.audio) DS.audio.pause();
    paintPlaying(false);
    DS.root.classList.add('ds-on-promo');
    if (window.SDRain) SDRain.hold(true);
    if (window.SDPromo) { SDPromo.blur(); SDPromo.focus(el); }
  }
  window.sdDoomPromos = function (on) {
    DS.promos = !!on;
    store.set('sd-doom-promos', on ? '1' : '0');
    haptic();
    if (!DS.scroller) return;
    if (on) sprinkle();
    else DS.scroller.querySelectorAll('.ds-promo:not(.pm-focus)').forEach(p => { if (p.offsetTop < DS.scroller.scrollTop) return; if (DS.obs) DS.obs.unobserve(p); p.remove(); });   // the ones above stay, or the page would jump
    promoVeil();
  };

  /* ── open / close ─────────────────────────────────────────────────────── */
  window.sdDoomOpen = function (btn, resume) {
    const host = (btn && btn.closest('.app-screen')) || document.querySelector('.s-wall2');
    if (!host) return;
    window.sdDoomClose();
    if (!resume) window.sdFresh.reset('ds');            // a new open deals a new order
    if (!resume) DS.held = !DS.toHear;                  // starts paused (playTrack); Back keeps it as you left it
    DS.toHear = false;
    // Unlock audio INSIDE this tap, or iOS refuses the play() that comes later.
    const el = audio();
    wakeVolume();
    try { if (typeof silentClipUrl === 'function') { el.src = silentClipUrl(); el.play().catch(() => {}); } } catch (e) {}

    const root = document.createElement('div');
    root.className = 'ds-root' + (DS.side === 'left' ? ' ds-left' : '');
    root.innerHTML = shellHtml();
    root.addEventListener('click', e => {
      e.stopPropagation();
    });
    host.classList.add('ds-host');
    host.appendChild(root);
    DS.root = root;
    DS.scroller = root.querySelector('.ds-scroll');
    DS.scroller.addEventListener('click', e => {
      const like = e.target.closest('.ds-tr-like');
      if (like) {                                   // the song's heart: favourite it, don't play it
        e.stopPropagation();
        const card = like.closest('.ds-card'), a = DS.list[+card.dataset.i];
        const t = (cachedTracks(a) || [])[+like.dataset.n];
        if (!t || typeof writeDraftFlag !== 'function') return;
        const on = !songFav(a, t);
        writeDraftFlag(songSubj(a, t), 'fav', on);
        like.classList.toggle('on', on);
        like.querySelector('span').textContent = songLikes(a, t).toLocaleString('en-US');
        haptic();
        return;
      }
      const li = e.target.closest('.ds-tr');
      if (!li || li.classList.contains('none')) return;
      const i = +li.closest('.ds-card').dataset.i;
      if (i !== DS.active) return;
      e.stopPropagation(); haptic();
      DS.held = false;
      playTrack(i, +li.dataset.n);
    });
    wireScrub(root.querySelector('.ds-scrub'));
    DS.scroller.addEventListener('scroll', e => {     // scroll doesn't bubble: catch the song lists' own
      if (e.target === DS.scroller) { promoVeil(); return; }
      if (e.target.classList && e.target.classList.contains('ds-tracks')) fadeTracks(e.target);
    }, true);
    if (window.SD_HELLO) { window.SD_HELLO = false; if (!resume) hello(root); }
    if (window.SD_MAP) { mapGiven(); const p = SD_MAP.picked && !DS.pick && SD_MAP.picked(); if (p) { DS.pick = { ...p, list: null, map: DS.given.length > 0 }; DS.mode = 'pick'; } root.addEventListener('pointerdown', wakeVolume, true); }   // the frame's first tap wakes the sound
    if (window.SDRain) SDRain.mount(root);          // does nothing unless Rain is on
    deal(resume);
    cancelAnimationFrame(DS.raf);
    DS.raf = requestAnimationFrame(drawViz);
    if (resume) {
      root.classList.add('ds-instant', 'open');               // no fade: the cover glides into the CD…
      if (resume.reveal) circleReveal(root);                 // …or, with no cover in sight, a circle opens out of it
    }
    else requestAnimationFrame(() => root.classList.add('open'));
  };

  /* SCRUBBING (csharpdeveloper, Eric 11-09: "make it so u can actually scrub
     the audio"). A strip along the bottom, under the nav, over the level line:
     press or drag to seek the playing preview. Capture only once pressed ON the
     strip, so the feed's own swipe never sees it. The levels already drawn
     stay; a jump forward starts recording afresh from the new spot. */
  function wireScrub(bar) {
    if (!bar) return;
    const seek = e => {
      const el = DS.audio;
      if (!el || !el.duration || !isFinite(el.duration)) return;
      const r = bar.getBoundingClientRect();
      const f = Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1)));
      try { el.currentTime = f * el.duration; } catch (err) {}
      DS.lvAt = -1;
    };
    bar.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.stopPropagation();
      DS.scrubbing = true; bar.classList.add('on');
      try { bar.setPointerCapture(e.pointerId); } catch (err) {}
      seek(e); haptic();
    });
    bar.addEventListener('pointermove', e => { if (DS.scrubbing) seek(e); });
    const end = () => { DS.scrubbing = false; bar.classList.remove('on'); };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    bar.addEventListener('click', e => e.stopPropagation());
  }

  /* The circle reveal: the feed opens as a circle growing out of the CD's
     centre (clip-path), so coming back from the reviews / artist page still
     reads as "back into the CD". Reduced motion: it just appears. */
  function circleReveal(root) {
    if (document.documentElement.classList.contains('sd-reduce-motion')) return;
    const at = () => {
      const c = cardAt(DS.active) || cardAt(0), disc = c && c.querySelector('.ds-disc');
      const R = root.getBoundingClientRect(), d = disc && disc.getBoundingClientRect();
      if (!d || !d.width) return '50% 40%';
      return ((d.left + d.width / 2 - R.left) / R.width * 100).toFixed(1) + '% ' + ((d.top + d.height / 2 - R.top) / R.height * 100).toFixed(1) + '%';
    };
    root.style.clipPath = 'circle(0% at 50% 40%)';
    requestAnimationFrame(() => {
      const o = at();
      root.animate([{ clipPath: `circle(14% at ${o})` }, { clipPath: `circle(150% at ${o})` }],
                   { duration: 520, easing: 'cubic-bezier(.3,0,.2,1)' });
      root.style.clipPath = '';
    });
  }

  function build(resume) {
    if (DS.obs) DS.obs.disconnect();
    // Back from an album: the very feed you left (picks for you are drawn afresh on every deal)
    const kept = resume && !DS.lead && DS.mode === 'foryou' && !onMap() ? resume.list : null;
    DS.list = kept || listFor();
    if (DS.lead) {                                  // sdDoomOpenWith: this album first (a DM card's CD)
      const L = DS.lead; DS.lead = null;
      DS.list = [L].concat(DS.list.filter(a => a !== L && !(a.artist === L.artist && a.album === L.album)));
    }
    DS.buildTok = (DS.buildTok || 0) + 1;
    DS.landing = null;
    DS.shown = 0; DS.active = -1; DS.gen++;
    DS.scroller.innerHTML = DS.list.length ? '' :
      '<div class="ds-empty">No albums in these genres yet.<br><button onclick="event.stopPropagation(); sdDoomGenreSheet()">Pick other genres</button></div>';
    DS.scroller.scrollTop = 0;
    DS.obs = new IntersectionObserver(entries => {
      entries.forEach(en => { if (!en.isIntersecting) return; if (en.target.classList.contains('ds-promo')) promoOn(en.target); else setActive(+en.target.dataset.i); });
    }, { root: DS.scroller, threshold: 0.6 });
    /* PUT AWAY WHAT YOU'VE PASSED (csharp-beta 12-26, Eric: "when i … swipe like 10 times
       in a row quickly it starts slowing down massively"). Cards are never removed, and
       every swipe restyled all of them (27 pages = 7,000 elements, 19 → 4 fps on a slowed
       browser). A card more than 1.6 screens away is .is-far: its insides are display:none
       (kept, not rebuilt), its height stays, so nothing jumps. */
    if (DS.nearObs) DS.nearObs.disconnect();
    DS.nearObs = new IntersectionObserver(entries => {
      entries.forEach(en => {
        const c = en.target; c.classList.toggle('is-far', !en.isIntersecting);
        if (en.isIntersecting && c._stale) { c._stale = false; if (c._prep) { fitTitle(c); alignRail(c); } }
      });
    }, { root: DS.scroller, rootMargin: '160% 0px' });
    if (DS.prepObs) DS.prepObs.disconnect();
    DS.prepObs = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) prep(en.target); });
    }, { root: DS.scroller, rootMargin: '150% 0px' });
    /* SMALL FIRST BUILD (11-18, the Back lag): only the cards up to the one you
       land on, plus one. setActive appends the next batch a frame later, when
       the feed is already on screen, instead of all of it laying out at once. */
    const ri = resume ? DS.list.findIndex(a => a.artist + '|' + a.album === resume.key) : -1;
    appendBatch(Math.max(3, ri + 2));
    if (resume) {                                   // land back on the album (and song, and second) you left
      const i = ri;
      if (i > 0) {
        const c = cardAt(i);
        if (c) DS.scroller.scrollTop = c.offsetTop;
      }
      if (i >= 0) DS.landing = { i, n: resume.n, t: resume.t };
      prepAround(Math.max(0, i));                   // the card you land on is ready on the first frame
    } else prepAround(0);
    if (!resume && DS.wantSong) { DS.landing = { i: 0, n: null, t: 0, id: DS.wantSong }; DS.wantSong = 0; }
  }

  window.sdDoomClose = function () {
    leaveCard(true);
    DS.gen++;
    cancelAnimationFrame(DS.raf);
    if (DS.audio) { DS.audio.pause(); DS.audio.removeAttribute('src'); }
    if (DS.nearObs) { DS.nearObs.disconnect(); DS.nearObs = null; }
    if (DS.obs) { DS.obs.disconnect(); DS.obs = null; }
    if (window.SDPromo) SDPromo.blur();
    if (window.SDRain) SDRain.unmount();
    clearInterval(DS.watch);
    document.querySelectorAll('.ds-host').forEach(h => h.classList.remove('ds-host'));
    if (DS.root) DS.root.remove();
    DS.root = DS.scroller = null;
    DS.active = -1;
  };

  // Songs: Popular (Deezer rank) ⇄ Chronological (album order). Remembered.
  window.sdDoomSongSort = function (id) {
    if (!DS.root || id === DS.songSort) return;
    DS.songSort = id;
    store.set(SORT_KEY, id);
    haptic();
    DS.scroller.querySelectorAll('.ds-card').forEach(card => {
      card.querySelectorAll('.ds-ss').forEach(b => b.classList.toggle('on', b.dataset.s === id));
      const list = cachedTracks(DS.list[+card.dataset.i]);
      if (list) paintTracks(card, list);
    });
  };

  /* SEARCH → DISCOGRAPHY (csharpdeveloper, Eric 12-01: "u can search artist
     and have it go thru their album disco instead of random albums after the
     fact and u can start with an album specifically and then it gives u the
     next one chronologically in the order it came out").
     sdDoomSearch: the shelf's own matches at once, Deezer's (artists + albums)
     a beat later. An ARTIST → their discography (Deezer artist/<id>/albums,
     albums only, deduped, oldest first). An ALBUM → the same list starting at
     that album, the later ones after it, then the earlier ones. Mode 'disco':
     no shuffle, no Deezer mix-in, no related-artist top-ups. */
  let SQ_T = 0, SQ_TOK = 0;
  function showSearch(on) {
    const box = DS.root && DS.root.querySelector('.pk-res'); if (box) box.hidden = !on;
  }
  const sRow = (kind, img, t, sub, data) => `<button class="ds-srow${kind === 'artist' ? ' is-artist' : kind === 'song' ? ' is-song' : ''}" ${data} onclick="sdDoomPick(this)"><span class="ds-simg" style="background-image:url('${esc(img || '')}')"></span><span class="ds-stx"><b>${esc(t)}</b><i>${esc(sub)}</i></span><span class="ds-sgo">${kind === 'artist' ? 'Artist' : kind === 'song' ? 'Song' : 'Album'}</span></button>`;   /* the row's kind (Eric 12-01) */
  function paintSearch(q, arts, albs, busy, songs) {
    const box = DS.root && DS.root.querySelector('.ds-sres'); if (!box) return;
    let h = '';
    if (arts.length) h += '<div class="ds-slbl">Artists</div>' + arts.slice(0, 6).map(a => sRow('artist', a.img, a.name, a.sub || 'Artist', `data-k="artist" data-n="${esc(a.name)}" data-id="${a.id || ''}"`)).join('');
    if (songs && songs.length) h += '<div class="ds-slbl">Songs</div>' + songs.slice(0, 8).map(t => sRow('song', t.img, t.title, t.artist + ' · ' + t.album, `data-k="song" data-t="${esc(t.album)}" data-n="${esc(t.artist)}" data-id="${t.aid || ''}" data-al="${t.alid || ''}" data-sid="${t.id || ''}"`)).join('');
    if (albs.length) h += '<div class="ds-slbl">Albums</div>' + albs.slice(0, 12).map(a => sRow('album', a.img, a.title, a.artist + (a.year ? ' · ' + a.year : ''), `data-k="album" data-t="${esc(a.title)}" data-n="${esc(a.artist)}" data-id="${a.aid || ''}" data-al="${a.id || ''}"`)).join('');
    box.innerHTML = h || `<div class="ds-sempty">${busy ? '<span class="ds-spin"></span>Searching…' : 'Nothing found for \u201c' + esc(q) + '\u201d.'}</div>`;
  }
  window.sdDoomSearch = function (raw) {
    const q = String(raw || '').trim();
    clearTimeout(SQ_T);
    if (!q) { ++SQ_TOK; showSearch(false); return; }
    showSearch(true);
    const ql = q.toLowerCase(), A = window.ARCHIVE || [];
    const seenA = new Map();
    A.forEach(a => { if (a.artist && a.artist.toLowerCase().includes(ql) && !seenA.has(a.artist)) seenA.set(a.artist, { name: a.artist, id: a.artistId || 0, img: (window.ARTIST_IMG && ARTIST_IMG[a.artist]) || a.image }); });
    const localArts = [...seenA.values()];
    const localAlbs = A.filter(a => a.album && a.album.toLowerCase().includes(ql)).map(a => ({ title: a.album, artist: a.artist, year: a.year, img: a.image, id: a.deezerId || 0, aid: a.artistId || 0 }));
    paintSearch(q, localArts, localAlbs, true);
    const tok = ++SQ_TOK;
    SQ_T = setTimeout(() => {
      if (typeof dz !== 'function') { paintSearch(q, localArts, localAlbs, false); return; }
      Promise.all([
        dz('search/artist?limit=6&q=' + encodeURIComponent(q)).catch(() => null),
        dz('search/album?limit=12&q=' + encodeURIComponent(q)).catch(() => null),
        dz('search/track?limit=10&q=' + encodeURIComponent(q)).catch(() => null)])
      .then(([ra, rb, rt]) => {
        if (tok !== SQ_TOK || !DS.root) return;
        const arts = localArts.slice(), have = new Set(arts.map(a => a.name.toLowerCase()));
        ((ra && ra.data) || []).forEach(x => { if (x && x.name && !have.has(x.name.toLowerCase())) { have.add(x.name.toLowerCase()); arts.push({ name: x.name, id: x.id, img: x.picture_xl || x.picture_big || x.picture_medium, sub: x.nb_album ? x.nb_album + ' albums' : 'Artist' }); } });
        const albs = localAlbs.slice(), hb = new Set(albs.map(a => (a.artist + '|' + a.title).toLowerCase()));
        ((rb && rb.data) || []).filter(x => typeof dzGoodAlbum !== 'function' || dzGoodAlbum(x)).forEach(x => {
          const k = ((x.artist && x.artist.name) + '|' + x.title).toLowerCase();
          if (!hb.has(k)) { hb.add(k); albs.push({ title: x.title, artist: (x.artist && x.artist.name) || '', img: x.cover_xl || x.cover_big || x.cover_medium, id: x.id, aid: x.artist && x.artist.id }); }
        });
        // SONGS (12-01): Deezer's tracks; a tap plays that song on its album, then the rest of the discography
        const seenT = new Set(), songs = [];
        ((rt && rt.data) || []).forEach(x => {
          if (!x || !x.album || !x.artist) return;
          const k = (x.artist.name + '|' + (x.title_short || x.title)).toLowerCase();
          if (seenT.has(k)) return; seenT.add(k);
          songs.push({ id: x.id, title: x.title_short || x.title, artist: x.artist.name, aid: x.artist.id, album: x.album.title, alid: x.album.id, img: x.album.cover_medium || x.album.cover_big });
        });
        paintSearch(q, arts, albs, false, songs);
      });
    }, 280);
  };
  // the artist's albums on Deezer, oldest first, joined to the shelf (memoised per artist)
  const DISCO_MEMO = new Map();
  async function discography(name, id) {
    const mk = id ? 'id:' + id : 'n:' + String(name).toLowerCase();
    if (DISCO_MEMO.has(mk)) return DISCO_MEMO.get(mk).slice();
    const got = await discographyFetch(name, id);
    if (got.length) DISCO_MEMO.set(mk, got);
    return got.slice();
  }
  async function discographyFetch(name, id) {
    if (typeof dz !== 'function') return [];
    if (!id) {
      const r = await dz('search/artist?limit=5&q=' + encodeURIComponent(name)).catch(() => null);
      const hit = ((r && r.data) || []).find(x => String(x.name).toLowerCase() === String(name).toLowerCase()) || ((r && r.data) || [])[0];
      id = hit && hit.id; if (hit) name = hit.name;
    }
    if (!id) return [];
    const r = await dz('artist/' + id + '/albums?limit=100').catch(() => null);
    const seen = new Set();
    const raw = ((r && r.data) || []).filter(al => al && (al.cover_xl || al.cover_big) && (typeof dzGoodAlbum !== 'function' || dzGoodAlbum(al)))
      .sort((x, y) => String(x.release_date || '').localeCompare(String(y.release_date || '')))
      .filter(al => { const k = String(al.title).toLowerCase().replace(/\s*[\(\[].*?[\)\]]\s*/g, '').trim(); if (seen.has(k)) return false; seen.add(k); return true; });
    const A = window.ARCHIVE || [], key = (ar, al) => (ar + '|' + al).toLowerCase();
    const have = new Map(A.map(a => [key(a.artist, a.album), a]));
    const fresh = [];
    const out = raw.map(al => {
      const old = have.get(key(name, al.title));
      if (old) return old;
      const rec = typeof dzRecord === 'function' ? dzRecord(al, { name, id }) : null;
      if (rec) fresh.push(rec);
      return rec;
    }).filter(Boolean);
    if (fresh.length) { window.ARCHIVE = A.concat(fresh); window.SEARCH_INDEX = null; }
    return out;
  }
  window.sdDoomPick = async function (row) {
    if (!DS.root || !row) return;
    const kind = row.dataset.k, name = row.dataset.n, id = +row.dataset.id || 0;
    haptic();
    const box = DS.root.querySelector('.ds-sres');
    box.innerHTML = `<div class="ds-sempty"><span class="ds-spin"></span>Loading ${esc(name)} albums…</div>`;
    const tok = ++SQ_TOK;
    let list = await discography(name, id);
    if (tok !== SQ_TOK || !DS.root) return;
    /* AN ARTIST → THEIR ALBUMS (Eric 12-01: "instead of taking u to discography
       for artists can u show their albums after u click and start from
       wherever u clicked"): the list in release order, each one a Start here. */
    if (kind === 'artist') {
      if (!list.length) { box.innerHTML = `<div class="ds-sempty">Couldn't find ${esc(name)} albums.</div>`; return; }
      const aid = id || (list[0] && list[0].artistId) || '';
      const q = (DS.root.querySelector('.pk-search input') || {}).value || '';
      box.innerHTML = `<button class="ds-sback" onclick="sdDoomSearch(${esc(JSON.stringify(q))})">‹ Results</button>`
        + `<div class="ds-slbl">${esc(name)} · ${list.length} album${list.length === 1 ? '' : 's'}</div>`
        + list.map(a => sRow('album', a.image, a.album, a.year ? String(a.year) : 'Album', `data-k="album" data-t="${esc(a.album)}" data-n="${esc(name)}" data-id="${aid}" data-al="${a.deezerId || ''}"`)).join('');
      box.scrollTop = 0;
      return;
    }
    if (kind === 'album' || kind === 'song') {
      const t = String(row.dataset.t || '').toLowerCase(), alId = +row.dataset.al || 0;
      let i = list.findIndex(a => (alId && a.deezerId === alId) || String(a.album).toLowerCase() === t);
      if (i < 0) {                                  // not a plain album on Deezer (an EP, a deluxe): it leads anyway
        let own = (window.ARCHIVE || []).find(a => String(a.album).toLowerCase() === t && a.artist === name);
        if (!own && alId && typeof dz === 'function' && typeof dzRecord === 'function') {   // a single / EP: fetch it
          const al = await dz('album/' + alId).catch(() => null);
          if (tok !== SQ_TOK || !DS.root) return;
          if (al && !al.error) { own = dzRecord(al, al.artist); window.ARCHIVE = (window.ARCHIVE || []).concat([own]); window.SEARCH_INDEX = null; }
        }
        if (own) { list = [own].concat(list); i = 0; }
      }
      if (i > 0) list = list.slice(i).concat(list.slice(0, i));   // from it onward, then the earlier ones
    }
    if (!list.length) { box.innerHTML = `<div class="ds-sempty">Couldn't find ${esc(name)} albums.</div>`; return; }
    DS.disco = { name, list };
    DS.mode = 'disco';
    DS.wantSong = kind === 'song' ? (+row.dataset.sid || 0) : 0;   // a song: it plays first on its album
    if (kind === 'song') DS.held = false;
    closePick(true);
    if (DS.audio) DS.audio.pause();
    deal();
  };

  /* THE FEED PICKER (csharp-beta, Eric 2026-12-26: "make it the same where it
     blurs the bg and has the options"). Ported from the website's Discover
     (web/swipe.js openPick / dealPick / pickClick; the choices are picks.js).
     Press the feed's name: the score, songs and icons fade, the CD melts into
     the page's own blurred background, and the choices sit on it. Popular
     deals at once; a vibe or genre only opens its subs, and the feed changes
     when All, a sub or a decade is pressed, which also closes it. The magnifier
     is the app's own search (sdDoomSearch: artists, songs, albums). It replaced
     the Genres page. The Artist promos switch moved to its foot. */
  const PK = { tab: 'Popular', w: '', find: false };
  const pickEl = () => DS.root && DS.root.querySelector('.ds-pick');
  const pickOpen = () => { const p = pickEl(); return !!(p && p.classList.contains('open')); };
  // what's dealt now, in the picker's terms
  const picked = () => DS.mode === 'pick' && DS.pick ? DS.pick : DS.mode === 'genres' && DS.genres.length === 1 ? { tab: 'Genre', w: DS.genres[0], sub: '' } : { tab: DS.mode === 'foryou' ? 'Popular' : '', w: DS.mode === 'foryou' ? 'Popular' : '', sub: '' };
  function btnInner(open) {
    const p = picked();
    return open ? ICO.x : `<span>${esc(genreLabel())}</span>${ICO.caret}${p.sub ? `<i>${esc(p.w)}</i>` : ''}`;
  }
  function paintModeBtns() {
    const b = DS.root && DS.root.querySelector('.ds-genbtn'); if (!b) return;
    const open = pickOpen();
    DS.root.querySelector('.ds-topr').classList.toggle('is-find', open);
    if (!open && b.querySelector('.ds-hello')) return;      // still saying Spindeck: it paints the name itself
    b.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
    b.setAttribute('aria-label', open ? 'Close' : genreLabel() + '. Change');
    b.innerHTML = btnInner(open);
  }
  /* SPINDECK → POPULAR (csharp-beta, Eric 12-26: "say spindeck first and then turn
     into popular … the letters flip, a 360 spin on the horizontal axis"). Only on
     the way in from the login (SD_HELLO, set by sdLandHome). Each letter turns
     once round its own horizontal axis, left to right, and is swapped for the
     new one edge-on, while its width eases to the new letter's. <b>s, because
     .ds-genbtn's span and i rules clip and place theirs. */
  const HELLO = { word: 'Spindeck', hold: 1550, turn: 820, step: 60 };
  function hello(root) {
    const b = root.querySelector('.ds-genbtn'); if (!b) return;
    b.innerHTML = `<b class="ds-hello${window._sdIntro ? ' is-wait' : ''}" aria-hidden="true">${[...HELLO.word].map(c => `<b><b>${c}</b></b>`).join('')}</b>`;
    b.setAttribute('aria-label', genreLabel() + '. Change');
    setTimeout(() => {
      const h = b.querySelector('.ds-hello'); if (!h || !h.isConnected) return;
      h.classList.remove('is-wait');
      const word = genreLabel(), n = Math.max(HELLO.word.length, word.length);
      const cs = getComputedStyle(b), g = document.createElement('canvas').getContext('2d');
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const ls = parseFloat(cs.letterSpacing) || 0;
      const widths = w => [...w].map((c, k) => g.measureText(w.slice(0, k + 1)).width - g.measureText(w.slice(0, k)).width + ls);
      const A = widths(HELLO.word), B = widths(word);
      while (h.children.length < n) { const c = document.createElement('b'); c.appendChild(document.createElement('b')); h.appendChild(c); }
      const cells = [...h.children].map((c, k) => ({ c, f: c.firstChild, a: A[k] || 0, b: B[k] || 0, to: word[k] || '', done: false }));
      const t0 = performance.now(), end = HELLO.turn + HELLO.step * (n - 1);
      (function frame(now) {
        if (!h.isConnected) return;                       // the picker opened, or the feed closed
        const t = now - t0;
        cells.forEach((x, k) => {
          const p = Math.max(0, Math.min(1, (t - k * HELLO.step) / HELLO.turn));
          const e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
          if (!x.done && e >= .25) { x.done = true; x.f.textContent = x.to; }
          x.c.style.width = (x.a + (x.b - x.a) * e).toFixed(2) + 'px';
          x.f.style.transform = p > 0 && p < 1 ? `perspective(220px) rotateX(${(e * 360).toFixed(1)}deg)` : 'none';
          x.f.style.opacity = p > 0 && p < 1 ? (.4 + .6 * Math.abs(Math.cos(e * Math.PI * 2))).toFixed(2) : '';
        });
        if (t < end) { requestAnimationFrame(frame); return; }
        h.remove(); paintModeBtns();
        b.classList.add('is-hello'); setTimeout(() => b.classList.remove('is-hello'), 500);   // the caret fades in
      })(t0);
    }, HELLO.hold);
  }
  function openPick() {
    const p = pickEl(); if (!p || !window.SDPicks) return;
    PK.tab = SDPicks.tabs.includes(picked().tab) ? picked().tab : 'Popular'; PK.w = picked().w; PK.find = PK.mk = false;
    p.innerHTML = `
      <div class="pk-in">
        <div class="tf-tabs">${SDPicks.tabs.map(t => `<button type="button" class="tf-tab" data-tab="${t}">${t === 'Popular' ? popName() : t}</button>`).join('')}</div>
        <label class="pk-search" hidden><input type="search" placeholder="Artist, album or song" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>
        <div class="pk-res ds-sres" hidden></div>
        <div class="pk-list"><div class="tf-fold" data-f="words"><div><div class="tf-words"></div></div></div><div class="tf-fold" data-f="subs"><div><div class="tf-subs"></div></div></div></div>
        <div class="pk-extra">
          <button type="button" class="pk-opt" data-side>${ICO.chevL}Icons${ICO.chevR}</button>
          ${window.SDRain ? SDRain.html() : ''}
          <button type="button" class="pk-opt" data-promos>Artist promos</button>
          ${window.SDPromo ? '<button type="button" class="pk-opt" data-mk>Marketing</button>' : ''}
        </div>
      </div>`;
    if (window.SDRain) SDRain.wire(p);
    // it ends at the nav's top edge (the nav's height follows the phone's width; rects ÷ the mockup's scale)
    const nav = DS.root.parentElement.querySelector('.v3-bottom-nav'), R = DS.root.getBoundingClientRect(), k = R.height / (DS.root.offsetHeight || 1) || 1;
    const up = nav ? (R.bottom - nav.getBoundingClientRect().top) / k : 0;
    p.style.bottom = up > 40 && up < 260 ? up.toFixed(1) + 'px' : '';
    p.hidden = false; dealPick();
    void p.offsetWidth;
    endLeave(DS.root); paintGlow();
    if (window.SDRain) { SDRain.light(true); leaveT = setTimeout(() => SDRain.light(false), 500); }
    p.classList.add('open'); DS.root.classList.add('is-picking'); paintModeBtns();
    const inp = p.querySelector('.pk-search input');
    inp.addEventListener('input', () => window.sdDoomSearch(inp.value));
    p.onclick = pickClick;
  }
  /* BACK TO THE PAGE (Eric 12-26: "a bit slower, it's a bit jarring, and also for
     loading speeds"). Everything eases back over .8s (.is-easing). When a choice
     was made (next = true) the blur stays up while the new feed is built under
     it (.is-leaving hides its cards), the old album's background held behind
     (.ds-oldbg), and it only clears once the first cover is in: at least .38s,
     at most 1.6s after the cards exist. The "Finding…" line shows meanwhile. */
  let leaveT = 0;
  /* THE CD MELTING AWAY is a crossfade to a soft picture of its cover (.ds-glow),
     painted once per open. It was a live blur(60px), re-done on every frame of
     the fade: choppy on a phone (Eric 12-26). */
  function paintGlow() {
    const cv = DS.root.querySelector('.ds-glow'), a = DS.list[DS.active], x = cv.getContext('2d');
    x.clearRect(0, 0, 64, 64);
    if (!a) return;
    const im = new Image();
    im.onload = () => {
      let from = im;
      for (const n of [96, 24, 6, 16]) {            // down to a few pixels and back up: a blur without the filter
        const t = document.createElement('canvas'), q = t.getContext('2d'); t.width = t.height = n;
        q.imageSmoothingQuality = 'high'; q.drawImage(from, 0, 0, n, n); from = t;
      }
      x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, 64, 64);
      x.imageSmoothingQuality = 'high'; x.drawImage(from, 10, 10, 44, 44);
      x.drawImage(cv, 0, 0, 64, 64, -8, -8, 80, 80);
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      [[0, 1], [.35, .92], [.55, .62], [.75, .24], [.9, .05], [1, 0]].forEach(([p, o]) => g.addColorStop(p, `rgba(0,0,0,${o})`));
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    };
    im.src = smallCover(a.image);
  }
  function endLeave(root) {
    clearTimeout(leaveT);
    root.classList.remove('is-leaving', 'is-easing', 'is-next');
    if (window.SDRain) SDRain.light(false);
    root.querySelectorAll('.ds-oldbg').forEach(e => e.remove());
  }
  function easeBack(root) {
    // a new feed: only the card fades, as one piece; its parts are already in place under it
    if (root.classList.contains('is-leaving')) root.classList.add('is-next');
    root.querySelectorAll('.ds-fx').forEach(e => e.classList.remove('in', 'out'));
    if (window.SDRain) SDRain.light(true);
    root.classList.add('is-easing'); void root.offsetWidth;
    root.classList.remove('is-picking', 'is-leaving');
    leaveT = setTimeout(() => endLeave(root), 900);
  }
  function leaveToNext(root) {
    const old = cardAt(DS.active), tok0 = DS.buildTok, t0 = performance.now();
    if (old && !root.classList.contains('has-rain')) {
      const g = document.createElement('div'), bg = old.querySelector('.ds-bg');
      g.className = 'ds-oldbg'; g.style.cssText = old.style.cssText;
      if (bg) g.appendChild(bg.cloneNode(false));
      root.insertBefore(g, DS.scroller);
    }
    root.classList.add('is-leaving');
    if (window.SDRain) SDRain.light(true);
    let seen = 0, im = null, ready = false, last = t0, calm = 0;
    const look = () => {
      if (DS.root !== root) return;
      const now = performance.now(), card = DS.buildTok !== tok0 && DS.active >= 0 && cardAt(DS.active);
      if (card && !im) { seen = now; im = new Image(); im.src = (DS.list[DS.active] || {}).image || ''; const done = () => { ready = true; }; if (im.decode) im.decode().then(done, done); else im.onload = im.onerror = done; }
      calm = card && now - last < 100 ? calm + 1 : 0; last = now;      // the phone has caught up with building the feed
      const failed = !!DS.scroller.querySelector('.ds-empty button');
      if (now - t0 > 380 && (failed || (im && ((ready && calm > 2) || now - seen > 1600)))) { easeBack(root); return; }
      if (now - t0 > 15000) { easeBack(root); return; }
      leaveT = setTimeout(look, 60);
    };
    leaveT = setTimeout(look, 60);
  }
  function closePick(next) {
    const p = pickEl();
    if (!p || !pickOpen()) return;
    if (p.contains(document.activeElement)) document.activeElement.blur();   // the keyboard goes with it
    ++SQ_TOK; clearTimeout(SQ_T);                                            // a search still out is dropped
    p.classList.remove('open'); paintModeBtns();
    endLeave(DS.root);
    if (next === true) leaveToNext(DS.root); else easeBack(DS.root);
    const fb = DS.root.querySelector('.ds-findbtn'); if (fb) { fb.classList.remove('on'); fb.setAttribute('aria-pressed', false); }
    setTimeout(() => { if (!p.classList.contains('open')) p.hidden = true; }, 400);
  }
  const pkBtns = (l, k) => l.map(w => `<button type="button" data-${k}="${esc(w)}">${esc(w)}</button>`).join('');
  /* UNDER POPULAR (Eric 12-26: "under popular can we have friends and listen later
     as options as well"): two feeds of our own, no Deezer. Dealt afresh each time. */
  const POP_WORDS = ['Friends', 'Listen later'];   // Popular itself = the tab, pressed while it's open
  const MINE = {
    // what friends reviewed or rated, latest first; then what most of them have listened to
    'Friends'() {
      const shelf = allAlbums(), at = new Map(shelf.map(a => [akey(a), a])), out = new Set();
      (window.FRIEND_ACTIVITY || []).forEach(f => { const a = f && at.get(akey(f)); if (a) out.add(a); });
      if (typeof wallFriendsFor === 'function') shelf.filter(a => !out.has(a)).map(a => [a, wallFriendsFor(a).listened.length])
        .filter(x => x[1] >= 4).sort((x, y) => y[1] - x[1]).slice(0, 40).forEach(x => out.add(x[0]));
      return [...out];
    },
    // your Later marks, newest first. One that has left the shelf is rebuilt from the copy saved with the mark (as plLibrary does)
    'Listen later'() {
      const all = typeof logDrafts === 'function' ? logDrafts() : {}, at = new Map(allAlbums().map(a => [akey(a), a]));
      return Object.keys(all).filter(k => k.startsWith('album::') && all[k].later).sort((x, y) => (all[y].updated || 0) - (all[x].updated || 0)).map(k => {
        const p = k.split('::'), artist = p.slice(2).join('::'), s = all[k].snap, old = at.get(artist + '|' + p[1]);
        if (old || !s || !s.image || typeof dzRecord !== 'function') return old;
        return Object.assign(dzRecord({ title: p[1], id: s.deezerId, nb_tracks: s.tracks, cover_xl: s.image }, { name: artist, id: s.artistId }), { year: s.year || 0, genre: s.genre || '' });
      }).filter(Boolean);
    },
  };
  const NONE = { 'Friends': 'Nothing from your friends yet.', 'Listen later': 'Nothing saved yet. Tap Later on an album and it lands here.' };
  function dealPick() {
    const p = pickEl(), at = picked(), words = PK.find || PK.mk ? [] : PK.tab === 'Popular' ? POP_WORDS : SDPicks.words(PK.tab), subs = PK.w && !PK.find && !PK.mk ? SDPicks.subs(PK.tab, PK.w) : [], dealt = at.tab === PK.tab && at.w === PK.w;
    const put = (f, sel, l, html) => { if (l.length) p.querySelector(sel).innerHTML = html(); p.querySelector(`[data-f="${f}"]`).classList.toggle('is-open', !!l.length); };
    put('words', '.tf-words', words, () => pkBtns(words, 'w'));
    if (PK.mk) put('words', '.tf-words', Object.keys(SDPromo.names), () => Object.entries(SDPromo.names).map(([id, n]) => `<button type="button" data-try="${id}">${esc(n)}</button>`).join(''));
    put('subs', '.tf-subs', subs, () => '<button type="button" data-s="">All</button>' + pkBtns(subs, 's'));
    const press = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); };
    p.querySelectorAll('[data-tab]').forEach(b => press(b, !PK.find && !PK.mk && b.dataset.tab === PK.tab));
    const fb = DS.root.querySelector('.ds-findbtn'); if (fb) press(fb, PK.find);
    p.querySelector('[data-side]').setAttribute('aria-label', `Move the icons to the ${DS.side === 'left' ? 'right' : 'left'}`);
    press(p.querySelector('[data-promos]'), !!DS.promos);
    const mk = p.querySelector('[data-mk]'); if (mk) press(mk, !!PK.mk);
    p.querySelectorAll('[data-w]').forEach(b => press(b, b.dataset.w === PK.w));
    p.querySelectorAll('[data-s]').forEach(b => press(b, dealt && b.dataset.s === at.sub));
    p.classList.toggle('is-pop', PK.tab === 'Popular');
    p.querySelector('.pk-search').hidden = !PK.find;
    p.querySelector('.pk-extra').hidden = PK.find;             // on the other tabs: a small row under the choices
    p.querySelector('.pk-extra').classList.toggle('is-small', PK.tab !== 'Popular');
    if (!PK.find) p.querySelector('.pk-res').hidden = true;
  }
  /* ICONS (Eric 12-26: "when u switch u see a faint version of the icons go to
     the other side, no text"): the real column comes up faintly behind the
     options (.is-siding), makes its usual crossing, and fades out again. */
  let sideT = 0;
  function sideGhost() {
    const root = DS.root, b = pickEl().querySelector('[data-side]'), up = root.classList.contains('is-siding');
    clearTimeout(sideT);
    root.classList.add('is-siding'); b.classList.add('on');
    if (sideGhost.due) { sideGhost.due = false; window.sdDoomSide(); }      // tapped again before the first one left
    const go = () => {
      sideGhost.due = false;
      if (DS.root !== root) return;
      window.sdDoomSide(); if (pickOpen()) dealPick();
      sideT = setTimeout(() => { root.classList.remove('is-siding'); b.classList.remove('on'); }, 1000);
    };
    if (up) go(); else { sideGhost.due = true; sideT = setTimeout(go, 220); }
  }
  /* MARKETING (Eric 12-26: "a marketing button … near marketing promos so i can choose
     marketing promos and try them"): lists every promo by artist. The one you tap is put
     right after the page you're on and swiped to, whether Artist promos is on or not. */
  function tryPromo(id) {
    const sc = DS.scroller, root = DS.root, on = sc.querySelector('.ds-promo.pm-focus');
    closePick();
    if (on && on.dataset.promo === id) return;
    const at = on || cardAt(DS.active) || sc.lastElementChild;
    let pr = at && at.nextElementSibling;
    if (!pr || pr.dataset.promo !== id) {
      const t = document.createElement('div'); t.innerHTML = SDPromo.html(id);
      pr = t.firstElementChild;
      if (at) at.after(pr); else sc.appendChild(pr);
      if (DS.obs) DS.obs.observe(pr);
      SDPromo.observe(pr, sc);
    }
    setTimeout(() => { if (DS.root === root && pr.isConnected) sc.scrollTo({ top: pr.offsetTop, behavior: 'smooth' }); }, 320);   // once the page is back in view
  }
  function pickClick(e) {
    e.stopPropagation();
    const t = e.target, tab = t.closest('[data-tab]'), w = t.closest('[data-w]'), s = t.closest('[data-s]'), at = picked();
    if (t.closest('[data-side]')) { sideGhost(); return; }
    if (t.closest('[data-promos]')) { window.sdDoomPromos(!DS.promos); dealPick(); return; }
    if (t.closest('[data-mk]')) { haptic(); PK.mk = !PK.mk; dealPick(); pickEl().scrollTop = 0; return; }
    if (t.closest('[data-try]')) { haptic(); tryPromo(t.closest('[data-try]').dataset.try); return; }
    if (!tab && !w && !s) return;
    haptic();
    if (tab && tab.dataset.tab === 'Popular' && PK.tab === 'Popular' && !PK.find && !PK.mk) { closePick(DS.mode !== 'foryou'); window.sdDoomForYou(); }
    else if (tab) {
      PK.tab = tab.dataset.tab; PK.w = at.tab === PK.tab ? at.w : ''; PK.find = PK.mk = false;
      dealPick();
    } else if (w && PK.tab === 'Popular') {
      const n = w.dataset.w;
      closePick(at.w !== n);
      if (at.w !== n) choose('Popular', n, '');
    } else if (w) {
      PK.w = w.dataset.w;
      if (SDPicks.subs(PK.tab, PK.w).length) dealPick();   // nothing plays yet: All or a sub does that
      else { const go = at.tab !== PK.tab || at.w !== PK.w; closePick(go); if (go) choose(PK.tab, PK.w, ''); }
    } else { const go = at.tab !== PK.tab || at.w !== PK.w || at.sub !== s.dataset.s; closePick(go); if (go) choose(PK.tab, PK.w, s.dataset.s); }
  }
  function choose(tab, w, sub) {
    DS.pick = { tab, w, sub, list: null };
    DS.mode = 'pick';
    if (DS.audio) DS.audio.pause();
    mapPick(DS.pick);
    deal();
  }
  window.sdDoomGenreSheet = function () { if (!DS.root) return; haptic(); pickOpen() ? closePick() : openPick(); };
  // the magnifier, upper right while the picker is open: search; again = back to the choices
  window.sdDoomFind = function () {
    if (!DS.root) return;
    haptic();
    if (pickOpen() && PK.find) { ++SQ_TOK; clearTimeout(SQ_T); PK.find = false; pickEl().querySelector('.pk-search input').blur(); dealPick(); return; }
    if (!pickOpen()) openPick();
    if (!pickOpen()) return;
    PK.find = true; PK.mk = false; dealPick();
    const i = pickEl().querySelector('.pk-search input'); i.value = ''; i.focus();
  };
  window.sdDoomGenreClose = () => closePick();
  /* Messages over Swipe: the song and the rain wait while the inbox covers them, and carry on when it closes. */
  window.sdDoomDms = function (btn) {
    if (!DS.root || typeof window.sdDmOpen !== 'function') return;
    closePick();
    const root = DS.root, was = !!(DS.audio && !DS.audio.paused), promo = root.classList.contains('ds-on-promo');
    if (was) DS.audio.pause();
    window.sdDmOpen(btn);
    if (window.SDRain) SDRain.hold(true);
    document.addEventListener('sd-dm-close', e => {
      if (DS.root !== root || !root.isConnected) return;
      if (window.SDRain && !promo) SDRain.hold(false);
      if (was && e.detail.back && DS.audio && DS.audio.src) DS.audio.play().catch(() => {});
    }, { once: true });
  };
  // Deal the feed for the current mode. A thin shelf asks Deezer (or the cache)
  // first, behind a loader; a newer deal wins over a slow older one.
  /* THE WHOLE DEEZER CATALOGUE (Eric 11-30: swipe should use the entire
     deezer catalogue). Every deal now also asks Deezer, not only when the
     shelf is thin: the picked genres' charts, and for For You / Everything
     Deezer's overall chart + new releases (DZ_ALL). Cached like before, so a
     repeat open costs nothing. The feed starts at once and the Deezer albums
     are mixed into what is still ahead (extendWith). Past that, discover()
     keeps the feed going forever with albums by artists RELATED to the ones
     around you (artist/<id>/related, then that artist's most-fanned album). */
  const akey = a => a.artist + '|' + a.album;
  function dzPicksFor(picks) {
    const want = picks.slice(0, GF_MAX_FETCH);
    if (DS.mode !== 'genres') want.push(DZ_ALL);
    return want;
  }
  function extendWith(recs) {
    if (!DS.root || !recs || !recs.length) return;
    const have = new Set(DS.list.map(akey));
    const add = recs.filter(a => a && a.image && !have.has(akey(a)) && have.add(akey(a)));
    if (!add.length) return;
    for (let i = add.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [add[i], add[j]] = [add[j], add[i]]; }
    // Mixed into the part of the feed not built yet: shelf, Deezer, shelf, Deezer…
    const tail = DS.list.splice(DS.shown), mixed = [];
    while (tail.length || add.length) { if (tail.length) mixed.push(tail.shift()); if (add.length) mixed.push(add.shift()); }
    DS.list.push(...(DS.mode === 'foryou' ? weaveIn(DS.list, mixed) : mixed));
    if (DS.active >= DS.shown - 3) appendBatch();
  }
  function pullDeezer(picks, tok) {
    return Promise.all(dzPicksFor(picks).map(g => genreAlbums(g).then(al => adoptGenre(g, al))))
      .then(lists => { if (tok === DS.buildTok) extendWith([].concat(...lists)); })
      .catch(() => {});
  }
  async function discover() {
    if (DS.discovering || !DS.root || typeof dz !== 'function' || DS.mode === 'disco' || DS.mode === 'pick' || onMap()) return;   // a discography or a pick ends where it ends
    DS.discovering = true;
    const tok = DS.buildTok;
    try {
      const inList = new Set(DS.list.map(a => String(a.artist).toLowerCase()));
      DS.discSeeds = DS.discSeeds || new Set();
      const ok = a => a && a.artistId && !DS.discSeeds.has(a.artistId);
      const near = DS.list.slice(Math.max(0, DS.active - 3), DS.active + 4).filter(ok);
      const pool = near.length ? near : DS.list.filter(ok);
      const seeds = pool.sort(() => Math.random() - 0.5).slice(0, 3);
      if (!seeds.length) return;
      seeds.forEach(a => DS.discSeeds.add(a.artistId));
      const rel = (await Promise.all(seeds.map(a => dz('artist/' + a.artistId + '/related?limit=8').catch(() => null))))
        .flatMap(r => (r && r.data) || [])
        .filter(r => r && r.name && !inList.has(r.name.toLowerCase()));
      const picked = [], seenA = new Set();
      rel.sort(() => Math.random() - 0.5).forEach(r => { if (picked.length < 8 && !seenA.has(r.id)) { seenA.add(r.id); picked.push(r); } });
      const rows = (await Promise.all(picked.map(r => dz('artist/' + r.id + '/albums?limit=20').then(res => {
        const good = ((res && res.data) || [])
          .filter(al => (typeof dzGoodAlbum !== 'function' || dzGoodAlbum(al)) && (al.cover_xl || al.cover_big))
          .sort((x, y) => (y.fans || 0) - (x.fans || 0)).slice(0, 3);
        const al = good[Math.floor(Math.random() * good.length)];
        return al ? { t: al.title, id: al.id, img: al.cover_xl || al.cover_big, a: r.name, aid: r.id, gid: al.genre_id || 0,
          y: parseInt(String(al.release_date || '').slice(0, 4), 10) || 0 } : null;
      }).catch(() => null)))).filter(Boolean);
      const adopted = adoptGenre(DZ_ALL, rows);
      if (tok === DS.buildTok) extendWith(adopted);
    } finally { DS.discovering = false; }
  }

  /* ON THE MAP (algo.html, 12-28): the same page in a frame, its Popular feed being the
     list the map dealt (SD_MAP.rows), in that order and nothing added, so card 5 here is
     cover 5 there. on / off tell the map which one plays and which had no preview. */
  const onMap = () => !!(window.SD_MAP && DS.given && (DS.mode === 'foryou' || (DS.mode === 'pick' && DS.pick && DS.pick.map)));
  /* a genre or vibe picked here is dealt by the map (12-29), which shows how; false = it
     knows too few of those albums, and the usual Deezer list plays. null = back to Popular. */
  function mapPick(p) {
    if (!window.SD_MAP || !SD_MAP.pick) return;
    const its = !!p && (p.tab === 'Genre' || p.tab === 'Vibe'), ok = SD_MAP.pick(its ? { tab: p.tab, w: p.w, sub: p.sub || '' } : null);
    if (p) p.map = its && ok;
    mapGiven();
  }
  function mapGiven() {
    DS.given = SD_MAP.rows().map(m => { const r = adoptGenre(DZ_ALL, [m])[0]; if (r && r._gfill && m.g) r.genre = m.g; if (r) r._why = m.why || ''; return r; }).filter(Boolean);
  }
  if (window.SD_MAP) window.sdDoomMap = {
    refresh() { mapGiven(); paintModeBtns(); if (DS.root && onMap()) { if (DS.audio) DS.audio.pause(); deal(); } },
    // an album pressed on the map: it plays, the nearest to it follow, and the feed is called Algo
    algo() {
      if (!DS.root) { DS.pick = null; DS.mode = 'foryou'; goWall(); return; }
      closePick(true); DS.held = false;
      DS.pick = { tab: 'Algo', w: 'Algo', sub: '', list: null, map: true }; DS.mode = 'pick';
      if (DS.audio) DS.audio.pause();
      mapGiven(); wakeVolume(); deal();
    },
    // chosen on the map's left side (12-29): the same as choosing it in the picker here
    pick(p) {
      if (!DS.root) { DS.pick = null; DS.mode = 'foryou'; SD_MAP.pick(p); goWall(); return; }      // on another page: Swipe opens on it
      closePick(true);
      if (p) choose(p.tab, p.w, p.sub || '');
      else if (DS.mode === 'foryou') mapPick(null); else window.sdDoomForYou();
    },
    go(i, tries) {
      if (!DS.root) { if (!tries) goWall(); if ((tries || 0) < 40) setTimeout(() => window.sdDoomMap.go(i, (tries || 0) + 1), 60); return; }
      DS.held = false;
      if (!onMap()) { DS.mode = 'foryou'; deal(); }
      const j = DS.list.indexOf(DS.given[i]); if (j < 0) return;
      if (j >= DS.shown) appendBatch(j + 2 - DS.shown);
      wakeVolume();
      if (j === DS.active) { if (DS.audio && DS.audio.paused) window.sdDoomToggle(j); return; }
      const c = cardAt(j); if (!c) return;
      prepAround(j); DS.scroller.scrollTop = c.offsetTop;
    },
  };

  function deal(resume) {
    paintModeBtns();
    if (DS.mode === 'disco') { build(resume); return; }
    if (DS.mode === 'pick') { dealPicked(resume); return; }
    if (onMap()) { build(resume); return; }
    const picks = activePicks();
    if (!picks.length || exactMatches(picks).length >= GF_ENOUGH) {
      build(resume);
      if (!resume) pullDeezer(picks, DS.buildTok);   // a resume keeps the order you left
      return;
    }
    const tok = ++DS.gfTok;
    DS.gen++;
    if (DS.obs) DS.obs.disconnect();
    DS.scroller.innerHTML = `<div class="ds-empty"><span class="ds-spin"></span>Finding ${esc(genreLabel())} albums…</div>`;
    const timeout = new Promise(r => setTimeout(r, 9000));
    Promise.race([topUpGenres(picks), timeout]).then(() => {
      if (tok !== DS.gfTok || !DS.root) return;
      build(resume);
      if (!resume) pullDeezer(picks, DS.buildTok);
    });
  }
  /* A vibe, genre or decade: its albums from picks.js in a fresh order. Back
     (resume) keeps the order you left. Nothing came → Popular, with a word. */
  function dealPicked(resume) {
    const p = DS.pick, tok = ++DS.gfTok;
    if (p.map) {
      const go = () => { const real = p.real || [], g = DS.given.slice(), out = []; let i = 0; g.forEach(a => { if (real[i]) out.push(real[i++]); out.push(a); }); while (i < real.length) out.push(real[i++]); p.list = out; build(resume); };
      if (!SD_MAP.real() || p.real) { go(); return; }
      // too few on the map: every other card is from Deezer's own list for it
      const late = new Promise(r => setTimeout(r, 6000, []));
      Promise.race([SDPicks.albums(p.tab, p.w, p.sub).catch(() => []), late]).then(l => {
        const here = new Set(DS.given.map(a => a.artist + '|' + a.album)); p.real = l.map(a => [Math.random(), a]).sort((x, y) => x[0] - y[0]).map(x => x[1]).filter(a => !here.has(a.artist + '|' + a.album) && !(SD_MAP.off && SD_MAP.off(a.deezerId))).slice(0, 40);
        if (p.real.length) SDPicks.adopt(p.real, p.tab === 'Genre' ? p.sub || p.w : '');
        if (tok === DS.gfTok && DS.root && DS.pick === p && DS.mode === 'pick') { SD_MAP.real(p.real.length); go(); }
      });
      return;
    }
    const mix = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    if (p.tab === 'Popular') {                      // Friends / Listen later: in their own order
      if (!resume || !p.list) p.list = MINE[p.w]();
      SDPicks.adopt(p.list, '');
      build(resume);
      if (!p.list.length) DS.scroller.innerHTML = `<div class="ds-empty is-none">${NONE[p.w]}<button onclick="event.stopPropagation(); sdDoomForYou()">Back to ${popName()}</button></div>`;
      return;
    }
    if (p.list) { if (!resume) mix(p.list); build(resume); return; }
    DS.gen++;
    if (DS.obs) DS.obs.disconnect();
    DS.scroller.innerHTML = `<div class="ds-empty"><span class="ds-spin"></span>Finding ${esc(genreLabel())} albums…</div>`;
    SDPicks.albums(p.tab, p.w, p.sub).catch(() => []).then(l => {
      if (l.length) { SDPicks.adopt(l, p.tab === 'Genre' ? p.sub || p.w : ''); p.list = mix(l.slice()); }
      if (tok !== DS.gfTok || !DS.root || DS.pick !== p || DS.mode !== 'pick') return;
      if (p.list) { build(resume); return; }
      DS.scroller.innerHTML = `<div class="ds-empty">Couldn’t load ${esc(genreLabel())}.<button onclick="event.stopPropagation(); sdDoomForYou()">Back to ${popName()}</button></div>`;
    });
  }
  window.sdDoomForYou = function () {
    if (!DS.root) return;
    window.sdDoomGenreClose();
    if (DS.mode === 'foryou') return;
    DS.mode = 'foryou';
    if (DS.audio) DS.audio.pause();
    haptic();
    mapPick(null);
    deal();
  };

  // The CD: pause / resume.
  window.sdDoomToggle = function (i) {
    if (i !== DS.active) return;
    const el = audio();
    haptic();
    wakeVolume();
    DS.held = false;
    if (!el.src || DS.track < 0) { playTrack(i); return; }
    if (el.paused) el.play().catch(() => {}); else el.pause();
  };

  /* ── the score + the rail ─────────────────────────────────────────────── */
  function repaintState(i) {
    const a = DS.list[i], card = cardAt(i);
    if (!a || !card) return;
    const d = draftOf(a);
    card.querySelector('.ds-fav').classList.toggle('on', !!d.fav);
    card.querySelector('.ds-likes').textContent = albumLikes(i);
    card.querySelector('.ds-listened').classList.toggle('on', !!d.listened);
    card.querySelector('.ds-later').classList.toggle('on', !!d.later);
    /* Reviews turns violet once YOU've written one (Eric 11-24). (This line used to
       toggle .ds-add, gone with the + button on 11-23 — the null threw and
       stopped the score repainting.) */
    card.querySelector('.ds-cmt').classList.toggle('mine', !!(d.text || '').trim());
    const sc = card.querySelector('.ds-score');
    sc.classList.toggle('is-mine', d.rating > 0);
    sc.innerHTML = scoreInner(a, d);
  }

  /* The album's like count (round 24), shown over the heart once YOU like it.
     Mock like every count in the app: seeded off its review count, plus you. */
  function reviewsN(i) {                          // the album's review count, as the app shows it everywhere (fmtRc)
    const a = DS.list[i], n = (a && a.reviewCount) || 0;
    return typeof window.fmtRc === 'function' ? window.fmtRc(n) : String(n);
  }
  function albumLikes(i) {
    const a = DS.list[i];
    if (!a) return '';
    const n = Math.round((a.reviewCount || 4000) * 0.62) + (draftOf(a).fav ? 1 : 0);
    return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
  }
  window.sdDoomFav = function (btn, i) {
    const a = DS.list[i];
    if (!a || typeof writeDraftFlag !== 'function') return;
    const on = !draftOf(a).fav;
    writeDraftFlag(subjOf(a), 'fav', on);
    btn.classList.toggle('on', on);
    btn.querySelector('.ds-likes').textContent = albumLikes(i);
    if (on) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
    haptic();
  };

  // Listened / Listen later: the same flags as the review sheet and the album page's row.
  window.sdDoomFlag = function (btn, i, k) {
    const a = DS.list[i];
    if (!a || typeof writeDraftFlag !== 'function') return;
    const on = !draftOf(a)[k];
    writeDraftFlag(subjOf(a), k, on);
    btn.classList.toggle('on', on);
    haptic();
  };

  // Quick rate on the discs under the big number: the left half of a disc is a
  // half. Tap your own rating again to clear it.
  window.sdDoomRate = function (e, i) {
    const star = e.target.closest('.ds-star');
    const a = DS.list[i];
    if (!star || !a || typeof writeDraftFlag !== 'function') return;
    const r = star.getBoundingClientRect();
    let v = +star.dataset.v - ((e.clientX - r.left) < r.width / 2 ? 0.5 : 0);
    if (draftOf(a).rating === v) v = 0;
    writeDraftFlag(subjOf(a), 'rating', v);
    haptic();
    repaintState(i);
  };

  window.sdDoomReview = function (btn, i) {
    const a = DS.list[i];
    if (!a || typeof openLogSheet !== 'function') return;
    openLogSheet(btn, Object.assign(subjOf(a), { ref: a }));
    // the sheet can change the rating / heart — repaint once it closes
    clearInterval(DS.watch);
    DS.watch = setInterval(() => {
      if (document.querySelector('.sd-log-overlay.open')) return;
      clearInterval(DS.watch);
      repaintState(i);
    }, 400);
  };

  /* REVIEWS → the album page, glided down to its reviews (as the wall's "See
     all reviews" does), and Back lands you here again — same genres, same
     album, same song, same second (round 10).
     openAlbumPage from Trending navigates HOME and pushes Trending's snapshot
     onto backStack (a top-level let in app.js — reachable by name, not on
     window). Back re-renders Trending from scratch, which drops this overlay,
     so the goBack wrapper below re-opens it once THAT snapshot is popped. A
     nav-tab tap clears the stack and the pending resume with it. */
  // mode: 'reviews' (the rail's button: album page, glided to its reviews) ·
  // 'album' (the title) · 'artist' (the artist's name). Back returns here in all three.
  window.sdDoomOpenAlbum = function (i, mode) {
    const a = DS.list[i];
    if (!a || typeof openAlbumPage !== 'function') return;
    if (mode === 'artist' && typeof openArtistPageFor !== 'function') return;
    const el = DS.audio;
    DS.resume = {
      key: a.artist + '|' + a.album, n: DS.track, t: el && !isNaN(el.currentTime) ? el.currentTime : 0,
      genres: DS.genres.slice(), mode: DS.mode, list: DS.mode === 'foryou' ? DS.list : null,
      depth: typeof backStack !== 'undefined' ? backStack.length : 0,
    };
    hookCoverHome();
    window.sdDoomClose();
    if (mode === 'artist') { openArtistPageFor(a.artist); return; }
    openAlbumPage(a);
    if (mode !== 'album') setTimeout(() => { if (typeof fbGlideToReviews === 'function') fbGlideToReviews(); }, 450);
  };
  function resumeDoom(st, tries) {
    // csharpdeveloper: Trending has no Swipe button any more — the screen itself is the host.
    const btn = [...document.querySelectorAll('.s-wall2')].find(e => e.offsetParent !== null);
    if (!btn) { if ((tries || 0) < 40) setTimeout(() => resumeDoom(st, (tries || 0) + 1), 60); else DS.resuming = false; return; }
    DS.resuming = false;
    DS.genres = st.genres; DS.mode = st.mode || 'foryou';
    activePicks().concat(DZ_ALL).forEach(g => { const h = gcRead()[g.toLowerCase()]; if (h) adoptGenre(g, h.albums); });
    window.sdDoomOpen(btn, st);
  }
  const _goBack = window.goBack;
  if (typeof _goBack === 'function') {
    window.goBack = function () {
      /* Is the album page's cover on screen as Back is pressed? Only then can
         it glide into the CD. Scrolled down to the reviews (the Reviews
         button) or on the artist page, the cover is out of sight — a glide
         would drop in from off the top — so the feed opens with a CIRCLE
         REVEAL out of the CD instead (round 18). Measured BEFORE the real
         goBack, while the page is still there. */
      const cover = [...document.querySelectorAll('.s-home-v3--album:not(.s-home-v3--artist) .v3-album')].find(e => e.offsetParent);
      const r = cover && cover.getBoundingClientRect();
      const coverSeen = !!(r && r.width && r.bottom > 80 && r.top < window.innerHeight - 80);
      const out = _goBack.apply(this, arguments);
      const st = DS.resume;
      if (st && typeof backStack !== 'undefined' && backStack.length <= st.depth) {
        DS.resume = null;
        st.reveal = !coverSeen;
        DS.landingMorph = coverSeen;                  // the cover's glide aims at our CD
        setTimeout(() => { DS.landingMorph = false; }, 1200);
        DS.resuming = true;                           // TRENDING IS SWIPE: the auto-open stands down
        setTimeout(() => resumeDoom(st), 0);
      }
      return out;
    };
  }
  /* BACK INTO THE CD (round 16). Back from an album page runs morph.js:
     the cover glides to wherever sdFindCoverHome says it came from — the
     Trending deck's front card. While a scroll-mode resume is pending the
     answer is this feed's CD instead, so the square cover shrinks into the
     disc and rounds into a circle as it lands (the disc is 50% round, and
     the ghost animates border-radius to the target's). The finder returns
     nothing until the feed has re-opened on that album; morph.js polls it. */
  /* ⚠ Hooked LAZILY (from sdDoomOpenAlbum): morph.js loads AFTER this file,
     so at load time there is no sdFindCoverHome to wrap. */
  function hookCoverHome() {
    const f = window.sdFindCoverHome;
    if (typeof f !== 'function' || f._ds) return;
    const wrapped = function (album) {
      if (DS.resume) return null;                   // leaving for a review-scrolled page: no glide target yet
      if (DS.landingMorph) {
        const c = DS.root && cardAt(DS.active);
        return c && DS.list[DS.active] === album ? DS.root.querySelector('.ds-fixcd .ds-fx.cur .ds-disc') : null;
      }
      return f.apply(this, arguments);
    };
    wrapped._ds = true;
    window.sdFindCoverHome = wrapped;
  }

  const _navTab = window.sdNavTab;
  if (typeof _navTab === 'function') {
    window.sdNavTab = function (id) {
      // With the nav shown over Swipe (11-09), Trending's own icon is "you are here": a no-op.
      if (id === 'wall' && DS.root && DS.root.isConnected) return;
      DS.resume = null; return _navTab.apply(this, arguments);
    };
  }

  /* REVIEWS WHILE YOU LISTEN (round 22). The left rail's Reviews opens a sheet
     over the lower part of the feed — the CD keeps spinning above it and the
     preview keeps playing. The cards are the album page's own
     (populateReviewList, given the panel as its "screen": it only needs
     _album and a .v3-rev-list inside), so likes, threads and the review popup
     (z 220, above this overlay) all work. "Album page ›" is the old route. */
  window.sdDoomReviews = function (i) {
    const a = DS.list[i], sh = DS.root && DS.root.querySelector('.ds-rsheet:not(.ds-fsheet)');
    if (!a || !sh || typeof populateReviewList !== 'function') return;
    const panel = sh.querySelector('.ds-rpanel');
    panel._album = a;
    DS.rsheetI = i;
    const rb = cardAt(i) && cardAt(i).querySelector('.ds-cmt'); if (rb) rb.classList.add('on');   // its count shows once pressed (11-24)
    populateReviewList(panel, 'popular');
    sh.querySelector('.ds-rbody').scrollTop = 0;
    sh.hidden = false;
    requestAnimationFrame(() => sh.classList.add('open'));
    haptic();
  };
  window.sdDoomReviewsClose = function () {
    const sh = DS.root && DS.root.querySelector('.ds-rsheet:not(.ds-fsheet)');
    if (!sh || sh.hidden) return;
    sh.classList.remove('open');
    setTimeout(() => { if (!sh.classList.contains('open')) sh.hidden = true; }, 280);
  };
  /* + in the reviews sheet's top right (Eric 11-24): the log sheet for this
     album opens over the reviews; once it closes the list is rebuilt, so a
     review just written shows at the top. */
  window.sdDoomReviewAdd = function (btn) {
    const i = DS.rsheetI;
    if (i == null) return;
    window.sdDoomReview(btn, i);
    const sh = DS.root && DS.root.querySelector('.ds-rsheet:not(.ds-fsheet)');
    clearInterval(DS.rwatch);
    DS.rwatch = setInterval(() => {
      if (document.querySelector('.sd-log-overlay.open')) return;
      clearInterval(DS.rwatch);
      if (sh && !sh.hidden && DS.rsheetI === i && typeof populateReviewList === 'function') populateReviewList(sh.querySelector('.ds-rpanel'), 'popular');
    }, 400);
  };
  window.sdDoomReviewsPage = function () {
    const i = DS.rsheetI;
    window.sdDoomReviewsClose();
    if (i != null) window.sdDoomOpenAlbum(i);
  };

  /* Anything that navigates away while the feed is up (a face in a review →
     that profile) takes the feed down first, or the preview would keep
     playing over the next screen. */
  const _navigate = window.navigate;
  if (typeof _navigate === 'function') {
    window.navigate = function (id) {
      if (DS.root) window.sdDoomClose();
      const out = _navigate.apply(this, arguments);
      if (id === 'wall') trendingOpen();
      return out;
    };
  }

  /* TRENDING IS SWIPE (csharpdeveloper, Eric 2026-11-09: "take out the
     trending options at the top and just put swipe mode as the trending
     option"). Landing on the Trending screen opens Swipe over it, once the
     screen has painted. A Back that is resuming the feed (DS.resuming) opens
     it itself, with its place kept, so this stands down. The X leaves
     Trending for Home rather than uncovering an empty page. */
  function trendingOpen(tries) {
    if (DS.resuming || DS.root) return;
    const scr = [...document.querySelectorAll('.s-wall2')].find(e => e.offsetParent !== null);
    if (!scr) { if ((tries || 0) < 40) setTimeout(() => trendingOpen((tries || 0) + 1), 60); return; }
    window.sdDoomOpen(scr);
  }
  /* OPEN WITH AN ALBUM (csharpdeveloper, Eric 12-01: "in the dms … if u press
     the cd it takes you to the trending swipe page and opens the album up with
     the previews"). sdDoomUnlock() runs INSIDE the tap (iOS only lets audio
     start from a gesture, and the album may need fetching first); then
     sdDoomOpenWith(album) goes to Trending and deals the feed with that album
     at the top, its preview playing. Trending's own auto-open stands down
     (DS.resuming) so the feed isn't dealt twice. */
  window.sdDoomUnlock = function () {
    try { const el = audio(); wakeVolume(); if (typeof silentClipUrl === 'function') { el.src = silentClipUrl(); el.play().catch(() => {}); } } catch (e) {}
  };
  window.sdDoomOpenWith = function (album) {
    if (!album) return;
    DS.lead = album;
    goWall();
  };
  /* THE ARTIST PAGE'S PREVIEW BUTTON (Eric 12-01): Swipe through that artist's
     albums (mode 'disco'), starting on the one they're best known for here
     (most reviewed on the shelf), later ones next, then the earlier. */
  window.sdArtistPreview = async function (btn) {
    const scr = btn && btn.closest('.s-home-v3');
    const a = (scr && scr._album) || window.activeAlbum;
    if (!a || !a.artist || btn.classList.contains('busy')) return;
    window.sdDoomUnlock();                          // inside the tap, for iOS
    haptic();
    btn.classList.add('busy');
    const name = a.artist;
    let list = await discography(name, a.artistId || 0);
    btn.classList.remove('busy');
    if (!list.length) return;
    const best = (window.ARCHIVE || []).filter(x => x.artist === name).sort((x, y) => (y.reviewCount || 0) - (x.reviewCount || 0))[0];
    const i = best ? list.findIndex(x => x === best || String(x.album).toLowerCase() === String(best.album).toLowerCase()) : -1;
    if (i > 0) list = list.slice(i).concat(list.slice(0, i));
    DS.disco = { name, list };
    DS.mode = 'disco';
    goWall();
  };
  function goWall() {
    DS.resuming = DS.toHear = true;
    const visible = () => [...document.querySelectorAll('.s-wall2')].find(e => e.offsetParent !== null);
    if (!visible() && typeof sdNavTab === 'function') sdNavTab('wall');
    const go = tries => {
      const scr = visible();
      if (!scr) { if (tries < 40) { setTimeout(() => go(tries + 1), 60); return; } DS.resuming = DS.toHear = false; DS.lead = null; return; }
      DS.resuming = false;
      window.sdDoomOpen(scr);
    };
    go(0);
  };
  /* The beta views from the Genres sheet; their X comes back to Swipe (sdBetaBack). */
  window.sdDoomBeta = function (kind) {
    const scr = DS.root && DS.root.closest('.app-screen');
    if (!scr) return;
    window.sdDoomGenreClose();
    if (kind === 'qs' && typeof window.sdQuoteOpen === 'function') window.sdQuoteOpen(scr);
    else if (kind === 'cp' && typeof window.sdCpLaunch === 'function') window.sdCpLaunch(scr);
  };
  (window.sdPreviewStops = window.sdPreviewStops || []).push(() => { if (DS.audio && !DS.audio.paused) DS.audio.pause(); });
  window.sdBetaBack = function () { setTimeout(() => trendingOpen(), 0); };
  window.sdDoomExit = function () {
    const onWall = !!(DS.root && DS.root.closest('.s-wall2'));
    window.sdDoomClose();
    if (onWall && typeof sdNavTab === 'function') sdNavTab('home');
  };
  // Booted straight onto Trending (?screen=wall): open it there too.
  const _trBoot = () => setTimeout(() => trendingOpen(), 300);
  if (document.readyState === 'complete') _trBoot(); else window.addEventListener('load', _trBoot);

  /* SHARE (round 26): the app's own share sheet (share.js) with this album's
     card — your rating and words on it if you have them, else just the
     record. The sheet mounts in the phone screen at z 200, over the feed. */
  window.sdDoomShare = function (btn, i) {
    const a = DS.list[i];
    if (!a || typeof openShareSheet !== 'function' || typeof shareJobReview !== 'function') return;
    const d = draftOf(a);
    const job = shareJobReview(a, { rating: d.rating || 0, text: d.text || '', songs: [] });
    if (!(d.rating > 0 || (d.text || '').trim())) job.title = 'Share this album';
    haptic();
    openShareSheet(btn, job);
  };

  window.sdDoomService = function (btn, i, svc) {
    const a = DS.list[i];
    if (a && typeof serviceGo === 'function') serviceGo(btn, svc, a, null);
  };
})();
