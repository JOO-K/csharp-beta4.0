/* ════════════════════════════════════════════════════════════════════════════
   ARTIST PROMOS IN SWIPE (csharpdeveloper, 12-10 → 12-11).
   History: two rounds of porting the website's 5 themes were parked
   (promos-old/); then Eric restarted from one card — the Aerosmith logo on
   beige — "so I can dial it in", with the CD opening into it as a circle.

   NOW: the circle opens onto THE POSTER, and the poster is CLOTH.
   · one sheet of aged paper (aero-paper.jpg) with the ink logo, the stencil
     titles and the TOUR DATES printed in, drawn ONCE into a canvas
     (poster()) and cached;
   · the circle's face (doomscroll.js veil) is that same canvas, so when the
     circle lands and the card takes over, nothing jumps;
   · the card is the WEBSITE'S CLOTH SIM (12-11 round 7, Eric: "the cloth
     isnt dropping … i really like the sim we have on the website"): paper
     pasted to the wall, gravity, flaps that sag, pieces that drop. A TAP
     tears a ragged hole and its piece FALLS; the hole's edge is crisp (a
     mask in the poster's UV space trims duplicated triangles on each side
     of the ragged line — see CLOTH). No drag-rip, no hold (hold is kept for
     later).
   · the hint is an animated press icon (DOM, .ae-hint), gone after the
     first tap; no words;
   · UNDER the cloth: the promo art — Aerosmith photo (Deezer), titles and a
     PRE-SAVE button. Taps go through wherever there's a hole.
   · preloaded: the cloth is built while the promo is still 2 screens away
     (IntersectionObserver) and freed 2 screens behind; it only SIMULATES
     while the card is the one on screen (.is-on), and goes back to flat when
     it leaves, so the circle's picture always matches it on the way in.

   12-11: FOUR PROMOS in a shuffled bag (MODS at the end): AEROSMITH (this
   poster), BURIAL (the website's night-bus window, rain fixed for phones),
   ILLENIUM (a clean page; ENTER EXPERIENCE = the phone as the opening of a
   tiny room with a clay DJ under a chandelier, promo-room.js), FOO FIGHTERS (the same burning paper,
   slower, over the band photo). Each is { html, face(W,H), mount(pr, m) }: face = the painted canvas
   the circle opens onto (none for Burial); mount builds it 2 screens ahead and
   pushes its teardown onto m.stops; whileOn() runs a loop only while the card
   is the one on screen.

   doomscroll.js owns WHERE they go (every 4th card, sd-doom-promos switch on
   the Genres page), the circle (promoVeil) and the audio/CD hand-off.
   window.SDPromo = { ids, pick(), html(id), observe(el, scroller), face(el, faceEl), focus(el), blur() }
   ════════════════════════════════════════════════════════════════════════════ */
(function () {
  const buzz = ms => { try { if (typeof sdHaptic === 'function') sdHaptic(ms || 8); } catch (e) {} };
  function rand(seed) {   // SD.rand from the website: seeded mulberry32
    let h = 1779033703 ^ String(seed).length;
    for (let i = 0; i < String(seed).length; i++) { h = Math.imul(h ^ String(seed).charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    let a = h >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const IMGS = {};
  const IMG = src => IMGS[src] || (IMGS[src] = new Promise(res => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => res(i)); i.onerror = () => res(null); i.src = src; }));
  const killGL = gl => { try { const x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {} };
  const DZ = path => (typeof dz === 'function' ? dz(path) : Promise.resolve(null)).catch(() => null);
  let ARTIST = null;
  const artist = () => ARTIST || (ARTIST = DZ('search/artist?limit=1&q=aerosmith').then(r => r && r.data && r.data[0]));
  const DPR = () => Math.min(2, devicePixelRatio || 1);
  // preload everything the poster needs as soon as the app starts
  ['images/mk/aero-paper.jpg', 'images/mk/aero-logo-ink.png', 'images/mk/aero-logo.png'].forEach(IMG);
  const fontsP = () => (document.fonts && document.fonts.load)
    ? Promise.all([document.fonts.load('40px "Saira Stencil One"'), document.fonts.load('700 12px "DM Sans"')]).catch(() => {})
    : Promise.resolve();
  const STENCIL = '"Saira Stencil One", "DM Sans", sans-serif';

  /* ── THE POSTER, painted once per screen size (texture + circle face) ── */
  const POSTERS = {};
  function poster(W, H) {
    const key = W + 'x' + H;
    return POSTERS[key] || (POSTERS[key] = (async () => {
      const [paper, logo] = await Promise.all([IMG('images/mk/aero-paper.jpg'), IMG('images/mk/aero-logo-ink.png'), fontsP()]);
      const c = document.createElement('canvas'), dpr = DPR();
      c.className = 'ae-snap';
      c.width = Math.min(2048, Math.round(W * dpr)); c.height = Math.min(4096, Math.round(H * dpr));
      const g = c.getContext('2d'); g.scale(c.width / W, c.height / H);
      const T = 640;
      if (paper) for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) g.drawImage(paper, x, y, T, T);
      else { g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, W, H); }
      g.globalCompositeOperation = 'multiply'; c._hintY = printPhone(g, W, H, logo); g.globalCompositeOperation = 'source-over';
      return c;
    })());
  }
  /* the print (12-11: + the tour dates; no instruction words — the press icon
     is DOM). Laid out on an 844-tall design frame and scaled down to fit
     shorter phones. Returns the y of the band left for the press icon. */
  const TOUR = [
    ['10.31', 'BOSTON, MA', 'SOLD OUT'], ['11.03', 'NEW YORK, NY', 'SOLD OUT'], ['11.06', 'PHILADELPHIA, PA', 'TICKETS'],
    ['11.09', 'CHICAGO, IL', 'TICKETS'], ['11.12', 'DETROIT, MI', 'TICKETS'], ['11.15', 'TORONTO, ON', 'TICKETS'],
    ['11.19', 'DENVER, CO', 'TICKETS'], ['11.22', 'LOS ANGELES, CA', 'TICKETS'],
  ];
  function printPhone(g, W, H, logo) {
    const k = Math.min(1, (H - 110) / 734);
    const sp = v => { try { g.letterSpacing = v; } catch (e) {} };
    g.save(); g.translate(W / 2, 0); g.scale(k, k);
    const ink = '#1a120d', rust = '#8a3a16';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    sp('2px'); g.fillStyle = 'rgba(26,18,13,.45)'; g.font = '700 9.5px "DM Sans", sans-serif'; g.fillText('MOCKUP · FICTIONAL RELEASE', 0, 84);
    const lw = Math.min(W / k * 0.66, 280), y0 = 98;
    if (logo) g.drawImage(logo, -lw / 2, y0, lw, lw * logo.height / logo.width);
    const y1 = y0 + lw * 279 / 647 + 46;
    sp('0px'); g.fillStyle = ink;
    g.font = `400 54px ${STENCIL}`; g.fillText('NIGHT TRAIN', 0, y1);
    g.font = `400 26px ${STENCIL}`; g.fillText('TO BOSTON', 0, y1 + 36);
    sp('2px'); g.fillStyle = rust; g.font = '700 12px "DM Sans", sans-serif'; g.fillText('THE LIVE ALBUM  ·  10.31.27', 0, y1 + 62);
    const hintY = y1 + 112;                       // the press icon's band
    let y = y1 + 172;
    sp('1px'); g.fillStyle = ink; g.font = `400 21px ${STENCIL}`; g.fillText("THE NIGHT TRAIN TOUR '27", 0, y);
    g.fillRect(-150, y + 12, 300, 2);
    y += 44;
    const rowH = Math.max(22, Math.min(31, (734 - y) / TOUR.length));
    TOUR.forEach(([d, city, tag]) => {
      g.textAlign = 'left'; sp('0px'); g.fillStyle = ink; g.font = `400 19px ${STENCIL}`; g.fillText(d, -150, y);
      sp('1.5px'); g.font = '700 12.5px "DM Sans", sans-serif'; g.fillText(city, -92, y - 1);
      const cw = g.measureText(city).width;
      g.textAlign = 'right'; g.fillStyle = tag === 'SOLD OUT' ? rust : ink; g.font = '700 10.5px "DM Sans", sans-serif'; g.fillText(tag, 150, y - 1);
      const tw = g.measureText(tag).width;
      g.fillStyle = 'rgba(26,18,13,.4)';
      for (let x = -92 + cw + 8; x < 150 - tw - 8; x += 5) g.fillRect(x, y - 4, 1.6, 1.6);   // dotted leader
      y += rowH;
    });
    g.restore(); sp('0px'); g.textAlign = 'center';
    return hintY * k;
  }

  /* ── THE CLOTH (12-11 round 7) ─────────────────────────────────────────────
     Eric: "the cloth isnt dropping … i really like the sim we have on the
     website". So this is the WEBSITE'S sim again (themes.js CLOTH): a 2D
     verlet sheet PASTED to the wall (every point glued until something
     peels it), pinned round its edge, gravity, links that SNAP past 1.6×,
     a peel that spreads to anything being pulled on, flaps that sag and
     pieces that drop away; the lifted paper darkens; a soft shadow under it.
     It sleeps when nothing moves, which is why it's light.
     What's new is the TAP (no drag-rip, no hold): a tap tears a ragged HOLE
     and the piece that comes out FALLS. To keep the hole's edge crisp at any
     mesh size, the cut doesn't follow the grid: every triangle the ragged
     ring crosses is DUPLICATED — one copy stays with the paper, one goes with
     the falling piece, each with its own copies of the points across the line
     — and a MASK texture in the poster's own UV space trims each copy to its
     side of the ragged line (paper outside, piece inside), with a fibre rim.
     Round the hole the paper peels loose and a couple of short tears run out
     from it, so flaps hang and swing. */
  function CLOTH(host, cv, tex, onTap) {
    const W = cv.clientWidth, H = cv.clientHeight, dpr = DPR();
    if (!W || !H) return null;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) { const g = cv.getContext('2d'); if (g) g.drawImage(tex, 0, 0, cv.width, cv.height); return { stop() {} }; }   // no WebGL: a plain poster
    const VS = 'attribute vec2 p;attribute vec2 uv;attribute float s;attribute float e;attribute float sd;uniform vec2 res;uniform vec2 off;varying vec2 v;varying float sh;varying float ed;varying float side;void main(){vec2 q=(p+off)/res*2.0-1.0;gl_Position=vec4(q.x,-q.y,0,1);v=uv;sh=s;ed=e;side=sd;}';
    const FS = [
      'precision mediump float;uniform sampler2D t;uniform sampler2D mk;uniform float shadow;varying vec2 v;varying float sh;varying float ed;varying float side;',
      'void main(){',
      '  float m=texture2D(mk,v).r;',
      '  float hole=smoothstep(0.62,0.8,m);',                 // 1 inside a hole's ragged line
      '  float a=side>0.5?hole:1.0-hole;',                    // paper keeps the outside, a falling piece the inside
      '  if(a<0.004)discard;',
      '  if(shadow>0.5){gl_FragColor=vec4(0.0,0.0,0.0,0.32*a);return;}',
      '  vec3 c=texture2D(t,v).rgb;',
      '  float fib=side>0.5?1.0-smoothstep(0.8,0.95,m):smoothstep(0.1,0.42,m);',   // torn fibres along the line, both sides
      '  c=mix(c,vec3(0.97,0.945,0.88),max(fib,ed)*0.5);',
      '  gl_FragColor=vec4(c*sh*a,a);',
      '}'].join('');
    const shd = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, shd(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, shd(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const loc = {}; ['p', 'uv', 's', 'e', 'sd'].forEach(k => loc[k] = gl.getAttribLocation(pr, k)); ['res', 'off', 'shadow', 't', 'mk'].forEach(k => loc[k] = gl.getUniformLocation(pr, k));
    const buf = {}; ['p', 'uv', 's', 'e', 'sd', 'i'].forEach(k => buf[k] = gl.createBuffer());
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, cv.width, cv.height);
    const texParams = () => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    const tx = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex); texParams();
    const MS = 1.6, mc = document.createElement('canvas'); mc.width = Math.round(W * MS); mc.height = Math.round(H * MS);
    const mg = mc.getContext('2d');
    const mx = gl.createTexture();
    const uploadMask = () => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mc); };
    mg.fillStyle = '#000'; mg.fillRect(0, 0, mc.width, mc.height);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mx); texParams(); uploadMask();
    gl.uniform1i(loc.t, 0); gl.uniform1i(loc.mk, 1);

    // ── the mesh (website: right + down links; 10px here, it was 18 on desktop) ──
    const SP = 7, TEAR = 1.6, PEEL = 1.16, GRAV = 0.62;   // 12-11 round 9 (Eric: on desktop a few cuts and it falls under its own weight; on the phone it barely falls): heavier (gravity 0.32 → 0.62), peel 1.25 → 1.16, and the sim now keeps real time on slow phones (substeps)
      // 12-11 round 8: 7px mesh (was 10)   // the website used 1.03; on a phone-tall sheet under gravity that peeled the WHOLE poster (tested: 1 tap at 1.03, 4 taps at 1.1–1.15); 1.25 keeps every peel round its tear
    const C = Math.ceil(W / SP) + 1, Rw = Math.ceil(H / SP) + 1, n0 = C * Rw;
    const VCAP = Math.min(65000, n0 + 12000);
    const P = new Float32Array(VCAP * 2), PP = new Float32Array(VCAP * 2), REST = new Float32Array(VCAP * 2), UV = new Float32Array(VCAP * 2);
    const S = new Float32Array(VCAP).fill(1), E = new Float32Array(VCAP), SD = new Float32Array(VCAP), pin = new Uint8Array(VCAP), glue = new Uint8Array(VCAP);
    let nv = 0;
    function addV(x, y, u, v, side, gl0, px, py) {
      if (nv >= VCAP) return -1;
      const k = nv++;
      P[k * 2] = px != null ? px : x; P[k * 2 + 1] = py != null ? py : y; PP[k * 2] = P[k * 2]; PP[k * 2 + 1] = P[k * 2 + 1];
      REST[k * 2] = x; REST[k * 2 + 1] = y; UV[k * 2] = u; UV[k * 2 + 1] = v; SD[k] = side; glue[k] = gl0; pin[k] = 0; E[k] = 0; S[k] = 1;
      return k;
    }
    const idx = (i, j) => j * C + i;
    for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) {
      const x = Math.min(W, i * SP), y = Math.min(H, j * SP), k = addV(x, y, x / W, y / H, 0, 1);
      pin[k] = (i === 0 || j === 0 || i === C - 1 || j === Rw - 1) ? 1 : 0;   // pasted all round the edge
    }
    // links (typed, with spare room for the ones a tear adds) + a lookup by pair
    const LCAP = n0 * 2 + 40000;
    const LA = new Int32Array(LCAP), LB = new Int32Array(LCAP), LR = new Float32Array(LCAP), OK = new Uint8Array(LCAP);
    let nL = 0;
    const LMAP = new Map();
    const lkey = (a, b) => a < b ? a * 70000 + b : b * 70000 + a;
    function link(a, b) {
      const key = lkey(a, b); let m = LMAP.get(key);
      if (m != null) return m;
      if (nL >= LCAP) return -1;
      m = nL++; LA[m] = a; LB[m] = b; OK[m] = 1;
      LR[m] = Math.hypot(REST[b * 2] - REST[a * 2], REST[b * 2 + 1] - REST[a * 2 + 1]);
      LMAP.set(key, m); return m;
    }
    // triangles: 3 points + the 2 links that hold them (the website's rule: a triangle shows while both live)
    const TCAP = n0 * 2 + 40000;
    const T = new Int32Array(TCAP * 3), TL = new Int32Array(TCAP * 2), TOK = new Uint8Array(TCAP);
    let nT = 0;
    function tri(a, b, c, l0, l1) { if (nT >= TCAP) return; const t = nT++; T[t * 3] = a; T[t * 3 + 1] = b; T[t * 3 + 2] = c; TL[t * 2] = l0; TL[t * 2 + 1] = l1; TOK[t] = 1; }
    for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) { if (i < C - 1) link(idx(i, j), idx(i + 1, j)); if (j < Rw - 1) link(idx(i, j), idx(i, j + 1)); }
    for (let j = 0; j < Rw - 1; j++) for (let i = 0; i < C - 1; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i, j + 1), d = idx(i + 1, j + 1);
      tri(a, b, c, link(a, b), link(a, c)); tri(b, d, c, link(b, d), link(c, d));
    }
    let nIdx = 0, dirty = true;
    function indices() {
      const I = [], Ip = [];   // paper first, falling pieces drawn over it
      for (let t = 0; t < nT; t++) {
        if (!TOK[t] || !OK[TL[t * 2]] || !OK[TL[t * 2 + 1]]) continue;
        const a = T[t * 3];
        (SD[a] > 0.5 ? Ip : I).push(a, T[t * 3 + 1], T[t * 3 + 2]);
      }
      const all = new Uint16Array(I.length + Ip.length); all.set(I); all.set(Ip, I.length);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.DYNAMIC_DRAW); nIdx = all.length; dirty = false;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.uv); gl.bufferData(gl.ARRAY_BUFFER, UV.subarray(0, nv * 2), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.sd); gl.bufferData(gl.ARRAY_BUFFER, SD.subarray(0, nv), gl.STATIC_DRAW);
    }
    function sim() {   // the website's step, verbatim in spirit
      let energy = 0;
      for (let k = 0; k < nv; k++) {
        if (pin[k] || glue[k]) continue;
        const x = P[k * 2], y = P[k * 2 + 1], vx = (x - PP[k * 2]) * 0.97, vy = (y - PP[k * 2 + 1]) * 0.97;
        PP[k * 2] = x; PP[k * 2 + 1] = y;
        if (y > H + 400) continue;                                    // long gone: stop working on it
        P[k * 2] = x + vx; P[k * 2 + 1] = y + vy + GRAV;               // gravity
        energy += vx * vx + vy * vy;
      }
      for (let it = 0; it < 4; it++) {
        for (let m = 0; m < nL; m++) {
          if (!OK[m]) continue;
          const a = LA[m], b = LB[m];
          if ((pin[a] || glue[a]) && (pin[b] || glue[b])) continue;    // both ends stuck to the wall: nothing to do (most of the sheet — this is what keeps it cheap)
          const dx = P[b * 2] - P[a * 2], dy = P[b * 2 + 1] - P[a * 2 + 1], d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
          if (d > LR[m] * TEAR) { OK[m] = 0; dirty = true; glue[a] = glue[b] = 0; E[a] = E[b] = 1; continue; }   // SNAP — both ends come loose
          if (d > LR[m] * PEEL) { glue[a] = glue[b] = 0; }                                                // the peel spreads
          const pa = pin[a] || glue[a], pb = pin[b] || glue[b];
          const f = (d - LR[m]) / d, wa = pa ? 0 : pb ? 1 : 0.5, wb = pb ? 0 : pa ? 1 : 0.5;
          P[a * 2] += dx * f * wa; P[a * 2 + 1] += dy * f * wa; P[b * 2] -= dx * f * wb; P[b * 2 + 1] -= dy * f * wb;
        }
      }
      return energy;
    }
    function draw() {
      if (dirty) indices();
      for (let k = 0; k < nv; k++) { const d = Math.hypot(P[k * 2] - REST[k * 2], P[k * 2 + 1] - REST[k * 2 + 1]); S[k] = 1 - Math.min(0.38, d / 260); }   // lifted paper darkens
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(loc.res, W, H);
      const at = (k, b, arr, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[b]); if (arr) gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(loc[k]); gl.vertexAttribPointer(loc[k], size, gl.FLOAT, false, 0, 0); };
      at('p', 'p', P.subarray(0, nv * 2), 2); at('uv', 'uv', null, 2); at('s', 's', S.subarray(0, nv), 1); at('e', 'e', E.subarray(0, nv), 1); at('sd', 'sd', null, 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.i);
      gl.uniform1f(loc.shadow, 1); gl.uniform2f(loc.off, 3, 6); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);   // the shadow it casts
      gl.uniform1f(loc.shadow, 0); gl.uniform2f(loc.off, 0, 0); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
    }
    let raf = 0, alive = true, idle = 0, last = 0;
    const frame = () => { if (!raf && alive) raf = requestAnimationFrame(step); };
    function step(now) {   // a 30fps phone runs two sim steps a frame, so the paper falls as fast as on a 60Hz desktop
      raf = 0; if (!alive) return;
      const n = last ? Math.max(1, Math.min(3, Math.round((now - last) / 16.7))) : 1; last = now;
      let e = 0; for (let i = 0; i < n; i++) e = sim();
      draw(); idle = e < 0.02 ? idle + 1 : 0;
      if (idle < 30) frame(); else last = 0;   // sleeps once everything's still
    }

    // ── TAP = A HOLE, and the piece falls ──
    /* 12-11 round 8 (Eric: "the holes are a bit cheesy"): not a wobbly circle
       with spikes any more but a TORN shape — 7–11 corners round an off-axis
       ellipse, joined by straight-ish runs with a fine zigzag every ~3px (how
       paper actually gives), a thin fibre edge, and a crack or two running out
       from a corner. */
    const R = rand('hole');
    const holes = [];
    function tearShape(x, y) {
      const base = 24 + R() * 20, asp = 1.2 + R() * 0.6, rot = R() * Math.PI, nC = 7 + Math.floor(R() * 5);
      const gaps = Array.from({ length: nC }, () => 0.45 + R()), sum = gaps.reduce((a, b) => a + b, 0), a0 = R() * 6.283;
      let t = 0;
      const corners = gaps.map(g => {
        const a = a0 + t; t += g / sum * Math.PI * 2;
        const r = base * (0.7 + R() * 0.55), ex = Math.cos(a) * r * asp, ey = Math.sin(a) * r;
        return [x + ex * Math.cos(rot) - ey * Math.sin(rot), y + ex * Math.sin(rot) + ey * Math.cos(rot)];
      });
      const poly = [];
      corners.forEach((A, i) => {
        const B = corners[(i + 1) % nC], len = Math.hypot(B[0] - A[0], B[1] - A[1]), steps = Math.max(2, Math.ceil(len / 3));
        const nx = -(B[1] - A[1]) / (len || 1), ny = (B[0] - A[0]) / (len || 1);
        for (let s = 0; s < steps; s++) {
          const f = s / steps, j = s ? (R() - 0.5) * 1.4 + (s % 2 ? 0.45 : -0.45) * R() : 0;
          poly.push([A[0] + (B[0] - A[0]) * f + nx * j, A[1] + (B[1] - A[1]) * f + ny * j]);
        }
      });
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      poly.forEach(([px, py]) => { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); });
      return { x, y, poly, corners, box: [x0, y0, x1, y1] };
    }
    function inPoly(h, x, y) {
      const b = h.box; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false;
      const p = h.poly; let c = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
      }
      return c;
    }
    const edgeDist = (h, x, y) => { let d = 1e9; for (const q of h.poly) d = Math.min(d, Math.hypot(q[0] - x, q[1] - y)); return d; };
    function drawMask() {
      mg.fillStyle = '#000'; mg.fillRect(0, 0, mc.width, mc.height);
      const path = h => { mg.beginPath(); h.poly.forEach(([x, y], i) => i ? mg.lineTo(x * MS, y * MS) : mg.moveTo(x * MS, y * MS)); mg.closePath(); };
      mg.lineJoin = 'miter'; mg.strokeStyle = '#5c5c5c'; mg.lineWidth = 2.2 * MS;
      holes.forEach(h => { path(h); mg.stroke(); });                // the thin fibre edge
      mg.fillStyle = '#fff'; holes.forEach(h => { path(h); mg.fill(); });
      uploadMask();
    }
    // the website's rip, for the short tears that run out from a hole (paper side only)
    const cross = (ax, ay, bx, by, cx, cy, dx, dy) => { const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) return false; const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };
    function rip(a, b) {
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); let p = a;
      for (let s2 = 1; s2 <= steps; s2++) {
        const t = s2 / steps, q = [a[0] + (b[0] - a[0]) * t + (R() - 0.5) * 4, a[1] + (b[1] - a[1]) * t + (R() - 0.5) * 4];
        const x0 = Math.min(p[0], q[0]) - SP, x1 = Math.max(p[0], q[0]) + SP, y0 = Math.min(p[1], q[1]) - SP, y1 = Math.max(p[1], q[1]) + SP;
        for (let m = 0; m < nL; m++) {
          if (!OK[m]) continue;
          const u = LA[m], v = LB[m]; if (SD[u] > 0.5 || SD[v] > 0.5) continue;
          const ux = P[u * 2], uy = P[u * 2 + 1], vx = P[v * 2], vy = P[v * 2 + 1];
          if (Math.max(ux, vx) < x0 || Math.min(ux, vx) > x1 || Math.max(uy, vy) < y0 || Math.min(uy, vy) > y1) continue;
          if (cross(p[0], p[1], q[0], q[1], ux, uy, vx, vy)) { OK[m] = 0; dirty = true; E[u] = E[v] = 1; }
        }
        for (let k = 0; k < nv; k++) { if (pin[k] || !glue[k] || SD[k] > 0.5) continue; const dx = P[k * 2] - q[0], dy = P[k * 2 + 1] - q[1]; if (dx * dx + dy * dy < 22 * 22) { glue[k] = 0; PP[k * 2] -= (R() - 0.5) * 1.2; PP[k * 2 + 1] -= 0.3 + R() * 0.6; } }
        p = q;
      }
    }
    function addHole(x, y) {
      const h = tearShape(x, y);
      const reach = Math.max(h.box[2] - x, x - h.box[0], h.box[3] - y, y - h.box[1]) + 40;
      // which paper points are inside the ragged line (by where they sit on the poster)
      const ins = new Uint8Array(nv);
      let any = false;
      for (let k = 0; k < nv; k++) {
        if (SD[k] > 0.5) continue;
        const rx = REST[k * 2], ry = REST[k * 2 + 1];
        if (Math.abs(rx - x) > reach || Math.abs(ry - y) > reach) continue;
        if (inPoly(h, rx, ry)) { ins[k] = 1; any = true; }
      }
      if (!any) return false;
      holes.push(h);
      const dupP = new Map(), dupQ = new Map();   // inside point → its copy that stays with the paper; outside point → its copy that goes with the piece
      const copy = (k, side, gl0) => addV(REST[k * 2], REST[k * 2 + 1], UV[k * 2], UV[k * 2 + 1], side, gl0, P[k * 2], P[k * 2 + 1]);
      const dP = k => { let c = dupP.get(k); if (c == null) { c = copy(k, 0, glue[k]); dupP.set(k, c); } return c; };
      const dQ = k => { let c = dupQ.get(k); if (c == null) { c = copy(k, 1, 0); dupQ.set(k, c); } return c; };
      const nT0 = nT;
      for (let t = 0; t < nT0; t++) {
        if (!TOK[t]) continue;
        const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
        if (SD[a] > 0.5) continue;                                  // already a fallen piece
        const cnt = ins[a] + ins[b] + ins[c];
        if (!cnt || cnt === 3) continue;                            // wholly outside: stays; wholly inside: goes with the piece (its points turn below)
        // straddles the line: the paper keeps a copy (inside points swapped for paper copies) …
        const pa = ins[a] ? dP(a) : a, pb = ins[b] ? dP(b) : b, pc = ins[c] ? dP(c) : c;
        // … and the piece takes a copy (outside points swapped for piece copies)
        const qa = ins[a] ? a : dQ(a), qb = ins[b] ? b : dQ(b), qc = ins[c] ? c : dQ(c);
        if (pa < 0 || pb < 0 || pc < 0 || qa < 0 || qb < 0 || qc < 0) continue;
        TOK[t] = 0;
        tri(pa, pb, pc, link(pa, pb), link(pa, pc));
        tri(qa, qb, qc, link(qa, qb), link(qa, qc));
        if (b !== c) { link(pb, pc); link(qb, qc); }                 // the diagonal too, so each copy keeps its shape
      }
      // the piece: its points come loose and turn over to the piece side
      for (let k = 0; k < ins.length; k++) if (ins[k]) { SD[k] = 1; glue[k] = 0; pin[k] = 0; }
      dupQ.forEach(k => { SD[k] = 1; glue[k] = 0; });
      // cut every original link across the line
      for (let m = 0; m < nL; m++) { if (!OK[m]) continue; const a = LA[m], b = LB[m]; if (SD[a] !== SD[b]) OK[m] = 0; }
      // the fall: a nudge down and a slight turn, so it peels off rather than dropping straight
      const spin = (R() - 0.5) * 0.02;
      for (let k = 0; k < nv; k++) {
        if (SD[k] < 0.5 || glue[k]) continue;
        const dx = REST[k * 2] - x, dy = REST[k * 2 + 1] - y;
        if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
        PP[k * 2] = P[k * 2] + dy * spin - (R() - 0.5) * 0.3;
        PP[k * 2 + 1] = P[k * 2 + 1] - dx * spin - 0.6;
      }
      // round the hole the paper peels loose (a band of it hangs off the glued paper beyond) …
      for (let k = 0; k < nv; k++) {
        if (SD[k] > 0.5 || pin[k]) continue;
        const rx = REST[k * 2], ry = REST[k * 2 + 1];
        if (Math.abs(rx - x) > reach || Math.abs(ry - y) > reach) continue;
        if (edgeDist(h, rx, ry) < 12 + R() * 10) glue[k] = 0;
      }
      // … and one or two short tears run out from it, so real flaps swing down
      // … and a crack or two run on out of a corner, so real flaps swing down
      const nRip = 1 + (R() < 0.5 ? 1 : 0);
      for (let i = 0; i < nRip; i++) {
        const c = h.corners[Math.floor(R() * h.corners.length)], dx = c[0] - x, dy = c[1] - y, dl = Math.hypot(dx, dy) || 1, len = 12 + R() * 22;
        rip([x + dx * 0.97, y + dy * 0.97], [c[0] + dx / dl * len, c[1] + dy / dl * len]);
      }
      drawMask();
      dirty = true; idle = 0; frame();
      return true;
    }
    const covered = (x, y) => !holes.some(h => inPoly(h, x, y));

    // taps: on release, if the finger didn't move (a scroll never tears)
    const at = ev => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    let start = null;
    cv.addEventListener('pointerdown', ev => { start = at(ev); start.cx = ev.clientX; start.cy = ev.clientY; });
    cv.addEventListener('pointermove', ev => { if (!start) return; const m = at(ev); if (Math.hypot(m[0] - start[0], m[1] - start[1]) > 7) start = null; });
    const end = ev => {
      const s0 = start; start = null;
      if (!s0 || ev.type !== 'pointerup') return;
      if (!covered(s0[0], s0[1])) { onTap(s0.cx, s0.cy); return; }   // through a hole (PRE-SAVE)
      if (addHole(s0[0], s0[1])) { host.classList.add('pm-tapped'); buzz(10); }
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    frame();
    return { stop() { alive = false; cancelAnimationFrame(raf); killGL(gl); } };
  }

  const BU_VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}';
  const BU_FS = `precision highp float;
uniform vec2 R;uniform float T;uniform float S;uniform float D;uniform float V;uniform sampler2D M;uniform sampler2D WM;uniform vec2 WT;uniform vec4 RP[4];uniform vec4 WK;uniform float Z;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 lights(vec2 p,float blur){
  vec3 c=vec3(0.);
  for(int L=0;L<3;L++){
    float fl=float(L),sc=(110.+fl*80.)*Z;
    vec2 q=p;q.x+=S*(0.25+fl*0.42);q.y+=fl*53.;
    vec2 base=floor(q/sc);
    float band=smoothstep(.15,.5,p.y/R.y)*smoothstep(1.02,.62,p.y/R.y);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 id=base+vec2(float(i),float(j)),f=q/sc-id-.5;
      float r=h(id+fl*7.13);
      if(r>.45){
        vec2 o=vec2(h(id+3.1)-.5,h(id+9.7)-.5)*.55;
        vec2 dd=(f-o)*sc;dd.x/=1.+V*5.;
        float d=length(dd);
        float rad=(5.+r*13.)*(1.+fl*.55)*(1.+blur*2.6)*Z;
        float a=smoothstep(rad,rad*mix(.55,.05,blur),d);
        vec3 col=r>.93?vec3(.78,.84,1.):(r>.885?vec3(1.,.22,.18):vec3(1.,.56,.19));
        float flick=.85+.15*sin(T*(3.+r*9.)+r*40.);
        c+=col*a*(.28+.6*h(id+5.))*flick*(1.-fl*.22)*band;
      }
    }
  }
  for(int ln=0;ln<2;ln++){
    float fl=float(ln),dir=ln==0?1.:-1.,v=(R.x*.11+fl*R.x*.05)*dir,spc=R.x*.32;
    float y=R.y*(.62+fl*.075);
    float xs=p.x+T*v,k=floor(xs/spc);
    for(int j=-1;j<=1;j++){
      float id=k+float(j),r=h(vec2(id,fl*13.+2.));
      if(r<.3)continue;
      float cx=(id+.5+(r-.5)*.5)*spc-T*v,gap=R.y*(.012+fl*.004);
      vec3 lc=ln==0?vec3(1.,.9,.72):vec3(1.,.14,.1);
      for(int s=0;s<2;s++){
        vec2 d=vec2(p.x-(cx+(float(s)*2.-1.)*gap),p.y-y);
        float rad=R.y*(.007+fl*.002)*(1.+blur*2.2);
        float a=smoothstep(rad,rad*mix(.4,.05,blur),length(d))+smoothstep(rad*7.,0.,abs(d.x))*smoothstep(rad*.7,0.,abs(d.y))*.35;
        c+=lc*a*(ln==0?1.1:.9);
      }
    }
  }
  return c;
}
float walker(vec2 p){
  if(WK.z<1.)return 0.;
  vec2 q=(p-WK.xy)/WK.z;
  float ph=WK.w;
  float head=length((q-vec2(.02,-.9))/vec2(.085,.1))-1.;
  float body=length((q-vec2(0.,-.62))/vec2(.12,.2))-1.;
  float hood=length((q-vec2(-.01,-.84))/vec2(.11,.12))-1.;
  float sw=sin(ph)*.13;
  vec2 hp=vec2(0.,-.45);
  vec2 f1=vec2(sw,0.),f2=vec2(-sw,0.);
  float l1=abs(dot(q-hp,normalize(vec2(f1.y-hp.y,-(f1.x-hp.x)))))/.035-1.;
  float l2=abs(dot(q-hp,normalize(vec2(f2.y-hp.y,-(f2.x-hp.x)))))/.035-1.;
  float inLegs=step(-.45,q.y)*step(q.y,0.);
  float leg=min(l1,l2);
  float sh=min(min(head,body),hood);
  return max(smoothstep(.15,-.15,sh),smoothstep(.3,-.3,leg)*inLegs);
}
float wh(vec2 p){return texture2D(WM,p/R).r;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);
  vec2 e=WT;
  float hc=wh(p),hx=wh(p+vec2(e.x,0.))-wh(p-vec2(e.x,0.)),hy=wh(p+vec2(0.,e.y))-wh(p-vec2(0.,e.y));
  float m=smoothstep(.3,.55,hc);
  vec2 n=vec2(hx,hy)/(2.*max(e.x,1.))*smoothstep(.22,.5,hc)*2.2;
  vec2 nr=vec2(0.);float sheen=0.;
  for(int i=0;i<4;i++){
    vec4 q=RP[i];float age=T-q.z;
    if(age>0.&&age<4.5&&q.w>0.){
      vec2 dv=p-q.xy;float r=length(dv),front=age*120.;
      float z=(r-front)/(30.+age*12.);float w=exp(-z*z)*exp(-age*.85)*q.w;
      float ph=(r-front)*.14;
      nr+=dv/max(r,1.)*cos(ph)*w;sheen+=max(0.,sin(ph))*w;
    }
  }
  float wiped=texture2D(M,vec2(p.x/R.x,p.y/R.y)).r;
  float fog=clamp(1.-wiped-m,0.,1.);
  vec2 bp=p+n*55.+nr*16.;
  float blur=mix(.12,1.,fog)*(1.-m*.88);
  vec3 sky=mix(vec3(.018,.022,.03),vec3(.33,.36,.4),D);
  vec3 col=sky+vec3(.14,.07,.02)*smoothstep(.4,1.,p.y/R.y)*(1.-D);
  col+=lights(bp,blur)*(1.-D)*1.6;
  col=mix(col,vec3(.006,.007,.009),walker(bp)*.92*(1.-D*.5));
  col=mix(col,mix(vec3(.11,.12,.14),vec3(.5,.53,.57),D),fog*.42);
  float g=length(n);
  col*=1.-clamp(g*.9,0.,.45)*m;
  col+=vec3(.95,.97,1.)*pow(clamp(-n.y*1.4+n.x*.5,0.,1.),2.)*m*.9;
  col+=vec3(.85,.9,1.)*sheen*.12;
  vec2 gp=p/120.;vec2 gi2=floor(gp),gf2=fract(gp);gf2=gf2*gf2*(3.-2.*gf2);
  float gn=mix(mix(h(gi2),h(gi2+vec2(1.,0.)),gf2.x),mix(h(gi2+vec2(0.,1.)),h(gi2+vec2(1.,1.)),gf2.x),gf2.y);
  col*=.78+.3*gn;
  col=mix(col,vec3(dot(col,vec3(.3,.59,.11))),.28);
  float gr=h(p+fract(T*7.))-.5;col+=gr*.075;
  vec2 v=p/R-.5;col*=1.-dot(v,v)*.55;
  gl_FragColor=vec4(col,1.);
}`;

  /* ══ SHARED BITS FOR EVERY PROMO (12-11: Aerosmith, Burial, Illenium, Foo Fighters) ══ */
  // run fn(now, dt) every frame ONLY while this card is the one on screen (.is-on); off() once when it leaves
  function whileOn(pr, m, fn, off) {
    let raf = 0, tm = 0, was = false, last = 0;
    const tick = now => {
      raf = 0; if (!m.alive) return;
      const on = pr.classList.contains('is-on') && !document.hidden;
      if (!on) { if (was) { was = false; last = 0; if (off) off(); } tm = setTimeout(() => { if (!raf) raf = requestAnimationFrame(tick); }, 250); return; }
      was = true;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60); last = now;
      fn(now, dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); clearTimeout(tm); };
  }
  // a tap on an element = released without moving (a scroll never counts)
  function onTapOf(el, fn) {
    let s = null;
    el.addEventListener('pointerdown', e => { s = [e.clientX, e.clientY]; });
    el.addEventListener('pointermove', e => { if (s && Math.hypot(e.clientX - s[0], e.clientY - s[1]) > 7) s = null; });
    el.addEventListener('pointerup', e => { const ok = s; s = null; if (ok) fn(e); });
    el.addEventListener('pointercancel', () => { s = null; });
  }
  const localXY = (el, e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function glQuad(cv, fs, opts) {
    const gl = cv.getContext('webgl', Object.assign({ antialias: false, alpha: true, premultipliedAlpha: true }, opts || {}));
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const U = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (o[k] = gl.getUniformLocation(pr, k))) });
    const tex = (unit, src) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      return t;
    };
    return { gl, U, tex, draw() { gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } };
  }
  // a painted face (2D canvas at device pixels), cached per promo + size: it's the texture AND the circle's face
  const FACES = {};
  function painted(id, W, H, paint) {
    const key = id + W + 'x' + H;
    return FACES[key] || (FACES[key] = (async () => {
      const c = document.createElement('canvas'), dpr = DPR();
      c.className = 'ae-snap';
      c.width = Math.min(2048, Math.round(W * dpr)); c.height = Math.min(4096, Math.round(H * dpr));
      const g = c.getContext('2d'); g.scale(c.width / W, c.height / H);
      c._meta = (await paint(g, W, H)) || {};
      return c;
    })());
  }
  const loadFont = spec => (document.fonts && document.fonts.load) ? document.fonts.load(spec).catch(() => {}) : Promise.resolve();
  // the press icon, shared (a pressing finger + rings, gone after the first tap)
  const HINT = `<div class="pm-hint" aria-hidden="true"><i></i><i></i><svg viewBox="0 0 24 24"><path d="M9 11.24V7.5C9 6.12 10.12 5 11.5 5S14 6.12 14 7.5v3.74c1.21-.81 2-2.18 2-3.74C16 5.01 13.99 3 11.5 3S7 5.01 7 7.5c0 1.56.79 2.93 2 3.74zm9.84 4.63l-4.54-2.26c-.17-.07-.35-.11-.54-.11H13v-6c0-.83-.67-1.5-1.5-1.5S10 6.67 10 7.5v10.74l-3.43-.72c-.08-.01-.15-.03-.24-.03-.31 0-.59.13-.79.33l-.79.8 4.94 4.94c.27.27.65.44 1.06.44h6.79c.75 0 1.33-.55 1.44-1.28l.75-5.27c.01-.07.02-.14.02-.2 0-.62-.38-1.16-.91-1.38z"/></svg></div>`;
  const MOCK = '<span class="pm-mock">MOCKUP · FICTIONAL RELEASE</span>';
  const PRESAVE = cls => `<button type="button" class="pm-presave ${cls || ''}">PRE-SAVE</button>`;
  // PRE-SAVE (mock) on every promo
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.pm-presave, .ae-presave'); if (!b) return;
    const on = !b.classList.contains('done');
    b.classList.toggle('done', on); b.textContent = on ? 'PRE-SAVED ✓' : 'PRE-SAVE';
    buzz(on ? 14 : 8);
  });
  const artistPic = q => DZ('search/artist?limit=1&q=' + encodeURIComponent(q)).then(r => r && r.data && r.data[0]);
  const topTrackOf = a => a ? DZ('artist/' + a.id + '/top?limit=10').then(tp => { const tr = ((tp && tp.data) || []).find(x => x.preview); return tr ? { title: tr.title_short || tr.title, preview: tr.preview } : null; }) : Promise.resolve(null);

  /* ══ AEROSMITH · the tearable poster (CLOTH above) ══ */
  const AERO = {
    html: () => `<div class="ae-under">
          <img class="ae-photo" alt="">
          <div class="ae-under-t">
            <img class="ae-under-logo" src="images/mk/aero-logo.png" alt="Aerosmith" draggable="false">
            <span>NIGHT</span><span>TRAIN</span><span class="sm">TO BOSTON</span>
            <em>THE LIVE ALBUM · 10.31.27</em>
            <button type="button" class="ae-presave">PRE-SAVE</button>
          </div>
        </div>
        <canvas class="ae-cloth"></canvas>
        ${HINT}`,
    face: (W, H) => poster(W, H),
    mount(pr, m) {
      const W = pr.clientWidth, H = pr.clientHeight;
      poster(W, H).then(tex => {
        if (!m.alive) return;
        const hint = pr.querySelector('.pm-hint'); if (hint && tex._hintY) hint.style.top = tex._hintY.toFixed(1) + 'px';
        const cloth = CLOTH(pr, pr.querySelector('.ae-cloth'), tex, (x, y) => tapThrough(pr, x, y));
        if (cloth) { m.stops.push(() => cloth.stop()); pr.classList.add('pm-ready'); }
      });
      artist().then(a => {
        if (!a || !m.alive) return;
        const im = pr.querySelector('.ae-photo');
        if (im && !im.src) { im.onload = () => im.classList.add('ok'); im.src = a.picture_xl || a.picture_big; }
      });
    },
  };
  function tapThrough(pr, x, y) {
    const cvs = [...pr.querySelectorAll('canvas')];
    cvs.forEach(c => c.style.pointerEvents = 'none');
    const el = document.elementFromPoint(x, y);
    cvs.forEach(c => c.style.pointerEvents = '');
    const b = el && el.closest('button');
    if (b && pr.contains(b)) b.click();
  }

  /* ══ BURIAL · "SODIUM" (MOCK EP) — the website's night-bus window ══
     Eric 12-11: "for burial the rain scene but lets do our city lights scene …
     the rain looks so bad on mobile, why is it not like our desktop example".
     The view is the website's shader (themes.js BURIAL: sodium / red / white
     street lights at three depths, two lanes of traffic, the hooded passer-by,
     grime, grain, ripples), and the rain + mist on the glass are raindrop-fx
     (SardineFish, MIT) again, as on the desktop.
     WHY IT LOOKED BAD ON THE PHONE: raindrop-fx works in CANVAS pixels and
     the first port sized its canvas in CSS pixels — on a 3× iPhone that's a
     third of the real resolution stretched up, so every drop was mush (a
     desktop screen is ~1 px per CSS px, which is why it looked right there).
     Now the glass is drawn at device pixels (capped at 2×) and every size in
     its options (drops, droplets, gravity) is scaled by the same factor, so a
     drop is the size it is on the desktop and as sharp. The light grid is in
     the same CSS-px terms (uniform Z). Tap the glass: a ripple. */
  const BU_RS = () => Math.min(2, devicePixelRatio || 1);
  const BURIAL = {
    html: () => {
      const tracks = ['sodium', 'halogen', 'underpass hymn', 'nowhere light', 'static', 'antiday'];
      return `<canvas class="bu-view" aria-hidden="true"></canvas>
        <canvas class="bu-glass" aria-hidden="true"></canvas>
        <div class="bu-stack">
          <img class="bu-mark" src="images/mk/burial-mark.png" alt="">
          <span class="bu-word">BURIAL</span>
          <h2 class="bu-title">sodium</h2>
          <span class="bu-sub">EP · <b>01.13.27</b></span>
          <ol class="bu-tracks">${tracks.map((t, i) => `<li><i>${String(i + 1).padStart(2, '0')}</i>${t}</li>`).join('')}</ol>
          <div class="bu-row">${PRESAVE('bu-btn')}<button type="button" class="bu-listen"><span>LISTEN</span><i>…</i></button></div>
          ${MOCK}
        </div>`;
    },
    face: null,   // the circle opens onto the dark; the night comes up once it lands
    mount(pr, m) {
      const view = pr.querySelector('.bu-view'), glass = pr.querySelector('.bu-glass');
      let W = pr.clientWidth, H = pr.clientHeight;
      const BG = 0.6;                                           // the view is soft anyway
      view.width = Math.round(W * BG); view.height = Math.round(H * BG);
      const q = glQuad(view, BU_FS, { alpha: false, preserveDrawingBuffer: true });
      if (!q) return;
      const { gl, U } = q;
      const one = fill => { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, 4, 4); return c; };
      q.tex(0, one('#fff')); q.tex(1, one('#000')); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(U.M, 0); gl.uniform1i(U.WM, 1); gl.uniform2f(U.WT, 2, 2);
      gl.uniform1f(U.Z, 0.6 * BG / 0.5);
      gl.viewport(0, 0, view.width, view.height);
      m.stops.push(() => killGL(gl));
      const RIP = new Float32Array(16); let ripI = 0;
      let S = 0, t0 = performance.now(), walk = null, nextWalk = 4 + Math.random() * 4, nextRip = 3;
      const ripple = (x, y, k) => { const o = (ripI++ % 4) * 4; RIP[o] = x * BG; RIP[o + 1] = y * BG; RIP[o + 2] = (performance.now() - t0) / 1000; RIP[o + 3] = k; };
      function render(now) {
        const T = (now - t0) / 1000;
        if (T > nextRip) { ripple(Math.random() * W, H * (.15 + Math.random() * .7), .8 + Math.random() * .5); nextRip = T + 7 + Math.random() * 8; }
        gl.uniform4fv(U.RP, RIP);
        if (!walk && T > nextWalk) { const dirR = Math.random() < .5; walk = { x0: dirR ? -40 : W + 40, x1: dirR ? W + 40 : -40, start: T, dur: 9 + Math.random() * 5 }; nextWalk = T + 16 + Math.random() * 14; }
        if (walk) {
          const k = (T - walk.start) / walk.dur;
          if (k >= 1) { walk = null; gl.uniform4f(U.WK, 0, 0, 0, 0); }
          else { const x = walk.x0 + (walk.x1 - walk.x0) * k; gl.uniform4f(U.WK, x * BG, H * .76 * BG, H * .16 * BG, (T - walk.start) * 5.2); }
        } else gl.uniform4f(U.WK, 0, 0, 0, 0);
        gl.uniform2f(U.R, view.width, view.height); gl.uniform1f(U.T, T); gl.uniform1f(U.S, S); gl.uniform1f(U.D, 0); gl.uniform1f(U.V, 0);
        q.draw();
      }
      render(performance.now());
      // the rain: raindrop-fx at DEVICE pixels, every size scaled to match (see above)
      let fx = null, fxRun = false, pushing = false, frameN = 0;   // the rain only runs while the card is on screen
      const rs = BU_RS();
      const go = () => {
        if (!m.alive || !window.RaindropFX) return;
        glass.width = Math.round(W * rs); glass.height = Math.round(H * rs);
        try {
          fx = new window.RaindropFX({
            canvas: glass, background: view,
            mist: true, mistColor: [0.035, 0.04, 0.05, 0.92], mistTime: 12, mistBlurStep: 4, backgroundBlurSteps: 3,
            spawnSize: [26 * rs, 70 * rs], spawnInterval: [0.08, 0.22], spawnLimit: 500, dropletsPerSeconds: 260, dropletSize: [10 * rs, 26 * rs],
            gravity: 2400 * rs, slipRate: 0.5, evaporate: 14,
          });
          if (pr.classList.contains('is-on')) { fx.start(); fxRun = true; }
          pr.classList.add('bu-rain');
        } catch (er) { console.warn('raindrop-fx', er); fx = null; }
      };
      loadScript('vendor/raindrop-fx.js?v=1').then(go, () => {});
      m.stops.push(() => { if (fx) { try { fx.destroy(); } catch (e) {} fx = null; } });
      // LISTEN: his real preview with generated rain + vinyl crackle under it (the website's)
      let actx = null, audio = null, nodes = [], playing = false, track = null;
      const lbtn = pr.querySelector('.bu-listen');
      const noise = (c, secs, fill) => { const b = c.createBuffer(1, c.sampleRate * secs, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = fill(i); return b; };
      const listenStop = () => { if (audio) audio.pause(); nodes.forEach(n => { try { n.stop(); } catch (e) {} }); nodes = []; playing = false; lbtn.classList.remove('on'); };
      function listen() {
        if (playing) { listenStop(); return; }
        buzz();
        actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume();
        const rain = actx.createBufferSource(); rain.buffer = noise(actx, 3, () => Math.random() * 2 - 1); rain.loop = true;
        const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.35;
        const rg = actx.createGain(); rg.gain.value = 0.045; rain.connect(bp).connect(rg).connect(actx.destination); rain.start();
        const cr = actx.createBufferSource(); cr.buffer = noise(actx, 4, () => Math.random() < 0.0009 ? (Math.random() * 2 - 1) * (0.4 + Math.random() * 0.6) : (Math.random() < 0.02 ? (Math.random() - 0.5) * 0.05 : 0)); cr.loop = true;
        const hp = actx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
        const cg = actx.createGain(); cg.gain.value = 0.35; cr.connect(hp).connect(cg).connect(actx.destination); cr.start();
        nodes = [rain, cr];
        if (track) { audio = audio || new Audio(track.preview); audio.volume = 0.75; audio.currentTime = 0; audio.play().catch(() => {}); audio.onended = () => { if (playing) listenStop(); }; }
        playing = true; lbtn.classList.add('on');
      }
      lbtn.addEventListener('click', e => { e.stopPropagation(); listen(); });
      m.stops.push(() => { listenStop(); if (actx) { try { actx.close(); } catch (e) {} } });
      artistPic('burial').then(topTrackOf).then(tr => { if (tr && m.alive) { track = tr; const l = lbtn.querySelector('i'); if (l) l.textContent = tr.title; } });
      onTapOf(glass, e => { const [x, y] = localXY(pr, e); ripple(x, y, 1.3); buzz(); });
      m.stops.push(whileOn(pr, m, (now, dt) => {
        if (fx && !fxRun) { fx.start(); fxRun = true; }
        S += dt * 6;
        render(now);
        if (fx && !pushing && ++frameN % 4 === 0) { pushing = true; fx.setBackground(view).then(() => { pushing = false; }, () => { pushing = false; }); }
      }, () => { listenStop(); if (fx && fxRun) { fx.stop(); fxRun = false; } }));
      pr.classList.add('pm-ready');
    },
  };
  function loadScript(src) {
    loadScript.p = loadScript.p || {};
    return loadScript.p[src] || (loadScript.p[src] = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); }));
  }

  /* ══ THE BURNING PAPER (12-11) — Illenium's, now shared with Foo Fighters ══
     A painted sheet covers the card. A tap lights it where you touched: a
     ragged burn front (fbm noise) runs out from there — ahead of it the paper
     browns, at it a band of char with a glowing ember line, behind it
     nothing — and sparks lift off the front. More taps start more fires.
     Underneath: the promo's own content. One fragment shader (the burn) + a
     2D sparks canvas. The speed is per promo: r(age) = A·(1 − e^(−age/τ)) + L·age.
     The first tap also asks for the GYROSCOPE (iOS only lets a page ask from
     inside a tap). */
  const GYRO = { x: 0, y: 0, tx: 0, ty: 0, a: null, b: null, g: null, asked: false, on: false };
  /* askGyro → a promise: 'on' | 'denied' | 'none'. 12-11: no longer a one-shot
     (a refused / failed ask used to block every later one), and the Illenium
     room offers its own button when motion isn't live yet (a fresh tap). */
  let gyroListening = false;
  function askGyro() {
    const listen = () => {
      GYRO.on = true;
      if (gyroListening) return; gyroListening = true;
      addEventListener('deviceorientation', e => {
        if (e.gamma == null) return;
        GYRO.a = e.alpha; GYRO.b = e.beta; GYRO.g = e.gamma;
        GYRO.tx = Math.max(-1, Math.min(1, e.gamma / 28));
        GYRO.ty = Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / 28));
      });
    };
    if (GYRO.on) return Promise.resolve('on');
    GYRO.asked = true;
    try {
      const D = window.DeviceOrientationEvent;
      if (D && typeof D.requestPermission === 'function') return D.requestPermission().then(st => { if (st === 'granted') { listen(); return 'on'; } return 'denied'; }).catch(() => 'denied');
      if (D) { listen(); return Promise.resolve('on'); }
    } catch (e) {}
    return Promise.resolve('none');
  }
  window.SDGyro = GYRO; window.SDAskGyro = askGyro;
  /* 12-11 round 2 (Eric: "is there a more realistic fire effect LOL"): real
     FLAMES now, not just a glowing line — tongues licking UP from the burning
     front (the front sampled at several heights below each pixel, broken up by
     turbulence that scrolls upward), coloured by a blackbody ramp (deep red →
     orange → yellow-white at the roots), a soft smoke above them, the paper
     curling brown ahead of it and a glowing char edge. */
  const BURN_FS = `precision highp float;
uniform sampler2D P;uniform vec2 R;uniform float DPR;uniform float T;uniform vec4 IG[6];uniform vec3 BS;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){return .5*vn(p)+.25*vn(p*2.07+1.7)+.125*vn(p*4.13+3.1)+.0625*vn(p*8.3+5.3);}
float front(vec2 p){
  float d=1e5;
  for(int i=0;i<6;i++){
    vec4 g=IG[i];
    if(g.w>.5){float age=max(0.,T-g.z);float r=BS.x*(1.-exp(-age/BS.y))+age*BS.z;d=min(d,length(p-g.xy)-r);}
  }
  return d+fbm(p*.021)*58.-29.;
}
vec3 fireCol(float t){                                           // blackbody-ish: ember red → orange → yellow → white
  t=clamp(t,0.,1.);
  vec3 c=mix(vec3(.35,.03,0.),vec3(1.,.28,.02),smoothstep(0.,.35,t));
  c=mix(c,vec3(1.,.66,.12),smoothstep(.3,.65,t));
  return mix(c,vec3(1.,.95,.75),smoothstep(.7,1.,t));
}
void main(){
  vec2 px=vec2(gl_FragCoord.x,R.y*DPR-gl_FragCoord.y)/DPR;
  float d=front(px)+(vn(px*.12+vec2(0.,T*1.3))-.5)*6.;
  vec4 base;
  if(d<0.){                                                      // burnt through: a glowing fringe, then nothing
    float g=smoothstep(-9.,0.,d);
    float fl=.7+.6*vn(px*.09+vec2(T*2.,-T*3.));
    vec3 e=mix(vec3(.6,.08,0.),vec3(1.,.5,.1),g)*fl;
    float a=g*g*.85;
    base=vec4(e*a,a);
  } else {
    vec3 col=texture2D(P,px/R).rgb;
    float sc=1.-smoothstep(6.,64.,d);                           // the paper browns ahead of the fire
    col*=mix(vec3(1.),vec3(.58,.38,.2),sc*.85);
    col+=vec3(.16,.07,.02)*sc*sc;                               // (shows on black stock too)
    float ch=1.-smoothstep(1.,12.,d);                            // char
    col=mix(col,vec3(.05,.035,.025),ch);
    float glow=exp(-d/3.)*1.1;                                   // the ember line
    col+=vec3(1.,.42,.08)*glow+vec3(1.,.85,.5)*exp(-d/1.2)*.5;
    base=vec4(col,1.);
  }
  // FLAMES: is the burning front somewhere just below this pixel?
  float tb=T*2.6;
  vec2 wq=vec2(fbm(vec2(px.x*.03,px.y*.02+tb))-.5,0.)*34.;        // sway
  float f=0.,sm=0.;
  for(int k=0;k<6;k++){
    float hh=float(k)*11.;
    float dq=front(px+wq*(hh/55.)+vec2(0.,hh));
    float band=exp(-abs(dq+5.)/9.);                              // the live edge (just inside the burn)
    f=max(f,band*(1.-hh/70.));
  }
  for(int k=0;k<2;k++){                                          // smoke, higher up
    float hh=80.+float(k)*36.;
    float dq=front(px+wq*1.6+vec2(0.,hh));
    sm=max(sm,exp(-abs(dq+5.)/16.)*(1.-float(k)*.35));
  }
  float tu=fbm(vec2(px.x*.045,px.y*.032+tb*1.25));                // turbulence rising
  float tu2=vn(vec2(px.x*.11,px.y*.08+tb*2.));
  float fl=f*(.35+tu*1.15)*(.7+.5*tu2);
  float fa=smoothstep(.22,.75,fl);
  vec3 fc=fireCol(fl*1.15)*1.25;
  float sa=smoothstep(.15,.8,sm*(.3+fbm(vec2(px.x*.02,px.y*.015+T*.6))))*.32*(1.-fa);
  vec4 o=base;
  o=vec4(vec3(.06,.05,.045)*sa,sa)+o*(1.-sa);                    // smoke over
  o=vec4(fc*fa,fa)+o*(1.-fa*.85);                                // flames add light over everything
  o.a=min(1.,o.a);
  gl_FragColor=o;
}`;
  let SPARK = null;
  function sparkSprite() {
    if (SPARK) return SPARK;
    SPARK = document.createElement('canvas'); SPARK.width = SPARK.height = 32;
    const s = SPARK.getContext('2d'), gr = s.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,170,60,.9)'); gr.addColorStop(1, 'rgba(255,80,10,0)');
    s.fillStyle = gr; s.fillRect(0, 0, 32, 32); return SPARK;
  }
  /* burnPromo(cfg): cfg = { id, paint(g,W,H) → {hintY}, under(), speed: [A, τ, L],
     mount(pr, m, ctl) → per-frame fn(now, dt, lit) for the content under it } */
  function burnPromo(cfg) {
    return {
      html: () => `<div class="bp-under">${cfg.under()}</div>
          <canvas class="bp-burn"></canvas>
          <canvas class="bp-sparks" aria-hidden="true"></canvas>
          ${HINT}`,
      face: (W, H) => painted(cfg.id, W, H, cfg.paint),
      mount(pr, m) {
        const W = pr.clientWidth, H = pr.clientHeight, dpr = DPR();
        const burn = pr.querySelector('.bp-burn'), sparks = pr.querySelector('.bp-sparks');
        sparks.width = Math.round(W * dpr); sparks.height = Math.round(H * dpr);
        const sg = sparks.getContext('2d'); sg.scale(dpr, dpr);
        const spr = sparkSprite();
        let q = null, done = false, lit = false;
        const t0 = performance.now(), IG = new Float32Array(24); let nIg = 0;
        const [A, TAU, L] = cfg.speed;
        const rOf = age => A * (1 - Math.exp(-age / TAU)) + age * L;
        const parts = [];
        const under = cfg.mount ? cfg.mount(pr, m) : null;
        painted(cfg.id, W, H, cfg.paint).then(tex => {
          if (!m.alive) return;
          const hint = pr.querySelector('.pm-hint'); if (hint && tex._meta.hintY) hint.style.top = tex._meta.hintY.toFixed(1) + 'px';
          const bd = Math.min(dpr, 1.25);                         // flames are soft: a lower-res burn keeps old phones smooth
          burn.width = Math.round(W * bd); burn.height = Math.round(H * bd);
          q = glQuad(burn, BURN_FS, { alpha: true, premultipliedAlpha: true });
          if (!q) { const g2 = burn.getContext('2d'); if (g2) g2.drawImage(tex, 0, 0, burn.width, burn.height); return; }
          q.tex(0, tex); q.gl.uniform1i(q.U.P, 0);
          q.gl.viewport(0, 0, burn.width, burn.height);
          q.gl.uniform2f(q.U.R, W, H); q.gl.uniform1f(q.U.DPR, bd); q.gl.uniform3f(q.U.BS, A, TAU, L);
          drawBurn(performance.now());
          m.stops.push(() => killGL(q.gl));
          pr.classList.add('pm-ready');
        });
        function drawBurn(now) {
          if (!q) return;
          q.gl.uniform1f(q.U.T, (now - t0) / 1000); q.gl.uniform4fv(q.U.IG, IG);
          q.gl.clearColor(0, 0, 0, 0); q.gl.clear(q.gl.COLOR_BUFFER_BIT); q.draw();
        }
        const burntAt = (x, y, T, pad) => { for (let i = 0; i < nIg; i++) { const o = i * 4; if (Math.hypot(x - IG[o], y - IG[o + 1]) - rOf(T - IG[o + 2]) < -(pad || 40)) return true; } return false; };
        onTapOf(burn, e => {
          const [x, y] = localXY(pr, e), T = (performance.now() - t0) / 1000;
          if (burntAt(x, y, T)) { tapThrough(pr, e.clientX, e.clientY); return; }
          if (nIg >= 6) return;
          const o = nIg++ * 4; IG[o] = x; IG[o + 1] = y; IG[o + 2] = T; IG[o + 3] = 1;
          lit = true; pr.classList.add('pm-tapped', 'bp-lit'); buzz(12);
        });
        m.stops.push(whileOn(pr, m, (now, dt) => {
          const T = (now - t0) / 1000;
          if (nIg && !done) {
            drawBurn(now);
            for (let i = 0; i < nIg; i++) {
              const o = i * 4, r = rOf(T - IG[o + 2]);
              if (r > 1200) continue;
              for (let k = 0; k < 5; k++) {
                const a = Math.random() * 6.283, x = IG[o] + Math.cos(a) * r, y = IG[o + 1] + Math.sin(a) * r;
                if (x < -10 || x > W + 10 || y < -10 || y > H + 10 || parts.length > 360) continue;
                parts.push({ x, y, vx: (Math.random() - .5) * 30 + Math.cos(a) * 12, vy: -30 - Math.random() * 90, life: 1, dec: .28 + Math.random() * .5, s: 1 + Math.random() * 2.2 });
              }
            }
            const corners = [[0, 0], [W, 0], [0, H], [W, H], [W / 2, H / 2]];
            if (corners.every(([cx, cy]) => burntAt(cx, cy, T - 1.4))) { done = true; pr.classList.add('bp-done'); }
          }
          sg.clearRect(0, 0, W, H);
          if (parts.length) {
            sg.globalCompositeOperation = 'lighter';
            for (let i = parts.length - 1; i >= 0; i--) {
              const p = parts[i]; p.life -= dt * p.dec; if (p.life <= 0) { parts.splice(i, 1); continue; }
              p.vx += (Math.random() - .5) * 60 * dt; p.vy -= 20 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
              const s = p.s * (1.6 + p.life * 3); sg.globalAlpha = Math.min(1, p.life * 1.4); sg.drawImage(spr, p.x - s, p.y - s, s * 2, s * 2);
            }
            sg.globalAlpha = 1;
          }
          if (under) under(now, dt, lit);
        }));
      },
    };
  }
  // embers drifting up for good under a burnt promo, at three depths, shifted by the tilt
  function emberField(cv, W, H) {
    const dpr = DPR(); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const spr = sparkSprite(), amb = [];
    return dt => {
      if (amb.length < 70 && Math.random() < dt * 22) { const z = Math.random(); amb.push({ x: Math.random() * W, y: H + 10, z, vy: -(14 + z * 40), w: Math.random() * 6.28, s: .8 + z * 2.6 }); }
      g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      for (let i = amb.length - 1; i >= 0; i--) {
        const p = amb[i]; p.y += p.vy * dt; p.w += dt * (.6 + p.z); if (p.y < -20) { amb.splice(i, 1); continue; }
        const x = p.x + Math.sin(p.w) * 10, y = p.y;
        const s = p.s * 3.2; g.globalAlpha = .35 + p.z * .5; g.drawImage(spr, x - s, y - s, s * 2, s * 2);
      }
      g.globalAlpha = 1;
    };
  }

  /* ══ ILLENIUM · "SKYFIRE" (MOCK ALBUM) — a clean page, then ENTER EXPERIENCE ══
     Eric 12-11: "for illenium no fire, something a bit more modern and simple
     for the page before the experience". His photo full-bleed under a soft
     dusk wash, the album in Michroma, ENTER EXPERIENCE (a white pill) and a
     quiet pre-save. The experience: promo-room.js — the phone is the opening
     of a tiny room with a DJ in it (see there). */
  const ILLENIUM = {
    html: () => `<img class="il-photo" alt="">
        <div class="il-shade"></div>
        <div class="il-top"><span>ILLENIUM</span><em>NEW ALBUM</em></div>
        <div class="il-stack">
          <h2 class="il-title">SKYFIRE</h2>
          <span class="il-sub">03 · 13 · 27</span>
          <button type="button" class="il-enter"><span>ENTER EXPERIENCE</span><i>→</i></button>
          <button type="button" class="pm-presave il-pre">PRE-SAVE</button>
          ${MOCK}
        </div>`,
    face: null,   // the circle opens onto the dark; the page comes up once it lands
    mount(pr, m) {
      const photo = pr.querySelector('.il-photo');
      artistPic('illenium').then(a => { if (a && m.alive && !photo.src) { photo.onload = () => photo.classList.add('ok'); photo.src = a.picture_xl || a.picture_big; } });
      pr.querySelector('.il-enter').addEventListener('click', e => { e.stopPropagation(); openRoom(pr); });
      pr.classList.add('pm-ready');
    },
  };
  // ENTER EXPERIENCE: the room lives in promo-room.js (three.js from a CDN), loaded on first use
  function openRoom(pr) {
    const asked = askGyro(); buzz(14);                         // still inside the tap
    const root = pr.closest('.ds-root') || document.body;
    const ov = document.createElement('div'); ov.className = 'ilx';
    ov.innerHTML = `<div class="ilx-load"><i></i><span>ENTERING</span></div>
      <button type="button" class="ilx-x" aria-label="Close">✕</button>
      <div class="ilx-cap"><b>ILLENIUM</b><span>SKYFIRE · THE EXPERIENCE</span><em class="ilx-tr"></em></div>
      <div class="ilx-tip">tilt your phone to look inside · drag works too</div>
      <button type="button" class="ilx-motion" hidden>Tap to look around with motion</button>`;
    root.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add('on'));
    // the music: his real preview, through an analyser so the room can pulse with it (started inside the tap)
    const audio = new Audio(); audio.crossOrigin = 'anonymous'; audio.loop = true; audio.volume = 0.9;
    let actx = null, an = null;
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {}
    artistPic('illenium').then(topTrackOf).then(tr => {
      if (!tr || closed) return;
      audio.src = tr.preview; ov.querySelector('.ilx-tr').textContent = '♪ ' + tr.title;
      try { if (actx) { const src = actx.createMediaElementSource(audio); an = actx.createAnalyser(); an.fftSize = 256; src.connect(an); an.connect(actx.destination); } } catch (e) {}
      audio.play().catch(() => {});
    });
    const bins = new Uint8Array(128);
    const level = () => { if (!an) return 0; an.getByteFrequencyData(bins); let s = 0; for (let i = 1; i < 8; i++) s += bins[i]; return s / (7 * 255); };
    let closed = false, room = null;
    const close = () => {
      if (closed) return; closed = true;
      try { audio.pause(); } catch (e) {} try { actx && actx.close(); } catch (e) {}
      if (room) room.dispose();
      ov.classList.remove('on'); setTimeout(() => ov.remove(), 400);
    };
    ov.querySelector('.ilx-x').addEventListener('click', e => { e.stopPropagation(); close(); });
    // MOTION (Eric 12-11: "it's not asking for gyro after entering"): if the ask
    // from ENTER didn't get motion going (iOS refused it, or no readings come),
    // a button in the room asks again from its own tap.
    const mb = ov.querySelector('.ilx-motion');
    const motionLive = () => GYRO.on && GYRO.b != null;
    const offerMotion = () => { if (!closed && !motionLive() && window.DeviceOrientationEvent) mb.hidden = false; };
    asked.then(r => { if (r !== 'on') offerMotion(); else setTimeout(offerMotion, 1500); });
    mb.addEventListener('click', e => {
      e.stopPropagation(); buzz(10);
      askGyro().then(r => {
        if (r === 'on') { mb.hidden = true; setTimeout(offerMotion, 1500); }
        else { mb.textContent = 'Motion is off · allow Motion & Orientation for this site in Settings'; mb.classList.add('off'); }
      });
    });
    import('./promo-room.js?v=5').then(mod => {
      if (closed) return;
      // the LED wall's slideshow: his Deezer photo + album covers (a clip of his footage replaces it if one's in images/mk/illenium.mp4)
      const media = artistPic('illenium').then(a => a ? DZ('artist/' + a.id + '/albums?limit=10').then(r => [a.picture_xl || a.picture_big].concat(((r && r.data) || []).map(x => x.cover_xl || x.cover_big))) : []).then(l => l.filter(Boolean));
      const pre = pr.querySelector('.il-pre');
      room = mod.openRoom(ov, { gyro: GYRO, level, media, onPresave: on => { buzz(on ? 14 : 8); if (pre && pre.classList.contains('done') !== on) pre.click(); } });
      ov.classList.add('ready');
    }).catch(err => { console.warn('room', err); ov.querySelector('.ilx-load span').textContent = 'COULD NOT LOAD THE ROOM'; });
  }

  /* ══ FOO FIGHTERS · "DOWN TO THE WIRE" (MOCK) — a gig flyer that burns, slower ══
     Eric 12-11: "lets do the paper burning effect for the foo fighters … burn
     slower … with the foo fighters photo underneath and actual logo if you can,
     album info small so you can read everything in the center". (The kick drum
     of the round before is gone; git has it.) The logo is images/mk/foo-logo.png
     when Eric drops it in (as he did for Aerosmith); until then the name is set
     in Anton. */
  const FF_DATES = [['05.02', 'SEATTLE'], ['05.05', 'PORTLAND'], ['05.09', 'OAKLAND'], ['05.12', 'LOS ANGELES'], ['05.16', 'PHOENIX'], ['05.19', 'DENVER'], ['05.23', 'CHICAGO'], ['05.27', 'NEW YORK']];
  function paintFoo(g, W, H) {   // 12-11: black stock, white ink (the paper grain kept, faint)
    return Promise.all([IMG('images/mk/aero-paper.jpg'), loadFont('400 40px "Anton"'), loadFont('700 12px "DM Sans"')]).then(([paper]) => {
      const T = 640;
      g.fillStyle = '#0e0d0c'; g.fillRect(0, 0, W, H);
      if (paper) { g.globalAlpha = .07; g.globalCompositeOperation = 'screen'; for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) g.drawImage(paper, x, y, T, T); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      const sp = v => { try { g.letterSpacing = v; } catch (e) {} };
      const big = Math.min(W * .25, 104), y0 = H * .3;
      g.textAlign = 'center';
      sp('2px'); g.fillStyle = 'rgba(245,242,236,.42)'; g.font = '700 9.5px "DM Sans", sans-serif'; g.fillText('MOCKUP · FICTIONAL RELEASE', W / 2, 84);
      sp('0px'); g.fillStyle = '#f5f2ec'; g.font = `400 ${Math.round(big)}px "Anton", "DM Sans", sans-serif`;
      g.fillText('FOO', W / 2, y0); g.fillText('FIGHTERS', W / 2, y0 + big * .98);
      sp('5px'); g.fillStyle = '#f5f2ec'; g.font = '700 13px "DM Sans", sans-serif'; g.fillText('DOWN TO THE WIRE', W / 2, y0 + big * 1.42);
      sp('3px'); g.font = '700 10px "DM Sans", sans-serif'; g.fillStyle = 'rgba(245,242,236,.62)'; g.fillText("WORLD TOUR '27", W / 2, y0 + big * 1.42 + 20);
      sp('0px');
      return { hintY: H * .66 };
    });
  }
  const FOO = burnPromo({
    id: 'foo', paint: paintFoo, speed: [880, 7, 7],               // 12-11: the fire stays longer (τ 3.8 → 7, creep 15 → 7 px/s)
    under: () => `<img class="ff-photo" alt="">
          <canvas class="ff-embers" aria-hidden="true"></canvas>
          <div class="ff-stack">
            <img class="ff-logo" src="images/mk/foo-logo.png" alt="Foo Fighters" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ff-name',textContent:'FOO FIGHTERS'}))">
            <h2 class="ff-title">DOWN TO THE WIRE</h2>
            <span class="ff-sub">THE NEW ALBUM · <b>04.24.27</b></span>
            <ul class="ff-dates">${FF_DATES.map(([d, c]) => `<li><b>${d}</b>${c}</li>`).join('')}</ul>
            ${PRESAVE('ff-btn')}
            ${MOCK}
          </div>`,
    mount(pr, m) {
      const W = pr.clientWidth, H = pr.clientHeight;
      const photo = pr.querySelector('.ff-photo');
      const embers = emberField(pr.querySelector('.ff-embers'), W, H);
      artistPic('foo fighters').then(a => { if (a && m.alive && !photo.src) { photo.onload = () => photo.classList.add('ok'); photo.src = a.picture_xl || a.picture_big; } });
      return (now, dt, lit) => {
        if (!lit) return;
        embers(dt);
      };
    },
  });

  /* ══ THE MARÍAS · "AGUA LENTA" (MOCK) — the website's pond (csharp-beta, 12-26) ══
     The website's WATER module (themes.js) by way of promos-old's phone fit: the warm
     ring pond, the reeds with their reflections, Hydra's echoes (redone on the canvas, no Hydra), the rain
     and the lightning. New for the thumb:
     · STIR: a finger on the water leaves rings and pushes the lily pads, which drift home;
     · STIRRING IS THE WEATHER (the desktop's scroll): `want` fills as the finger moves, so
       it goes drops → rain → thunderstorm, and clears by itself once you leave it alone;
     · the title pulls out of focus as the storm comes up.
     The card stays pan-y: a swipe that STARTS up or down still moves to the next card.
     Everything runs on time, not frames (`step`). Reduced motion: one still picture. */
  const MARIAS = {
    html: () => `<canvas class="mr-water" aria-hidden="true"></canvas><canvas class="mr-plants" aria-hidden="true"></canvas><canvas class="mr-rain" aria-hidden="true"></canvas>
        <svg class="mr-defs" aria-hidden="true"><filter id="pmMrDuo" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values=".33 .33 .33 0 0  .33 .33 .33 0 0  .33 .33 .33 0 0  0 0 0 1 0"/>
          <feComponentTransfer><feFuncR type="table" tableValues="0.07 0.71 0.93"/><feFuncG type="table" tableValues="0.04 0.30 0.85"/><feFuncB type="table" tableValues="0.05 0.35 0.82"/></feComponentTransfer>
        </filter></svg>
        <div class="mr-touch"></div>
        <div class="mr-l">
          <span class="mr-band">the marías</span>
          <figure class="mr-still"><div class="mr-still-in"><img alt=""></div><i class="mr-grain"></i>
            <figcaption><span>— no me dejes en el agua —</span><em>(don't leave me in the water)</em></figcaption></figure>
          <h2 class="mr-title" aria-label="agua lenta">${'agua lenta'.split('').map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</span>`).join('')}</h2>
          <div class="mr-sub">the new album · <b>05.22.27</b></div>
          <div class="mr-row">${PRESAVE('mr-presave')}${MOCK}</div>
        </div>
        ${HINT}`,
    face: null,   // the circle opens onto the dark; the pond comes up once it lands
    mount(pr, m) {
      artistPic('the marias').then(a => { const im = pr.querySelector('.mr-still img'); if (a && im && m.alive && !im.src) { im.onload = () => im.classList.add('ok'); im.src = a.picture_xl || a.picture_big; } });
      const TILT = Math.sin(20 * Math.PI / 180);
      const C = { sil: '#0d0609', rim: 'rgba(214,120,128,', cream: 'rgba(236,217,210,', pad: '#1b1015' };
      let PX = 0, PY = 0, RX = 0, RY = 0, K = 1;
      let cv = pr.querySelector('.mr-water'), cx = cv.getContext('2d', { alpha: false }), pcv = pr.querySelector('.mr-plants'), pcx = pcv.getContext('2d'), rcv = pr.querySelector('.mr-rain'), rcx = rcv.getContext('2d');
      let W = 0, H = 0, CH = 0, WT = 0, dpr = Math.min(1.5, devicePixelRatio || 1), rings = [], drops = [], timer = 0, on = true, t0 = performance.now();
      let wx = 0, RW = 0, streaks = [], spawnAcc = 0, flash = 0, flash2 = 0, bolt = null, nextBolt = performance.now() + 1500;
      let plants = [], pads = [], step = 1, raining = true;   // step = frames' worth of time since the last one (1 at 60 Hz)
      const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
      const rnd = s => rand('pond-' + s);
      const dp = y => 0.3 + 0.7 * Math.max(0, Math.min(1, (y - WT) / (H - WT)));
      const inPond = (x, y, m = 1) => ((x - PX) / (RX * m)) ** 2 + ((y - PY) / (RY * m)) ** 2 < 1;
      const edge = th => [PX + RX * Math.cos(th), PY + RY * Math.sin(th)];
      const clipPond = g => { g.beginPath(); g.ellipse(PX, PY, RX, RY, 0, 0, Math.PI * 2); g.clip(); };
      const offc = (w, h) => { const c = document.createElement('canvas'); c.width = w * dpr; c.height = h * dpr; const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return [c, x]; };
      function makeBolt() {
        const x0 = W * (0.1 + Math.random() * 0.8), yEnd = (CH - H) + WT;
        const pts = [[x0, -10]]; let x = x0, y = -10;
        while (y < yEnd) { y += 18 + Math.random() * 34; x += (Math.random() - 0.5) * 46; pts.push([x, Math.min(y, yEnd)]); }
        const forks = [];
        for (let i = 2; i < pts.length - 2; i += 3) if (Math.random() < 0.5) { const f = [pts[i]]; let fx = pts[i][0], fy = pts[i][1]; for (let k = 0; k < 4; k++) { fy += 16 + Math.random() * 22; fx += (Math.random() - 0.5) * 50; f.push([fx, fy]); } forks.push(f); }
        return { pts, forks };
      }
      function layoutPlants() {
        const r = rnd('plants'); plants = [];
        // the far bank, along the ellipse's back half — only where it's on the card
        for (let i = 0, tries = 0; i < 22 && tries < 400; tries++) {
          const th = Math.PI * (1.02 + r() * 0.96), [x, y] = edge(th), d = dp(y);
          if (x < -10 || x > W + 10) continue;
          plants.push({ x: x + (r() - 0.5) * 30 * d * K, y: y + 2 + r() * 6 * d, d: d * (0.9 + r() * 0.25), kind: r() < 0.45 ? 'reed' : r() < 0.6 ? 'rush' : 'grass', seed: i, refl: true }); i++;
        }
        // the sides, nearer, where the shore runs off the card
        for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) {
          const x = sd < 0 ? W * (0.0 + r() * 0.1) : W * (0.9 + r() * 0.1), y = WT + (H - WT) * (0.4 + r() * 0.45);
          plants.push({ x, y, d: dp(y) * 1.1, kind: r() < 0.5 ? 'reed' : 'rush', seed: 100 + i + (sd > 0 ? 50 : 0), refl: false });
        }
        // up close in the bottom corners: big, dark, overlapping
        for (const [x0, sd] of [[W * 0.06, 1], [W * 0.94, -1]]) for (let i = 0; i < 4; i++)
          plants.push({ x: x0 + sd * (r() - 0.3) * W * 0.12, y: H + 6, d: 1.9 + r() * 0.8, kind: i % 2 ? 'grass' : 'reed', seed: 200 + i + (sd > 0 ? 0 : 20), refl: false, near: true });
        plants.sort((a, b) => a.d - b.d);
        plants.forEach(p => { const q = rnd('pl' + p.seed); p.blades = []; const n = p.kind === 'grass' ? 12 : p.kind === 'rush' ? 9 : 7;
          for (let k = 0; k < n; k++) p.blades.push({ dx: (q() - 0.5) * 22, h: (p.kind === 'grass' ? 22 : p.kind === 'rush' ? 40 : 58) * (0.55 + q() * 0.6), lean: (q() - 0.5) * (p.kind === 'grass' ? 0.9 : 0.45), ph: q() * 6, head: p.kind === 'reed' && q() < 0.35, lit: q() < 0.3 }); });
      }
      function drawPlant(g, p, t, wind, mirror) {
        const s = p.d * 1.15 * K * (p.near ? 1.15 : 1.9), x = p.x, y = p.y, far = Math.max(0, Math.min(1, 1 - (p.d - 0.3) / 0.9));
        const dark = p.near ? C.sil : `rgba(${Math.round(13 + far * 24)},${Math.round(6 + far * 12)},${Math.round(9 + far * 16)},${(0.95 - far * 0.25).toFixed(2)})`;
        g.lineCap = 'round';
        for (const b of p.blades) {
          const h = b.h * s, sw = (Math.sin(t * 1.1 + b.ph) * 0.06 + Math.sin(t * 0.37 + p.seed) * 0.04) * (1 + wind * 1.5) + b.lean;
          const bx = x + b.dx * s, ty = mirror ? y + h * 0.55 : y - h, tx = bx + sw * h, cy = mirror ? y + h * 0.33 : y - h * 0.6;
          g.strokeStyle = dark; g.lineWidth = (p.kind === 'grass' ? 1.1 : 1.6) * Math.max(0.6, s);
          g.beginPath(); g.moveTo(bx, y); g.quadraticCurveTo(bx + sw * h * 0.3, cy, tx, ty); g.stroke();
          if (b.lit && !mirror) { g.strokeStyle = C.rim + (0.22 + 0.25 * (1 - far)).toFixed(2) + ')'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(bx + 1.2, y - h * 0.15); g.quadraticCurveTo(bx + sw * h * 0.3 + 1.2, cy, tx + 1, ty); g.stroke(); }
          if (b.head && !mirror) { const hx = bx + sw * h * 0.82, hy = y - h * 0.85; g.strokeStyle = '#2a1418'; g.lineWidth = 4.5 * Math.max(0.5, s); g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + sw * h * 0.1, hy - h * 0.13); g.stroke(); }
        }
      }
      function lilyPad(g, x, y, s, flower, seed) {
        const r = rnd('lp' + seed), rx = (16 + r() * 22) * s, ry = rx * TILT, notch = r() * Math.PI * 2;
        g.fillStyle = C.pad; g.beginPath(); g.ellipse(x, y, rx, ry, 0, notch + 0.35, notch + Math.PI * 2 - 0.05); g.lineTo(x, y); g.closePath(); g.fill();
        g.strokeStyle = C.cream + '0.10)'; g.lineWidth = 1; g.stroke();
        if (flower) {
          g.fillStyle = 'rgba(214,150,160,.75)';
          for (let p = 0; p < 5; p++) { const a = -Math.PI / 2 + (p - 2) * 0.45; g.beginPath(); g.ellipse(x + Math.cos(a) * 4 * s, y - 3 * s + Math.sin(a) * 2 * s, 2.6 * s, 6 * s, a + Math.PI / 2, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = 'rgba(236,217,210,.8)'; g.beginPath(); g.arc(x, y - 3 * s, 1.6 * s, 0, Math.PI * 2); g.fill();
        }
      }
      function build() {
        const R = rnd('pads'); pads = [];
        for (let i = 0, n = 0; i < 80 && n < 9; i++) {
          const x = W * (R() < 0.5 ? 0.03 + R() * 0.3 : 0.67 + R() * 0.3), y = WT + (H - WT) * (0.12 + R() * 0.8);
          if (!inPond(x, y, 0.92)) continue;
          const S = 96, [c, g] = offc(S, S / 2);
          lilyPad(g, S / 2, S / 4 + 4, dp(y) * K * 1.25, R() < 0.3, n++);
          pads.push({ hx: x, hy: y, x, y, vx: 0, vy: 0, c, S, ph: R() * 6 });
        }
        layoutPlants();
        // each plant is drawn ONCE; the wind leans the picture (about 350 strokes a frame before)
        for (const p of plants) {
          const s = p.d * 1.15 * K * (p.near ? 1.15 : 1.9), tall = 70 * s + 12, wide = 22 * s + tall * 1.2, [c, g] = offc(wide, tall + 6);
          drawPlant(g, Object.assign({}, p, { x: wide / 2, y: tall }), 0, 0, false);
          p.c = c; p.w = wide; p.h = tall;
        }
      }
      function lean(p, t, wind, up, dx) {
        const sh = (Math.sin(t * 1.1 + p.seed) * 0.06 + Math.sin(t * 0.37 + p.seed) * 0.04) * (1 + wind * 1.5);
        pcx.setTransform(dpr, 0, -sh * dpr, up * dpr, (p.x + dx) * dpr, p.y * dpr); pcx.drawImage(p.c, -p.w / 2, -p.h, p.w, p.h + 6);
      }
      function ring(x, y, strength, n = 3) {
        const d = dp(y);
        if (rings.length > 70) rings.splice(0, n);
        for (let k = 0; k < n; k++) rings.push({ x, y, d, max: (260 + Math.random() * 120) * d * strength * K * (1 - k * 0.22), age: -k * 30, life: 360 - k * 40, a: (0.85 - k * 0.2) * Math.min(1, strength + 0.2) });
      }
      const splash = (x, y) => { if (rings.length < 60) { const d = dp(y); rings.push({ x, y, d, max: 34 * d, age: 0, life: 46, a: 0.55 }); } };   // a raindrop: small and quick
      function drop() {
        if (!on) return;
        timer = setTimeout(drop, 500 + Math.random() * 1100);
        if (!pr.classList.contains('is-on')) return;
        let x, y, n = 0;
        do { y = WT + (H - WT) * (0.06 + Math.random() * 0.9); x = W * (0.03 + Math.random() * 0.94); } while (!inPond(x, y, 0.95) && ++n < 40);
        const d = dp(y);
        drops.push({ x, y, t: 0, fall: 34 + 20 * d, len: (26 * d + 10) * Math.max(0.7, K), d });
      }
      function size() {
        W = pr.clientWidth; CH = pr.clientHeight; H = Math.round(CH * 0.62); WT = Math.round(H * 0.4);
        K = Math.max(0.5, Math.min(1, W / 760));
        // a phone is tall: the ellipse is made wide enough that its near edge still runs off the bottom
        RX = Math.max(W * 0.47, (H - WT) * 0.58 / TILT); RY = RX * TILT; PX = W / 2; PY = WT + RY;
        for (const c of [cv, pcv]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
        cx.fillStyle = '#120a0c'; cx.fillRect(0, 0, cv.width, cv.height);
        build(); RW = W; rcv.width = RW; rcv.height = CH;   // streaks are soft: 1x is enough
      }
      function weather(now, rain, storm) {
        const wet = rain > 0.001 || streaks.length > 0 || flash > 0.01;   // dry = the full-screen layer is off
        if (wet !== raining) { raining = wet; rcv.style.display = wet ? '' : 'none'; }
        if (!wet) return;
        rcx.clearRect(0, 0, RW, CH);
        const wind = 0.08 + rain * 0.12 + storm * 0.28, top = CH - H;
        spawnAcc += (rain * 6 + storm * 7) * Math.max(0.45, K) * step;
        while (spawnAcc >= 1) {
          spawnAcc--;
          const x = Math.random() * (RW + 200) - 100;
          let tx, ty, n = 0; do { ty = WT + (H - WT) * Math.random(); tx = x + wind * (top + ty); } while (!inPond(tx, ty) && ++n < 3);
          const lands = inPond(tx, ty);
          streaks.push({ x, y: -30 - Math.random() * 200, v: 16 + rain * 8 + storm * 8 + Math.random() * 6, len: 12 + rain * 16 + storm * 14, end: lands ? top + ty : CH + 40, py: ty, lands });
        }
        if (streaks.length) {
          rcx.strokeStyle = `rgba(236,217,210,${(0.16 + 0.12 * rain + 0.1 * storm).toFixed(3)})`; rcx.lineWidth = 1; rcx.lineCap = 'round';
          rcx.beginPath();
          streaks = streaks.filter(p => {
            p.y += p.v * step;
            const x = p.x + wind * p.y;
            rcx.moveTo(x, p.y); rcx.lineTo(x - wind * p.len, p.y - p.len);
            if (p.y >= p.end) { if (p.lands) if (Math.random() < 0.6 - storm * 0.25) splash(x, p.py); return false; }
            return true;
          });
          rcx.stroke();
        }
        if (storm > 0.05 && now > nextBolt) {
          bolt = makeBolt(); flash = 1; flash2 = now + 110 + Math.random() * 90; buzz(12);
          nextBolt = now + (2600 + Math.random() * 5200) * (1.4 - storm * 0.6);
        }
        if (flash2 && now > flash2) { flash = Math.max(flash, 0.8); flash2 = 0; }
        if (flash > 0.01) {
          rcx.fillStyle = `rgba(236,222,232,${(flash * 0.24 * storm).toFixed(3)})`; rcx.fillRect(0, 0, RW, CH);   // the whole sky and the pond, no edge
          if (bolt) {
            const line = pts => { rcx.beginPath(); pts.forEach(([x, y], i) => i ? rcx.lineTo(x, y) : rcx.moveTo(x, y)); rcx.stroke(); };
            rcx.lineJoin = 'round';
            for (const [w, a] of [[16, .07], [8, .14], [2.2, 1]]) { rcx.lineWidth = w; rcx.strokeStyle = `rgba(250,240,246,${(flash * a).toFixed(3)})`; line(bolt.pts); }   // the glow, without a shadow blur
            rcx.lineWidth = 1.1; bolt.forks.forEach(line);
          }
          flash *= Math.pow(0.88, step);
        } else bolt = null;
      }
      let want = 0, idle = 0, finger = null, lastSp = -1, slow = 0;
      function movePads(t) {
        for (const p of pads) {
          if (finger) {
            const dx = p.x - finger.x, dy = (p.y - finger.y) / TILT, d = Math.hypot(dx, dy) || 1;
            if (d < 76) { const f = (1 - d / 76) * 0.55 * step; p.vx += dx / d * f + finger.vx * 0.02; p.vy += dy / d * f * TILT; }
          }
          const nx = p.x + p.vx * step, ny = p.y + p.vy * step;
          if (inPond(nx, ny, 0.97) && ny < H - 8) { p.x = nx; p.y = ny; } else { p.vx *= -0.4; p.vy *= -0.4; }
          p.vx += ((p.hx - p.x) * 0.0006 + Math.sin(t * 0.5 + p.ph) * 0.002) * step; p.vy += (p.hy - p.y) * 0.0006 * step;   // slowly home
          const drag = Math.pow(0.965, step); p.vx *= drag; p.vy *= drag;
        }
      }
      function frame(now, dt) {
        step = Math.min(3, dt * 60);
        idle += dt; if (idle > 2.5) want = Math.max(0, want - dt * 0.045);   // left alone, it clears in about 20 s
        const sp = Math.round(wx * 10) / 10; if (sp !== lastSp) { lastSp = sp; pr.style.setProperty('--sp', sp); }   // re-blurring the title is dear: ten steps, not every frame
        const t = (now - t0) / 1000;
        pcx.setTransform(dpr, 0, 0, dpr, 0, 0); pcx.clearRect(0, 0, W, H);
        // THE ECHO (Hydra's `src(o0).color(.93,.87,.9).add(pond, .22)`, same sum on the canvas itself):
        // last frame × the tint, never darker than the card, then this frame's rings added on top.
        // Hydra needed the pond copied into WebGL every frame, which is what lagged on a phone.
        cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.globalAlpha = 1;
        cx.globalCompositeOperation = 'multiply'; cx.fillStyle = `rgb(${Math.round(255 * Math.pow(0.93, step))},${Math.round(255 * Math.pow(0.87, step))},${Math.round(255 * Math.pow(0.9, step))})`; cx.fillRect(0, 0, W, H);
        cx.globalCompositeOperation = 'lighten'; cx.fillStyle = '#120a0c'; cx.fillRect(0, 0, W, H);
        cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = Math.min(1, 0.32 * step);
        movePads(t); for (const p of pads) pcx.drawImage(p.c, p.x - p.S / 2, p.y - p.S / 4 - 4, p.S, p.S / 2);
        wx += (want - wx) * (1 - Math.pow(0.96, step));
        const rain = smooth(0.25, 0.65, wx), storm = smooth(0.7, 0.92, wx), wind = rain * 0.5 + storm * 0.6;
        cx.save(); clipPond(cx);
        const RN = 5;
        for (let i = 0; i < RN; i++) {
          const k = (t * 0.022 + i / RN) % 1, m = 0.06 + 0.94 * k, a = Math.pow(Math.sin(Math.PI * k), 1.6) * 0.62;
          cx.strokeStyle = C.cream + a.toFixed(3) + ')'; cx.lineWidth = 1.1;
          cx.beginPath(); cx.ellipse(PX, PY, RX * m, RY * m, 0, 0, Math.PI * 2); cx.stroke();
          cx.strokeStyle = C.rim + (a * 0.6).toFixed(3) + ')';
          cx.beginPath(); cx.ellipse(PX, PY + 2, RX * m * 0.995, RY * m * 0.99, 0, 0, Math.PI * 2); cx.stroke();
        }
        pcx.globalAlpha = 0.16;
        for (const p of plants) if (p.refl) lean(p, t, wind, -0.55, Math.sin(t * 1.3 + p.seed) * 1.5);
        pcx.globalAlpha = 1;
        drops = drops.filter(p => {
          p.t += step;
          const f = p.t / p.fall, top = p.y - (1 - f * f) * (CH * 0.3) * p.d, seen = Math.max(0, Math.min(1, (top - p.len) / 40));   // fades in: no line where the canvas starts
          const gr = cx.createLinearGradient(p.x, top - p.len, p.x, top);
          gr.addColorStop(0, C.cream + '0)'); gr.addColorStop(1, C.cream + (0.8 * p.d * seen).toFixed(3) + ')');
          cx.strokeStyle = gr; cx.lineWidth = 1.5 * p.d + 0.5; cx.lineCap = 'round';
          cx.beginPath(); cx.moveTo(p.x, top - p.len); cx.lineTo(p.x, top); cx.stroke();
          if (f >= 1) { ring(p.x, p.y, 1); return false; }
          return true;
        });
        rings = rings.filter(r => {
          r.age += step; if (r.age < 0) return true;
          const k = r.age / r.life; if (k >= 1) return false;
          const rad = 2 + r.max * (0.25 * (1 - Math.pow(1 - k, 2)) + 0.75 * k);
          const a = r.a * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * k)), 1.6) * (0.4 + 0.6 * r.d);
          cx.strokeStyle = C.cream + a.toFixed(3) + ')'; cx.lineWidth = (1.8 - k) * r.d + 0.4;
          cx.beginPath(); cx.ellipse(r.x, r.y, rad, rad * TILT, 0, 0, Math.PI * 2); cx.stroke();
          cx.strokeStyle = C.rim + (a * 0.7).toFixed(3) + ')'; cx.lineWidth = 1;
          cx.beginPath(); cx.ellipse(r.x, r.y + 1.5, rad * 0.93, rad * 0.93 * TILT, 0, 0, Math.PI * 2); cx.stroke();
          return true;
        });
        cx.restore();
        for (const p of plants) lean(p, t, wind, 1, 0);
        // a phone that still can't keep up gets a softer pond instead of a slow one
        slow = Math.max(0, slow + (dt > 0.024 ? 1 : -0.5)); if (slow > 45 && dpr > 1) { slow = 0; dpr = 1; size(); }
        weather(now, rain, storm);
      }
      size();
      m.stops.push(() => { on = false; clearTimeout(timer); });
      pr.classList.add('pm-ready');
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { for (let i = 0; i < 30; i++) frame(performance.now(), 1 / 60); return; }
      timer = setTimeout(drop, 900);
      // the finger
      const pad = pr.querySelector('.mr-touch'), at = e => { const [x, y] = localXY(pr, e), k = pr.getBoundingClientRect().width / W || 1; return [x / k, y / k - (CH - H)]; };
      const wake = (x, y, k) => { if (inPond(x, y) && y > WT && rings.length < 64) { const d = dp(y); rings.push({ x, y, d, max: 150 * d * k, age: 0, life: 120 + 40 * k, a: 0.5 }); } };
      let lx = 0, ly = 0, gone = 0;
      pad.addEventListener('pointerdown', e => {
        const [x, y] = at(e); lx = x; ly = y; gone = 0; idle = 0;
        finger = { x, y, vx: 0 };
        if (inPond(x, y)) { ring(x, y, 0.8, 2); buzz(); pr.classList.add('pm-tapped'); }
        want = Math.min(1, want + 0.03);
        try { pad.setPointerCapture(e.pointerId); } catch (er) {}
      });
      pad.addEventListener('pointermove', e => {
        if (!finger) return;
        const [x, y] = at(e), d = Math.hypot(x - lx, y - ly); if (d < 1) return;
        finger.vx = Math.max(-20, Math.min(20, x - finger.x)); finger.x = x; finger.y = y; idle = 0;
        gone += d; want = Math.min(1, want + d / 6500);   // 6500 px of stirring = the full storm
        if (gone > 20) { gone = 0; wake(x, y, 0.7 + Math.min(1, d / 26) * 0.6); }
        lx = x; ly = y;
      });
      const up = () => { finger = null; };
      pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
      m.stops.push(whileOn(pr, m, frame, () => { up(); want = 0; }));
    },
  };

  /* ══ THE LIGHT FOUR (csharp-beta, 12-26): Nina Jirachi, twenty one pilots, Sickboyrari, Slayyyter ══
     Eric: "remember lightweight version, slayyyter's was a good compromise" (= the website's plain phone
     page instead of its 3D room). So: no WebGL, no video, no per-frame work unless something is moving.
     Their markup is written at mount and thrown away at unmount (`stage`), so a promo far down the
     feed is one empty box, and state classes live on `.px` (nothing to reset). */
  const px = pr => pr.querySelector('.px');
  function stage(pr, m, html) { pr.innerHTML = html; m.stops.push(() => { pr.innerHTML = ''; }); return px(pr); }
  const calmly = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* a torn-paper edge (website themes.js torn): a jagged clip-path, seeded so it never moves */
  function torn(seed, jag) {
    const r = rand('torn-' + seed), pts = [], J = jag || 2.2, N = 14;
    for (let i = 0; i <= N; i++) pts.push([i / N * 100, r() * J]);
    for (let i = 1; i <= N; i++) pts.push([100 - r() * J, i / N * 100]);
    for (let i = N - 1; i >= 0; i--) pts.push([i / N * 100, 100 - r() * J]);
    for (let i = N - 1; i >= 1; i--) pts.push([r() * J, i / N * 100]);
    return `polygon(${pts.map(p => p[0].toFixed(1) + '% ' + p[1].toFixed(1) + '%').join(',')})`;
  }

  /* ══ NINA JIRACHI · "HEARTWARE" (MOCK) — rub (or tap) the picture until it decodes ══
     The website's nina.exe: her photo in a 4-colour ordered dither (PAL + BAYER), the real picture
     coming through where you rub; at the end the window switches off like an old TV, the page goes
     light and the heart + the terminal's track list appear. Left out: the mycelium and the rhythm game. */
  const NINA = {
    html: () => '',
    face: null,
    mount(pr, m) {
      const box = stage(pr, m, `<div class="px">
        <div class="nj-floor" aria-hidden="true"><canvas></canvas></div>
        <canvas class="nj-heart"></canvas>
        <div class="nj-win"><div class="nj-bar-t"><span>nina.exe</span><i></i><i></i><i></i></div>
          <div class="nj-pic"><canvas class="nj-canvas"></canvas><i class="nj-scan"></i>${HINT}</div>
          <div class="nj-statusbar"><div class="nj-status"><b>connecting…</b><span>0%</span></div><div class="nj-bar"><i></i></div></div></div>
        <div class="nj-text"><h2 class="nj-title">HEARTWARE</h2>
          <div class="nj-meta"><span>nina jirachi</span><span>new album</span><b>09.09.27</b></div>
          <div class="nj-row">${PRESAVE('nj-presave')}${MOCK}</div></div>
        <div class="nj-term"><div class="nj-bar-t"><span>terminal</span><i></i><i></i><i></i></div><div class="nj-term-body"><pre></pre><i class="nj-caret"></i></div></div>
      </div>`);
      const win = box.querySelector('.nj-canvas'), g = win.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
      const w = win.clientWidth, h = win.clientHeight, GX = 20, GY = 25, PXs = 3, R = 40;
      { // the grid floor, painted once
        const c = box.querySelector('.nj-floor canvas'), W = c.clientWidth, H = c.clientHeight, q = c.getContext('2d'); c.width = W * dpr; c.height = H * dpr; q.scale(dpr, dpr); q.lineWidth = 1;
        for (let i = 1; i < 15; i++) { const y = H * 3.2 / (i + 2.2); q.strokeStyle = `rgba(110,246,255,${(0.42 * y / H).toFixed(2)})`; if (y > H) continue; q.beginPath(); q.moveTo(0, y); q.lineTo(W, y); q.stroke(); }
        const s = q.createLinearGradient(0, H * .18, 0, H); s.addColorStop(0, 'rgba(255,61,242,0)'); s.addColorStop(1, 'rgba(255,61,242,.45)'); q.strokeStyle = s; q.beginPath(); for (let i = -12; i <= 12; i++) { q.moveTo(W / 2 + i * 8, H * .18); q.lineTo(W / 2 + i * 62, H); } q.stroke();
      }
      const PAL = [[5, 6, 14], [36, 52, 255], [110, 246, 255], [255, 214, 246]], BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      const canvas = (a, b) => { const c = document.createElement('canvas'); c.width = Math.round(a); c.height = Math.round(b); return c; };
      win.width = w * dpr; win.height = h * dpr;
      const col = canvas(w * dpr, h * dpr), dab = canvas(R * 2 * dpr, R * 2 * dpr), dg = dab.getContext('2d'), grid = new Uint8Array(GX * GY);
      const st = box.querySelector('.nj-status'), bar = box.querySelector('.nj-bar i');
      let done = 0, ready = false, open = false, light = false;
      const say = (t, n) => { st.firstChild.textContent = t; st.lastChild.textContent = n + '%'; bar.style.transform = `scaleX(${n / 100})`; };
      function build(img) {
        const cg = col.getContext('2d'), W = col.width, H = col.height;
        if (img) { const k = Math.max(W / img.width, H / img.height), a = img.width * k, b = img.height * k; cg.drawImage(img, (W - a) / 2, (H - b) / 2.6, a, b); }
        else { const s = cg.createLinearGradient(0, 0, W, H); s.addColorStop(0, '#2434ff'); s.addColorStop(.5, '#6ef6ff'); s.addColorStop(1, '#ff9cf0'); cg.fillStyle = s; cg.fillRect(0, 0, W, H); }
        const lw = Math.ceil(w / PXs), lh = Math.ceil(h / PXs), low = canvas(lw, lh), lg = low.getContext('2d'); lg.drawImage(col, 0, 0, lw, lh);
        try {
          const d = lg.getImageData(0, 0, lw, lh), p = d.data;
          for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
            const i = (y * lw + x) * 4, L = (0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]) / 255;
            const v = Math.min(2.999, Math.pow(L, 0.9) * 3), base = Math.floor(v), c = PAL[base + (v - base > (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? 1 : 0)];
            p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = 255;
          }
          lg.putImageData(d, 0, 0);
        } catch (e) {}
        g.imageSmoothingEnabled = false; g.drawImage(low, 0, 0, win.width, win.height); g.imageSmoothingEnabled = true;
        ready = true; say('rub to decode', 0); pr.classList.add('pm-ready');
      }
      // one soft round piece of the real picture, laid on the dither (no full-size mask to redraw)
      function rub(x, y) {
        const S = dab.width, k = S / 2;
        dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, S, S); dg.drawImage(col, k - x * dpr, k - y * dpr);
        const s = dg.createRadialGradient(k, k, 0, k, k, k); s.addColorStop(0, '#000'); s.addColorStop(0.65, 'rgba(0,0,0,.9)'); s.addColorStop(1, 'rgba(0,0,0,0)');
        dg.globalCompositeOperation = 'destination-in'; dg.fillStyle = s; dg.fillRect(0, 0, S, S);
        g.drawImage(dab, x * dpr - k, y * dpr - k);
        for (let b = 0; b < GY; b++) for (let a = 0; a < GX; a++) { const i = b * GX + a; if (!grid[i] && Math.hypot((a + .5) * w / GX - x, (b + .5) * h / GY - y) < R * 0.85) { grid[i] = 1; done++; } }
      }
      const pct = () => Math.min(100, Math.round(done / (GX * GY) / 0.82 * 100));
      function check() {
        const n = pct(); say(n < 100 ? 'decoding signal' : 'signal locked ♥', n);
        if (n < 100 || open) return;
        open = true; g.drawImage(col, 0, 0); buzz(25); box.classList.add('is-locked');
        setTimeout(() => { if (m.alive) box.classList.add('is-gone'); }, 700);
        setTimeout(() => { if (m.alive) { light = true; t0 = performance.now(); box.classList.add('is-light'); } }, 1250);
      }
      let last = null, blooms = [];
      const at = e => { const r = win.getBoundingClientRect(), k = r.width / w || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
      win.addEventListener('pointerdown', e => { if (!ready || open) return; last = at(e); pr.classList.add('pm-tapped'); rub(...last); check(); });
      win.addEventListener('pointermove', e => {
        if (!last || open) return;
        const [x, y] = at(e), d = Math.hypot(x - last[0], y - last[1]), n = Math.max(1, Math.ceil(d / 14)); if (d < 3) return;
        for (let i = 1; i <= n; i++) rub(last[0] + (x - last[0]) * i / n, last[1] + (y - last[1]) * i / n);
        last = [x, y]; check();
      });
      const up = () => { last = null; }; win.addEventListener('pointerup', up); win.addEventListener('pointercancel', up);
      onTapOf(win, e => { if (ready && !open) { const [x, y] = at(e); blooms.push({ x, y, t: 0 }); buzz(); } });   // a tap decodes a whole patch, spreading out

      // the wireframe heart (website drawHeart): same model, lines grouped into five strengths so it's five strokes, not 430
      const hcv = box.querySelector('.nj-heart'), hg = hcv.getContext('2d'), hd = Math.min(1.5, devicePixelRatio || 1);
      const hf = t => [16 * Math.pow(Math.sin(t), 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17];
      const RINGS = 9, SEG = 48, LON = 16, MODEL = [];
      for (let i = 0; i < RINGS; i++) { const z = -1 + 2 * i / (RINGS - 1), k = Math.pow(Math.max(0, 1 - z * z), 0.55); MODEL.push(Array.from({ length: SEG }, (_, j) => { const [x, y] = hf(j / SEG * Math.PI * 2); return [x * k, y * k + 0.08, z * 0.42]; })); }
      let spin = 0, kick = 0, hw = 0;
      function heart(now, dt) {
        if (!hw) { hw = hcv.clientWidth; hcv.width = hcv.height = Math.round(hw * hd); }
        kick *= Math.pow(0.12, dt); spin += dt * (0.5 + kick * 9);
        const ca = Math.cos(spin), sa = Math.sin(spin), cb = Math.cos(.25), sb = Math.sin(.25), S = hw * 0.42 * (1 + 0.035 * Math.pow(Math.max(0, Math.sin(now / 1000 * 2.4 * Math.PI)), 12) + kick * .08);
        const P = MODEL.map(r => r.map(([x, y, z]) => { const X = x * ca + z * sa, Z0 = -x * sa + z * ca, Y = y * cb - Z0 * sb, Z = y * sb + Z0 * cb, f = 3 / (3 + Z); return [hw / 2 + X * S * f, hw / 2 + Y * S * f, Z]; }));
        const B = [[], [], [], [], []];
        P.forEach(r => { for (let j = 0; j < SEG; j++) { const a = r[j], b = r[(j + 1) % SEG], q = 1 - ((a[2] + b[2]) / 2 + 1.2) / 2.4; B[Math.max(0, Math.min(4, Math.floor(q * 5)))].push(a, b); } });
        hg.setTransform(hd, 0, 0, hd, 0, 0); hg.clearRect(0, 0, hw, hw);
        const pass = (dx, c, lw) => {
          hg.lineWidth = lw;
          B.forEach((seg, i) => { if (!seg.length) return; hg.strokeStyle = c + (0.25 + 0.55 * (i + .5) / 5).toFixed(2) + ')'; hg.beginPath(); for (let k = 0; k < seg.length; k += 2) { hg.moveTo(seg[k][0] + dx, seg[k][1]); hg.lineTo(seg[k + 1][0] + dx, seg[k + 1][1]); } hg.stroke(); });
          hg.strokeStyle = c + '0.28)'; hg.beginPath(); for (let l = 0; l < LON; l++) { const j = Math.round(l * SEG / LON) % SEG; P.forEach((r, i) => i ? hg.lineTo(r[j][0] + dx, r[j][1]) : hg.moveTo(r[j][0] + dx, r[j][1])); } hg.stroke();
        };
        if (kick > 0.06) { pass(kick * 6, 'rgba(255,61,242,', 1); pass(-kick * 6, 'rgba(46,233,255,', 1); }
        pass(0, 'rgba(36,52,255,', 1.2);
      }
      onTapOf(hcv, () => { if (light) { kick = Math.min(1.6, kick + 1); buzz(12); } });

      const TEXT = ['01  heartware.wav', '02  i.d.k.u.', '03  rabbit in a machine', '04  y2luv', '05  softlock', '06  ghost in the cache', '07  please don\'t delete me', '08  ctrl+heart', '09  new signal'].join('\n');
      const term = box.querySelector('.nj-term pre'); let t0 = 0, shown = 0, odd = false;
      m.stops.push(whileOn(pr, m, (now, dt) => {
        if (blooms.length && !open) {
          blooms = blooms.filter(b => { b.t += dt; const k = Math.min(1, b.t / .45), r = 62 * (1 - (1 - k) * (1 - k)); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + b.t * 3; rub(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); } return k < 1; });
          check();
        }
        if (!light) return;
        if (shown < TEXT.length) { const n = Math.min(TEXT.length, Math.floor((now - t0 - 500) / 22)); if (n > shown) { shown = n; term.textContent = TEXT.slice(0, n); } }
        if (calmly()) { if (!hw) heart(0, 0); return; }
        odd = !odd; if (odd || kick > .05) heart(now, odd && kick <= .05 ? dt * 2 : dt);     // 30 a second is plenty, 60 while it spins
      }));
      artistPic('nina jirachi').then(a => a && a.picture_xl ? new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = a.picture_xl; }) : null).then(i => { if (m.alive) build(i); });
    },
  };

  /* ══ TWENTY ONE PILOTS · "PAPER WINGS" (MOCK) — tap, and the paper wings open ══
     The website's own feathers (themes.js featherPath + tracts, as is). Each feather is drawn once;
     opening moves the pictures for 1.3 s, then the wings are two still canvases that CSS lets breathe. */
  const qb = (p0, p1, p2, t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  function featherPath(L, w, bend, asym) {
    const P0 = [0, 0], P1 = [L * 0.5, bend * L], P2 = [L, 0], N = 18, lead = [], trail = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = qb(P0, P1, P2, t), d = [2 * (1 - t) * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]), 2 * (1 - t) * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1])];
      const dl = Math.hypot(d[0], d[1]) || 1, nx = -d[1] / dl, ny = d[0] / dl;
      const u = Math.max(0, (t - 0.07) / 0.93);                                      // the bare quill first
      const prof = u <= 0 ? 0 : Math.pow(u, 0.42) * Math.pow(Math.max(0, 1 - Math.pow(u, 3.2)), 0.62);   // swell, then taper to a soft point
      const wl = w * (1 - asym) * prof, wt = w * asym * prof;
      lead.push([p[0] + nx * wl, p[1] + ny * wl]);
      trail.push([p[0] - nx * wt, p[1] - ny * wt]);
    }
    const pts = lead.concat(trail.reverse());
    // smooth closed outline (Catmull-Rom → cubic Béziers)
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    const mid = qb(P0, P1, P2, 0.5);
    const rach = `M${(L * 0.04).toFixed(1)} 0Q${P1[0].toFixed(1)} ${P1[1].toFixed(1)} ${(L * 0.9).toFixed(1)} ${(qb(P0, P1, P2, 0.9)[1]).toFixed(1)}`;
    // two or three barb notches on the trailing vane: short strokes angled toward the tip
    let barbs = '';
    [0.42, 0.62, 0.8].slice(0, L > 160 ? 3 : 1).forEach(t => {
      const p = qb(P0, P1, P2, t), k = Math.max(0, (t - 0.07) / 0.93), wt = w * asym * Math.pow(k, 0.42) * Math.pow(1 - Math.pow(k, 3.2), 0.62);
      barbs += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${(p[0] + wt * 0.5).toFixed(1)} ${(p[1] - wt * 0.95).toFixed(1)}`;
    });
    return { d: d + 'Z', rach, barbs, mid };
  }
  // the skeleton, in wing units (root = shoulder at the screen edge, x inward, y down)
  /* the skeleton, in wing units (root = shoulder at the screen edge, x inward,
     y down). Round 7 (Eric 12-07: "the top part is too rigid, like a scythe —
     round it out"): the arm is a CURVE now, not two straight bones — a
     quadratic arc shoulder → wrist bulging up and out, and the hand rolls over
     the top in a second arc — so the leading edge is a soft dome. */
  const BONE = { S: [8, -40], C: [34, -470], W: [250, -520], HC: [340, -560], H: [384, -440] };
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const arm = t => qb(BONE.S, BONE.C, BONE.W, t);       // shoulder → wrist
  const hand = t => qb(BONE.W, BONE.HC, BONE.H, t);     // wrist → tip, rolling over the top
  // the arm's outward normal at t (pointing up/out, away from the feathers)
  const armN = t => { const a = arm(Math.max(0, t - 0.01)), b = arm(Math.min(1, t + 0.01)); const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  const off = (p, n, d) => [p[0] - n[0] * d, p[1] - n[1] * d];   // d px in from the edge
  function tracts() {
    // a touch of unevenness (seeded) so the tips stagger like real feathers instead of a comb
    let n = 0;
    const F = [], add = (cls, p, ang, L, w, bend, asym) => { n++; const j = Math.sin(n * 2.7) * 0.5 + Math.sin(n * 1.3) * 0.5; F.push({ cls, x: p[0], y: p[1], a: ang + j * (cls === 'p' ? 0.8 : 2.2), L: L * (1 + j * 0.05), w, bend, asym }); };
    // UNDERCARRIAGE (round 7: "lacking — more feathers"), drawn first so it sits behind:
    // a soft under-layer of down along the inner arm, filling between the shoulder and the flight feathers
    for (let i = 0; i < 14; i++) { const t = 0.03 + 0.6 * i / 13; add('d', off(arm(t), armN(t), 40), 106 - 6 * (i / 13), 420 + 160 * (i / 13), 60, 0.1, 0.5); }
    // an inner row of secondaries behind the main row, a little longer and further back: a fuller, ragged hem
    for (let i = 0; i < 14; i++) { const t = 0.42 + 0.58 * i / 13; add('s2', off(arm(t), armN(t), 26), 108 - 8 * (i / 13), 470 + 150 * (i / 13), 54, 0.08, 0.6); }
    // primaries: 10 off the hand, longest toward the tip, hanging down and curving back toward the body
    for (let i = 0; i < 13; i++) { const t = i / 12; add('p', hand(t), 99 - 10 * t, 660 + 200 * Math.sin(Math.PI * (0.2 + 0.55 * t)), 58, -(0.07 + 0.08 * t), 0.7); }   // 13, wider: no gaps between them
    // secondaries: 14 along the forearm
    for (let i = 0; i < 14; i++) { const t = 0.4 + 0.6 * i / 13; add('s', off(arm(t), armN(t), 12), 104 - 8 * (i / 13), 410 + 160 * (i / 13), 52, 0.05, 0.6); }
    // tertials: 6 by the elbow, swept back toward the body
    for (let i = 0; i < 7; i++) { const t = 0.12 + 0.3 * i / 6; add('t', off(arm(t), armN(t), 16), 110 - 6 * (i / 6), 420 + 110 * (i / 6), 56, 0.08, 0.55); }
    // primary coverts: over the primaries' bases
    for (let i = 0; i < 9; i++) { const t = -0.02 + 0.98 * i / 8; add('pc', hand(t), 94 - 16 * (i / 8), 210 + 40 * (i / 8), 40, -0.05, 0.62); }
    // greater coverts: over the secondaries' bases
    for (let i = 0; i < 16; i++) { const t = 0.16 + 0.86 * i / 15; add('gc', off(arm(Math.min(1, t)), armN(Math.min(1, t)), 6), 104 - 10 * (i / 15), 160 + 30 * (i / 15), 40, 0.04, 0.58); }
    // median coverts: a shorter row higher up, following the curve
    for (let i = 0; i < 18; i++) { const t = 0.06 + 0.94 * i / 17; add('mc', off(arm(t), armN(t), 2), 100 - 12 * (i / 17), 92 + 22 * (i / 17), 32, 0.03, 0.55); }
    // lesser coverts: small crimson scallops along the rounded leading edge, carrying on over the hand
    for (let i = 0; i < 26; i++) { const t = i / 25; const p = t < 0.8 ? arm(t / 0.8) : hand((t - 0.8) / 0.2 * 0.35); add('lc', p, 94 - 14 * t, 38 + 10 * Math.sin(Math.PI * t), 22, 0.02, 0.5); }
    // alula: a little tuft lying over the wrist
    for (let i = 0; i < 3; i++) add('al', arm(0.9 + 0.04 * i), 62 - 6 * i, 110 - 18 * i, 26, 0.05, 0.62);
    return F;
  }
  const WING_FILL = { p: '#f3ecdf', s: '#ebe2d1', t: '#e2d8c5', s2: '#ddd2be', d: '#d4c8b2', pc: '#f6f0e5', gc: '#f6f0e5', mc: '#e8dfcd', lc: '#d7263d', al: '#f6f0e5' };
  const TOP = {
    html: () => '',
    face: null,
    mount(pr, m) {
      const bits = Array.from({ length: 12 }, (_, i) => { const r = rand('tp-bit' + i), a = r() * 6.283, d = 130 + r() * 170; return `<i class="tp-bit${r() < .6 ? ' tri' : ''}${r() < .35 ? ' red' : ''}" style="--x:${(Math.cos(a) * d * .75).toFixed(0)}px;--y:${(Math.sin(a) * d).toFixed(0)}px;--s:${(7 + r() * 13).toFixed(0)}px;--r:${(r() * 360).toFixed(0)}deg;--dl:${(r() * .3).toFixed(2)}s"></i>`; }).join('');
      const box = stage(pr, m, `<div class="px">
        <svg class="mr-defs" aria-hidden="true"><filter id="pmTpDuo" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".33 .33 .33 0 0  .33 .33 .33 0 0  .33 .33 .33 0 0  0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="0.075 0.84 0.94"/><feFuncG type="table" tableValues="0.063 0.15 0.90"/><feFuncB type="table" tableValues="0.055 0.24 0.83"/></feComponentTransfer></filter></svg>
        <div class="tp-big" aria-hidden="true"><span>PAPER</span><span>WINGS</span></div>
        <div class="tp-stage"><figure class="tp-photo" style="clip-path:${torn('photo', 2.6)}"><img alt=""></figure>
          <canvas class="tp-wing tp-r"></canvas><canvas class="tp-wing tp-l"></canvas><div class="tp-bits" aria-hidden="true">${bits}</div>${HINT}</div>
        <div class="tp-info"><div class="tp-tape tp-lock" style="clip-path:${torn('tape1', 5)}"><b>twenty one pilots</b><span>the new album</span></div>
          <div class="tp-row"><div class="tp-tape tp-date" style="clip-path:${torn('tape2', 5)}">03<i>·</i>13<i>·</i>27</div>${PRESAVE('tp-presave')}</div></div>
        <div class="tp-strip" style="clip-path:${torn('strip', 9)}" aria-hidden="true"><span>${'out 03 · 13 · 27 — pre-save on spindeck — '.repeat(6)}</span></div>
        ${MOCK}</div>`);
      const st = box.querySelector('.tp-stage'), R = box.querySelector('.tp-r'), L = box.querySelector('.tp-l'), g = R.getContext('2d'), lg = L.getContext('2d');
      const W = st.clientWidth, H = st.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), k = Math.min(H / 1120, W / 860), PAD = 70, cw = Math.round(W / 2 + PAD), S = k * dpr;
      for (const c of [R, L]) { c.width = cw * dpr; c.height = H * dpr; c.style.width = cw + 'px'; }
      // every feather once, at the size it's shown
      const F = tracts().map((f, i) => {
        const p = featherPath(f.L, f.w, f.bend, f.asym), up = f.w + Math.max(0, -f.bend * f.L) + 4, dn = f.w + Math.max(0, f.bend * f.L) + 4;
        const c = document.createElement('canvas'); c.width = Math.ceil((f.L + 12) * S); c.height = Math.ceil((up + dn) * S);
        const q = c.getContext('2d'); q.scale(S, S); q.translate(6, up); q.lineJoin = q.lineCap = 'round';
        const v = new Path2D(p.d); q.fillStyle = WING_FILL[f.cls]; q.fill(v); q.strokeStyle = '#13100e'; q.lineWidth = 2.2; q.stroke(v);
        q.strokeStyle = f.cls === 'lc' ? 'rgba(255,236,230,.5)' : 'rgba(19,16,14,.5)'; q.lineWidth = 1.6; q.stroke(new Path2D(p.rach));
        q.strokeStyle = 'rgba(19,16,14,.35)'; q.lineWidth = 1.4; q.stroke(new Path2D(p.barbs));
        return { f, c, up, late: Math.max(0, Math.min(1, f.x / 400)) * .32 + (i % 7) * .012 };
      });
      const ease = t => 1 - Math.pow(1 - t, 3), back = t => { const q = t - 1; return 1 + 2.1 * q * q * q + 1.1 * q * q; };
      function draw(o, opening) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, R.width, R.height);
        for (const p of F) {
          const u = Math.max(0, Math.min(1, (o - p.late) / (1 - .4))), t = opening ? back(u) : ease(u), f = p.f;   // the tips follow the shoulder
          const x = f.x * (.2 + .8 * t) + (1 - t) * -16 + t * 150, y = f.y * (.84 + .16 * t) + (1 - t) * 50, a = (91 + (f.a - 91) * (.35 + .65 * t) + (1 - t) * 5) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
          g.setTransform(c, s, -s, c, (PAD + x * k) * dpr, (y * k + H / 2) * dpr); g.drawImage(p.c, -6 * S, -p.up * S);
        }
        lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, L.width, L.height); lg.setTransform(-1, 0, 0, 1, L.width, 0); lg.drawImage(R, 0, 0);
      }
      let o = 0, goal = 0, busy = false; draw(0);
      onTapOf(st, () => { goal = goal ? 0 : 1; busy = true; box.classList.toggle('is-open', !!goal); pr.classList.add('pm-tapped'); buzz(goal ? 18 : 8); if (calmly()) o = goal; });
      m.stops.push(whileOn(pr, m, (now, dt) => { if (!busy) return; o = goal ? Math.min(1, o + dt / 1.3) : Math.max(0, o - dt / .7); draw(o, goal === 1); if (o === goal) busy = false; }));
      const im = box.querySelector('.tp-photo img');
      artistPic('twenty one pilots').then(a => { if (m.alive && a) { im.onload = () => im.classList.add('ok'); im.src = a.picture_xl || a.picture_big; } });
      pr.classList.add('pm-ready');
    },
  };

  /* ══ SICKBOYRARI · THE NIGHT COUNT — six night cameras, somebody saw it ══
     The website's camera walk (exp/rari) without its 3D: each camera is a still taken from the real
     scene (images/mk/rari-*.webp, one wide, one close; made upright for the phone with a scratch copy
     of its main.js), under live static. Talking is the real thing, its words, its trust 0-4 from 2:
     4 = what they saw, 1 = a lie, 0 = they're done with you. Then name who did it.
     His three marks are Eric's files. The release shown is his latest on Deezer, not made up. */
  const RARI_CAST = {
    squirrel: { name: 'The squirrel', how: 'Sneakers. It watches feet all day.',
      greet: ['I am busy. Roof stuff.', 'You look up. Most do not. What is on your feet?', 'Okay, okay, you are alright. Ask.'],
      rounds: [
        ['Forces. All white. Who makes them?', 'Nike. Air Force 1s.', 'Adidas.', 'The army.', 'Nike. Clean answer.', 'Nah. NAH. Wrong shelf.'],
        ['Somebody says they copped Timbs. What did they buy?', 'Timberland boots.', 'A watch.', 'Tickets.', 'Boots. Wheat ones, probably.', 'You have never been outside in winter.'],
        ['Shoes look right, box looks wrong, price is too good. What are they?', 'Reps. Fakes.', 'A collab.', 'Player exclusives.', 'Reps. You know.', 'You would have bought them. I am sad for you.'],
      ],
      clue: 'I saw the tail from up here. Thick, one colour, tip dragging. No rings on it. I know rings, I live next to one.',
      lie: 'Striped tail. Rings all the way down. You know who has that.' },
    cow: { name: 'The cows', how: 'They only talk to people who know cars.',
      greet: ['We said what we said. Go on.', 'You are not from the hill. You know cars?', 'Car person. Good. Stand where we can see you.'],
      rounds: [
        ['Easy one. What is a Hellcat, and who builds it?', 'A supercharged Dodge.', 'A Ford. The fast Mustang.', 'Some kind of wild cat.', 'Mm. Dodge. Go on.', 'A what? No. No.'],
        ['Trackhawk. Whose badge is on it?', 'Jeep.', 'Chevy.', 'Tesla.', 'Jeep. A truck that thinks it is a Hellcat. Correct.', 'You are guessing. We can smell guessing.'],
        ['Scat Pack. Same family as the Hellcat, or a different house?', 'Same family. Dodge.', 'Different. That is a Ford thing.', 'That is a rap group.', 'Same house. You have sat in one.', 'Wrong house. We are done chewing on this.'],
      ],
      clue: 'It ran. Four legs, low, fast, straight down Waterman toward the tunnel. Nothing with wings runs like that.',
      lie: 'It came from above. Big wings. Dropped on her like a bag of flour.' },
    raccoon: { name: 'The raccoon', how: 'Food. He lives in the mart.',
      greet: ['Store is closed to you.', 'You eating or you asking?', 'My guy. Anything on the shelf, it is yours.'],
      rounds: [
        ['Coffee milk. What is it?', 'Milk with coffee syrup. The state drink.', 'A latte.', 'Cold brew with oat milk.', 'Syrup. Yes. Autocrat, if you are serious.', 'Get out of my store with a latte.'],
        ['Wieners, all the way. What is on them?', 'Mustard, meat sauce, onions, celery salt.', 'Ketchup and relish.', 'Cheese and bacon.', 'Up the arm. Correct.', 'Ketchup. On a wiener. In Rhode Island.'],
        ['Summer, a paper cup, lemon. What is it?', 'Del\'s. Frozen lemonade.', 'A slushie.', 'Italian soda.', 'Del\'s. No straw, you squeeze the cup.', 'You have never had a summer here.'],
      ],
      clue: 'Was not me, I was on this counter all night, ask the fridge. What went past the window was bigger than me. Bigger than the fox. Long legs. Grey.',
      lie: 'Small. Red. Pointy face. You know. Him.' },
    cat: { name: 'The cat', how: 'She asks things with no answer. Admit what you do not know.',
      greet: ['I am asleep.', 'I get fed twice a day. Why would I? Still. Indulge me.', 'Honest. Rare. Sit on the step.'],
      rounds: [
        ['How many books are in that library behind me?', 'I do not know.', 'Forty thousand exactly.', 'Seven.', 'Good. Neither do I.', 'You made that up. I can tell.'],
        ['What am I thinking about?', 'No idea.', 'Fish.', 'Me.', 'Correct. You have no idea.', 'How dare you.'],
        ['Did I do it?', 'I cannot say yet.', 'Yes.', 'No, never, you are perfect.', 'That is the only honest answer.', 'You do not know that. Do not say what you do not know.'],
      ],
      clue: 'The dog wears a collar. I wear a bell. What went by wore nothing, and it was thin. I could hear it breathing from here.',
      lie: 'I heard wings. A big bird. I would look up, if I were you.' },
    fox: { name: 'The fox', how: 'Slang. If you talk straight at him he bolts.',
      greet: ['Everybody thinks it was me. Bye.', 'Before you ask: no. Now, can you even talk?', 'You are alright. Ask it sideways.'],
      rounds: [
        ['Somebody says "that is cap". What did they just call it?', 'A lie.', 'A hat.', 'The limit.', 'A lie. Lot of that going round tonight.', 'Cap.'],
        ['He finessed it. What did he do?', 'Talked his way into getting it.', 'Broke it.', 'Paid full price.', 'Smooth. Like me. But I did not do THIS.', 'You could not finesse a door open.'],
        ['Keep it on the low. Meaning?', 'Keep it quiet.', 'Keep it cheap.', 'Keep it on the floor.', 'Quiet. Good. So, quietly:', 'Loud AND wrong.'],
      ],
      clue: 'Look at my coat. Red. What passed me on Prospect was grey, and a head taller. And it said sorry as it went. Who says sorry?',
      lie: 'It was the dog. The museum dog. Slipped his lead. I saw the collar shine.' },
    coyote: { name: 'The coyote', how: 'He does not want to be judged.',
      greet: ['Do not look at me.', 'I have not seen anything. I do not see much any more.', 'You are not here to hang me. Okay.'],
      rounds: [
        ['You ever been hungry? Not late for dinner. Hungry.', 'No. But I believe you.', 'Sure, I skipped lunch today.', 'Everybody gets hungry. Not everybody kills.', 'Thank you for not pretending.', 'Then you do not know anything.'],
        ['They cut the ravine down in spring. Where do you think the mice went?', 'Gone. With everything that ate them.', 'Somewhere nicer, probably.', 'That is not my problem.', 'Gone. All of it.', 'Go back up the tunnel.'],
        ['If I told you something, what would you do with it?', 'Write down what is true. That is all.', 'Tell everyone right away.', 'Depends what it is worth.', 'True is fine. I can live with true.', 'I thought so.'],
      ],
      clue: 'Nine days. I had not eaten in nine days. She was right there and she was not afraid of me. I said sorry. I said it the whole time.',
      lie: 'I heard it was the fox. Everybody says the fox.' },
  };
  const RARI_CAMS = [   // who, camera, name, where the head is in the wide picture
    ['squirrel', '03', 'Benefit & Waterman', .676, .535], ['cow', '04', 'Waterman, the hill', .467, .539], ['raccoon', '21', 'Mart, door', .596, .400],
    ['cat', '09', 'Benefit & College', .625, .519], ['fox', '10', 'College, the hill', .418, .406], ['coyote', '20', 'Tunnel, deep', .527, .524]];
  const RARI = {
    html: () => '',
    face: null,
    mount(pr, m) {
      const box = stage(pr, m, `<div class="px">
        <div class="rr-view"><img class="rr-pic" alt=""><button type="button" class="rr-who"><b></b><span><i></i><i></i><i></i><i></i></span></button>${HINT}</div>
        <i class="rr-grain" aria-hidden="true"></i><i class="rr-scan" aria-hidden="true"></i>
        <img class="rr-text" src="images/mk/rari-text.webp" alt="Sickboyrari"><img class="rr-hand" src="images/mk/rari-hand.webp" alt="">
        <div class="rr-rel" hidden><b></b><span></span></div>
        <div class="rr-foot"><p class="rr-log">Dot the rabbit was killed in the bus tunnel last night. Somebody on the hill saw it.</p>
          <div class="rr-nav"><button type="button" data-go="-1" aria-label="Camera before"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><div><b></b><span></span></div><button type="button" data-go="1" aria-label="Next camera"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
          <div class="rr-end"><button type="button" class="rr-name">Name who did it</button><img src="images/mk/rari-label.webp" alt="Goth Money Records">${'<span class="pm-mock">MOCKUP · NOT OFFICIAL</span>'}</div></div>
        <div class="rr-talk"><div class="rr-th"><b></b><span></span></div><p class="rr-say"></p><div class="rr-opts"></div></div>
      </div>`);
      const $ = s => box.querySelector(s), pic = $('.rr-pic'), who = $('.rr-who'), grain = $('.rr-grain'), view = $('.rr-view');
      const src = (w, near) => `images/mk/rari-${w}${near ? '-near' : ''}.webp`;
      const trust = {}, round = {}, told = {}; RARI_CAMS.forEach(c => { trust[c[0]] = 2; round[c[0]] = 0; });
      let at = 0, token = null, over = false, seq = 0;
      const pips = (el, n) => [...el.children].forEach((c, i) => { c.className = i < n ? 'on' : ''; });
      // static: one noise tile, moved about by CSS
      { const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), d = g.createImageData(160, 160), r = rand('static'); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 200 + r() * 55; d.data[i + 3] = r() * r() * 255; } g.putImageData(d, 0, 0); grain.style.backgroundImage = `url(${c.toDataURL()})`; }
      const zap = () => { box.classList.remove('is-zap'); void grain.offsetWidth; box.classList.add('is-zap'); };
      function show(w, near) { const n = ++seq; IMG(src(w, near)).then(i => { if (!m.alive || n !== seq || !i) return; pic.src = i.src; }); }
      function cam(d) {
        at = (at + d + RARI_CAMS.length) % RARI_CAMS.length; const [w, no, name, x, y] = RARI_CAMS[at];
        if (d) { zap(); buzz(); }
        show(w); [1, -1].forEach(q => IMG(src(RARI_CAMS[(at + q + 6) % 6][0]))); IMG(src(w, 1));
        const W = view.clientWidth, H = view.clientHeight, s = Math.max(W / 456, H / 920);      // object-fit: cover, undone
        who.style.transform = `translate(${(W / 2 + (x * 456 - 228) * s).toFixed(1)}px,${(H / 2 + (y * 920 - 460) * s).toFixed(1)}px)`;
        const hint = $('.pm-hint'); hint.style.left = (W / 2 + (x * 456 - 228) * s) + 'px'; hint.style.top = (H / 2 + (y * 920 - 460) * s + 40) + 'px';
        who.querySelector('b').textContent = RARI_CAST[w].name; pips(who.querySelector('span'), trust[w]);
        $('.rr-nav b').textContent = name; $('.rr-nav span').textContent = `Cam ${no} · ${at + 1} of ${RARI_CAMS.length}`;
      }
      const type = text => { const my = token = {}, el = $('.rr-say'); let i = 0; el.textContent = ''; const tick = () => { if (token !== my || !m.alive) return; el.textContent = text.slice(0, i += 3); if (i < text.length) setTimeout(tick, 18); }; tick(); };
      function panel(name, n, text, opts) {
        box.classList.add('is-talk'); $('.rr-th b').textContent = name; $('.rr-th span').textContent = n == null ? '' : '●'.repeat(n) + '○'.repeat(4 - n); type(text);
        const el = $('.rr-opts'); el.textContent = ''; el.classList.toggle('two', opts.length > 5);
        opts.forEach(([t, f, away]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (away) b.className = 'away'; b.onclick = () => { buzz(); f(); }; el.appendChild(b); });
      }
      function leave() { token = null; box.classList.remove('is-talk'); zap(); cam(0); $('.rr-log').textContent = clues() ? `${clues()} of 6 told you what they saw.` : 'Get one of them to trust you.'; $('.rr-name').classList.toggle('on', heard() >= 2 && !over); }
      const clues = () => Object.values(told).filter(v => v === 'clue').length, heard = () => Object.keys(told).length;
      const AWAY = ['Walk away.', leave, 1];
      function ask(w, lead) {
        const c = RARI_CAST[w], n = trust[w], L = lead ? lead + '\n\n' : '';
        if (n === 0) return panel(c.name, 0, lead || 'We are done.', [AWAY]);
        if (told[w] === 'clue') return panel(c.name, n, L + c.clue, [['Who do you think it was?', () => panel(c.name, n, 'I am not saying a name. I told you what I saw. The name is your job.', [AWAY])], ['Thank you.', leave]]);
        const [q, good, b1, b2, yes, no] = c.rounds[round[w] % 3];
        const answer = ok => {
          round[w]++; const t = trust[w] = Math.max(0, Math.min(4, trust[w] + (ok ? 1 : -1))); buzz(ok ? 14 : 6);
          if (t === 0) return ask(w, no + ' We are done.');
          if (t === 4) { told[w] = 'clue'; return ask(w, yes + ' Alright. You did not get this from me.'); }
          if (t === 1) { told[w] = 'lie'; return panel(c.name, t, no + '\n\nFine. You want something to write down? ' + c.lie, [['Keep talking.', () => ask(w)], AWAY]); }
          ask(w, ok ? yes : no);
        };
        panel(c.name, n, L + q, [[good, () => answer(true)], [b1, () => answer(false)], [b2, () => answer(false)]].sort(() => Math.random() - .5).concat([AWAY]));
      }
      const talk = () => { const w = RARI_CAMS[at][0]; pr.classList.add('pm-tapped'); buzz(12); zap(); show(w, 1); ask(w, RARI_CAST[w].greet[trust[w] <= 1 ? 0 : trust[w] >= 4 ? 2 : 1]); };
      function accuse() {
        const end = (name, text) => { over = true; panel(name, null, text, [['Start over', () => { over = false; for (const w in trust) { trust[w] = 2; round[w] = 0; delete told[w]; } leave(); }], AWAY]); };
        panel('Who did it?', null, 'Say it out loud and it is said.', RARI_CAMS.map(([w]) => [RARI_CAST[w].name, () => {
          zap(); const i = RARI_CAMS.findIndex(c => c[0] === 'coyote');
          if (w === 'coyote') { at = i; show(w, 1); buzz(25); end('The coyote', 'Yes. Me. Nine days without eating. They cut the ravine down in spring and everything I used to hunt left with it. She was not afraid of me. I said sorry the whole time.'); }
          else end('Signal lost', RARI_CAST[w].name + ' did not do it. You named the wrong animal out loud, on the hill, at night.');
        }]).concat([['Not yet.', leave, 1]]));
      }
      onTapOf(who, talk); box.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { pr.classList.add('pm-tapped'); cam(+b.dataset.go); })); $('.rr-name').addEventListener('click', accuse);
      cam(0); pr.classList.add('pm-ready');
      artistPic('sickboyrari').then(a => a && /sickboyrari/i.test(a.name) ? DZ('artist/' + a.id + '/albums?limit=50') : null).then(r => {
        const x = m.alive && r && (r.data || []).filter(v => v.release_date).sort((p, q) => q.release_date > p.release_date ? 1 : -1)[0]; if (!x) return;
        const el = $('.rr-rel'), [Y, M, D] = x.release_date.split('-'); el.firstChild.textContent = x.title; el.lastChild.textContent = `${M}.${D}.${Y.slice(2)}`; el.hidden = false;
      });
    },
  };

  /* ══ SLAYYYTER · LO$T IN TRAN$LATION — make your dating profile ══
     The website's phone page (exp/slay3d/post.html, booth.js `compose`): a selfie or a photo becomes a
     print like the tapes', with your name, age, job and interests on it. Behind it, the fan wall.
     THE PHOTO NEVER LEAVES THE PHONE here: nothing is uploaded (the website's page posts to a public
     wall, unmoderated). 18 and over. The website's twelve taped photos are not used: rights unknown. */
  const SLAY_WALL = ['i have not known peace since track 3', 'midwest princess forever', 'play it at my funeral and my wedding', 'she ate and left no crumbs', 'best night of my life was a slayyyter show', 'this album fixed my credit score', 'crying in the club (complimentary)', 'need the vinyl like i need air', 'the bridge on track 5 changed my brain chemistry', 'i drove four hours and would do it again', 'pop music is so back', 'mother is mothering', 'saw her in a basement in 2019, look at her now', 'my roommate knows every word against her will', 'put this on and the dishes did themselves', 'no skips, checked twice', 'someone tell my boss i am not coming in', 'the dollar sign is a lifestyle', 'she said what she said', 'glitter in my car for six months and counting', 'i learned the choreography in a parking lot', 'tour when', 'come to brazil', 'come to ohio', 'come to manila', 'this is the one', 'album of the year, do not argue', 'the synths!!!', 'whoever mixed the low end, thank you', 'front row, worth the 9 hour line', 'she waved at me, i think', 'this got me through finals', 'this got me through the dmv', 'the outro, are you kidding', 'my mom likes it too, sorry', 'summer starts when this plays'];
  const PRW = 480, PRH = 600, PRF = "Marcellus, 'Times New Roman', serif";   // the tapes' caption face: Eric asked for this one
  function slayPrint(g, src, f) {
    const W = PRW, H = PRH;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#dfeeec'; g.fillRect(0, 0, W, H);
    if (src) {
      try { g.filter = 'saturate(.78) contrast(1.06) brightness(1.1) blur(.7px)'; } catch (e) {}
      g.drawImage(src, 0, 0, W, H); g.filter = 'none'; g.fillStyle = 'rgba(205,238,236,.13)'; g.fillRect(0, 0, W, H);
    } else {
      const b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#e6f3f1'); b.addColorStop(1, '#cfe2df'); g.fillStyle = b; g.fillRect(0, 0, W, H);
      g.fillStyle = '#9fb3b1'; g.beginPath(); g.ellipse(W / 2, 232, 98, 128, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(8, H + 4); g.bezierCurveTo(14, 470, 70, 430, 168, 408); g.bezierCurveTo(196, 400, 200, 384, 198, 350); g.lineTo(W - 198, 350); g.bezierCurveTo(W - 200, 384, W - 196, 400, W - 168, 408); g.bezierCurveTo(W - 70, 430, W - 14, 470, W - 8, H + 4); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,.035)'; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
    g.fillStyle = 'rgba(10,10,12,.9)'; g.fillRect(0, 0, W, 4); g.fillRect(W - 9, 0, 9, 9);
    const x = 32, lh = 39, lines = []; g.font = `29px ${PRF}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round';
    if (f.name) lines.push(f.name.toUpperCase()); if (f.age) lines.push('Age: ' + f.age); if (f.job) lines.push(f.job);
    if (f.likes) { let l = ''; const out = []; for (const w of ('Interests: ' + f.likes).split(' ')) { const t = l ? l + ' ' + w : w; if (l && g.measureText(t).width > W - x - 22) { out.push(l); l = w; } else l = t; } out.push(l); if (out.length > 2) { out.length = 2; out[1] += '…'; } lines.push(...out); }
    lines.forEach((l, i) => {
      const y = H - 46 - (lines.length - 1 - i) * lh, mw = W - x - 14;
      g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 5; g.strokeText(l, x + 2, y + 2.5, mw); g.strokeStyle = '#0c0c0e'; g.lineWidth = 4.5; g.strokeText(l, x, y, mw);
      g.fillStyle = '#f7f7f2'; g.fillText(l, x, y, mw); g.strokeStyle = '#f7f7f2'; g.lineWidth = .9; g.strokeText(l, x, y, mw);
    });
    g.restore();
  }
  const SLAY = {
    html: () => '',
    face: null,
    mount(pr, m) {
      const r = rand('slaywall'), row = () => { let s = ''; while (s.length < 260) s += SLAY_WALL[Math.floor(r() * SLAY_WALL.length)] + '  $  '; return `<p>${s}</p>`; };
      const rows = Math.ceil(pr.clientHeight / 24), wall = Array.from({ length: rows }, row).join('');
      const box = stage(pr, m, `<div class="px"><div class="sy-wall" aria-hidden="true"><div>${wall}</div><div>${Array.from({ length: rows }, row).join('')}</div></div>
        <div class="sy-page"><img class="sy-mark" src="images/mk/slayyyter-wordmark.webp" alt="Slayyyter"><p class="sy-sub">LO$T IN TRAN$LATION</p>
          <div class="sy-shot"><canvas width="${PRW}" height="${PRH}"></canvas><i class="sy-tape"></i></div>
          <h2>Make your dating profile</h2>
          <div class="sy-a"><div class="sy-btns"><label class="sy-b">Take a selfie<input type="file" accept="image/*" capture="user" hidden></label><label class="sy-b ghost">Choose a photo<input type="file" accept="image/*" hidden></label></div></div>
          <form class="sy-f" autocomplete="off"><input name="name" maxlength="14" placeholder="First name" aria-label="First name"><input name="age" inputmode="numeric" maxlength="3" placeholder="Age" aria-label="Age"><input name="job" maxlength="26" placeholder="Occupation" aria-label="Occupation"><input name="likes" maxlength="60" placeholder="Interests" aria-label="Interests" enterkeyhint="done">
            <button type="submit" class="sy-b go">Print it</button></form>
          <div class="sy-d"><div class="sy-btns"><button type="button" class="sy-b go" data-sy="save">Save the picture</button><button type="button" class="sy-b ghost" data-sy="again">Start over</button></div></div>
          <p class="sy-msg" role="status">Your photo stays on this phone. 18 and over.</p>
          <span class="pm-mock">MOCKUP · NOT OFFICIAL</span></div></div>`);
      const $ = s => box.querySelector(s), shot = $('.sy-shot'), cv = shot.querySelector('canvas'), g = cv.getContext('2d'), form = $('.sy-f'), NOTE = $('.sy-msg').textContent;
      const src = document.createElement('canvas'); src.width = PRW; src.height = PRH;
      const clean = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
      const E = form.elements, fields = () => ({ name: clean(E.namedItem('name').value, 14), age: clean(E.namedItem('age').value.replace(/\D/g, ''), 3), job: clean(E.namedItem('job').value, 26), likes: clean(E.namedItem('likes').value, 60) });
      const say = t => { $('.sy-msg').textContent = t || NOTE; $('.sy-msg').classList.toggle('bad', !!t); };
      let img = null, ox = 0, oy = 0, zoom = 1, raf = 0;
      const EX = { name: 'You', age: '27', job: 'Pop star', likes: 'crying in the club' };
      function paint() {
        raf = 0; if (!m.alive) return;
        if (img) {
          const k = Math.max(PRW / img.width, PRH / img.height) * zoom, w = img.width * k, h = img.height * k;
          ox = Math.max(-(w - PRW) / 2, Math.min((w - PRW) / 2, ox)); oy = Math.max(-(h - PRH) / 2, Math.min((h - PRH) / 2, oy));
          const c = src.getContext('2d'); c.fillStyle = '#cfe2df'; c.fillRect(0, 0, PRW, PRH); c.drawImage(img, (PRW - w) / 2 + ox, (PRH - h) / 2 + oy, w, h);
        }
        slayPrint(g, img ? src : null, img ? fields() : EX);
      }
      const soon = () => { if (!raf) raf = requestAnimationFrame(paint); };
      const step = s => { box.classList.remove('is-edit', 'is-done'); if (s) box.classList.add(s); $('h2').textContent = s === 'is-done' ? 'Somebody is going to call' : s ? 'Say something about yourself' : 'Make your dating profile'; say(''); };
      async function take(file) {
        if (!file) return;
        try {
          let im; try { im = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { im = await new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = no; i.src = u; }); }
          if (!m.alive) return;
          const k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); if (im.close) im.close();
          img = c; zoom = 1; ox = oy = 0; step('is-edit'); paint(); buzz(14);
        } catch (e) { say('That picture would not open. Try another one.'); }
      }
      box.querySelectorAll('input[type=file]').forEach(i => i.addEventListener('change', () => { take(i.files[0]); i.value = ''; }));
      form.addEventListener('input', soon);
      form.addEventListener('submit', e => {
        e.preventDefault(); const f = fields();
        if (!f.name) { say('Your first name goes on it.'); E.namedItem('name').focus({ preventScroll: true }); return; }
        if (!f.age || +f.age < 18) { say(f.age ? 'Profiles are for people 18 and over.' : 'Put your age on it. 18 and over.'); E.namedItem('age').focus({ preventScroll: true }); return; }
        if (document.activeElement) document.activeElement.blur(); paint(); step('is-done'); buzz(20);
      });
      // while you're framing it: one finger moves the picture, two make it bigger
      const pts = new Map(); let gap = 0;
      shot.addEventListener('pointerdown', e => { if (!box.classList.contains('is-edit')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; try { shot.setPointerCapture(e.pointerId); } catch (x) {} });
      shot.addEventListener('pointermove', e => {
        const p = pts.get(e.pointerId); if (!p) return; const k = PRW / (cv.getBoundingClientRect().width || PRW) / pts.size;
        ox += (e.clientX - p[0]) * k; oy += (e.clientY - p[1]) * k; p[0] = e.clientX; p[1] = e.clientY;
        if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom = Math.max(1, Math.min(3, zoom * d / gap)); gap = d; }
        soon();
      });
      const up = e => { pts.delete(e.pointerId); gap = 0; }; shot.addEventListener('pointerup', up); shot.addEventListener('pointercancel', up);
      $('[data-sy=again]').addEventListener('click', () => { img = null; form.reset(); step(''); paint(); });
      $('[data-sy=save]').addEventListener('click', () => cv.toBlob(b => {
        if (!b) return; const file = new File([b], 'my-dating-profile.jpg', { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
        const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      }, 'image/jpeg', .9));
      paint(); loadFont('29px Marcellus').then(soon);
      m.stops.push(() => { cancelAnimationFrame(raf); img = null; });
      pr.classList.add('pm-ready');
    },
  };

  /* ══ THE REGISTRY + lifecycle (mount 2 screens ahead, free 2 behind) ══ */
  const MODS = { aero: AERO, burial: BURIAL, illenium: ILLENIUM, foo: FOO, marias: MARIAS, nina: NINA, top: TOP, rari: RARI, slay: SLAY };
  const IDS = Object.keys(MODS);
  // the Marketing list in the feed picker (doomscroll.js), in this order
  const NAMES = { slay: 'Slayyyter', nina: 'Nina Jirachi', top: 'Twenty One Pilots', rari: 'Sickboyrari', marias: 'The Marías', burial: 'Burial', aero: 'Aerosmith', illenium: 'Illenium', foo: 'Foo Fighters' };
  const LIVE = new Set();
  function mount(pr) {
    if (pr._pm || !pr.isConnected) return;
    LIVE.forEach(p => { if (!p.isConnected) unmount(p); });
    const mod = MODS[pr.dataset.promo]; if (!mod) return;
    if (!pr.clientWidth || !pr.clientHeight) return;
    const m = pr._pm = { alive: true, stops: [] };
    LIVE.add(pr);
    try { mod.mount(pr, m); } catch (e) { console.warn('promo', pr.dataset.promo, e); }
  }
  function unmount(pr) {
    const m = pr._pm; if (!m) return;
    m.alive = false; m.stops.forEach(f => { try { f(); } catch (e) {} });
    pr._pm = null; LIVE.delete(pr); pr.classList.remove('pm-ready', 'pm-tapped', 'bp-lit', 'bp-done', 'bu-rain');
    pr.querySelectorAll('canvas').forEach(cv => cv.replaceWith(cv.cloneNode(false)));   // a lost GL context can't be reused: fresh canvases for next time
  }
  let IO = null, IOroot = null;
  function observe(pr, sc) {
    if (!sc || !window.IntersectionObserver) { mount(pr); return; }
    if (IOroot !== sc) {
      if (IO) IO.disconnect();
      LIVE.forEach(p => { if (!p.isConnected) unmount(p); });
      IOroot = sc;
      /* built only once the feed is still (12-26): a fast run of swipes used to build and tear
         down every promo it passed (WebGL, shaders, painted posters) */
      const near = new Set(); let calm = 0;
      const build = () => { if (IOroot !== sc) return; const p = [...near].find(x => !x._pm && x.isConnected); if (!p) return; mount(p); calm = setTimeout(build, 60); };
      const later = () => { clearTimeout(calm); calm = setTimeout(build, 180); };
      sc.addEventListener('scroll', () => { if (near.size) later(); }, { passive: true });
      IO = new IntersectionObserver(es => es.forEach(e => { const p = e.target; if (e.isIntersecting) { near.add(p); later(); } else { near.delete(p); unmount(p); } }), { root: sc, rootMargin: '200% 0px' });
    }
    IO.observe(pr);
  }
  // the circle's face = the promo's own painted face, so the hand-off is invisible (Burial: the dark, no face)
  function face(pr, el) {
    const W = pr.clientWidth, H = pr.clientHeight, mod = MODS[pr.dataset.promo];
    el.innerHTML = '';
    if (!W || !H || !mod || !mod.face) return;
    mod.face(W, H).then(c => { if (el.isConnected) { el.innerHTML = ''; el.appendChild(c); } });
  }
  // a shuffled bag, never the same one twice in a row
  let BAG = ['nina', 'top', 'rari', 'slay'], LAST = null;   // the newest ones come first after a load
  function pick() {
    if (!BAG.length) { BAG = IDS.slice().sort(() => Math.random() - .5); if (BAG[0] === LAST && BAG.length > 1) BAG.push(BAG.shift()); }
    return (LAST = BAG.shift());
  }
  const html = id => `<section class="ds-promo pm-${id}" data-promo="${id}">${MODS[id].html()}</section>`;
  // warm the faces' fonts early so the first paint is right
  ['400 15px "Michroma"', '400 40px "Anton"', '500 40px "Barlow Condensed"'].forEach(loadFont);
  window.SDPromo = {
    ids: IDS, names: NAMES, pick, html, observe, face,
    focus(el) { el.classList.add('pm-focus'); },
    blur() { document.querySelectorAll('.ds-promo.pm-focus').forEach(x => x.classList.remove('pm-focus')); },
  };
})();
