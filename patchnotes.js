/* ============================================================
   FEEDBACK — the user-testing chrome (csharpuser, 2026-09-25; cut down
   2026-09-26: the Patch notes panel and the tester's page rail are gone —
   "lets just make it so the feedback box that pops up has no text, just a
   textbox and post"). PATCH_NOTES stays as data: its top date is the build
   tag on every recording and every note.
   Eric: "we are reappropriating this website to be more about user testing
   … replace [the dev stuff] with patchnotes in the upper left with a
   feedback button next to it". Two buttons in the toolbar's left section
   (index.html) open two popovers built here. Desktop viewer only; loads
   last and touches nothing in app.js.

   The dev toolbar, the left page rail and the recs bar are still in the
   page — `?tools` on the URL brings them back (body.sd-tools, app.js), the
   same switch the mobile side already had.

   ADDING A NOTE: put a new entry at the TOP of PATCH_NOTES. `date` is shown
   as written; `items` are one line each, in tester language (what changed
   for the person holding the phone, not how). KEEP IT SHORT (Eric 12-26:
   "minimal and readable"): a few lines an entry, one short sentence each.
   ============================================================ */

const PATCH_NOTES = [
  {
    date: '26 Dec 2026',
    title: 'A new home',
    items: [
      'Home is the review feed again. The app opens on Swipe, the logo in the bottom bar.',
      'Tap Popular to pick a vibe, genre or decade.',
      'Friends and Listen later are feeds now too.',
      'Rain, with a city or a forest behind it.',
      'New logo. It’s the home button now.',
    ],
  },
  {
    date: '17 Dec 2026',
    title: 'Your profile, your way',
    items: [
      'Add favorite albums, songs, artists and pinned reviews.',
      'Five themes to choose from.',
      'Bring in your music from other apps.',
    ],
  },
  {
    date: '4 Dec 2026',
    title: 'Friends in Swipe',
    items: [
      'See which friends played an album, right beside the CD.',
      'Tap their faces to read their reviews.',
    ],
  },
  {
    date: '1 Dec 2026',
    title: 'Messages',
    items: [
      'Send albums, artists and reviews to friends.',
      'Likes, replies and follows are in Recent activity.',
      'Share any review as a picture.',
    ],
  },
  {
    date: '23 Nov 2026',
    title: 'Artist pages',
    items: [
      'Popular songs, with a heart on each.',
      'Tap an artist’s name anywhere to open their page.',
    ],
  },
  {
    date: '9 Nov 2026',
    title: 'Swipe',
    items: [
      'One album per screen, with its preview playing.',
      'Swipe for the next one.',
    ],
  },
  {
    date: '13 Oct 2026',
    title: 'Settings that work',
    items: [
      'Dark, Light or Auto.',
      'Choose which notifications you get.',
      'Delete your own comments.',
    ],
  },
  {
    date: '22 Sep 2026',
    title: 'All about reviews',
    items: [
      'The Shop and Playlists are gone.',
      'Search has its own button in the bottom bar.',
    ],
  },
];

/* Where feedback goes. Set FEEDBACK_TO to an email address and Send opens a
   prefilled mail; leave it empty and Send copies the note to the clipboard
   for the tester to paste wherever they talk to you. */
const FEEDBACK_TO = '';

(function () {
  const $ = id => document.getElementById(id);

  function closeAll() {
    const p = $('fb-pop'); if (p) p.hidden = true;
    const b = $('btn-feedback'); if (b) b.classList.remove('on');
  }

  window.toggleFeedback = function () {
    const pop = $('fb-pop');
    if (!pop) return;
    const open = pop.hidden;
    closeAll();
    if (open) {
      pop.hidden = false;
      const b = $('btn-feedback'); if (b) b.classList.add('on');
      const ta = $('fb-text');
      if (ta) setTimeout(() => ta.focus(), 30);
      const st = $('fb-status');
      if (st) st.textContent = '';
    }
  };

  // What the tester was looking at, so a note like "the button does nothing"
  // arrives with the screen it was about.
  function context() {
    const scr = (typeof SCREENS !== 'undefined' && typeof currentIdx !== 'undefined' && SCREENS[currentIdx]) ? SCREENS[currentIdx].name : '';
    const who = window.ACTIVE_PERSONA || '';
    const bits = [];
    if (scr) bits.push('Screen: ' + scr);
    if (who) bits.push('Persona: ' + who);
    bits.push('Build: ' + (PATCH_NOTES[0] ? PATCH_NOTES[0].date : ''));
    return bits.join(' · ');
  }

  /* POST (Eric, 2026-09-26): the note goes into the tester's session — a
     `feedback` line in the transcript, uploaded at once (recorder.js exposes
     sdRecPost while it records). Not recording (?tools, ?norec, blocked) →
     the old ways: a prefilled mail if FEEDBACK_TO is set, else the clipboard. */
  window.sendFeedback = function (btn) {
    const ta = $('fb-text'), st = $('fb-status');
    const text = (ta && ta.value || '').trim();
    if (!text) { if (st) st.textContent = 'Write something first.'; if (ta) ta.focus(); return; }
    if (window.sdRecPost && window.sdRecPost(text)) {
      if (st) st.textContent = 'Posted.';
      if (ta) ta.value = '';
      setTimeout(closeAll, 700);
      return;
    }
    const body = text + '\n\n— ' + context();
    if (FEEDBACK_TO) {
      location.href = 'mailto:' + FEEDBACK_TO + '?subject=' + encodeURIComponent('Spindeck feedback') + '&body=' + encodeURIComponent(body);
      if (st) st.textContent = 'Opening your mail app…';
      return;
    }
    const done = () => { if (st) st.textContent = 'Copied — paste it to Eric.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(body).then(done, () => fallbackCopy(body, done));
    else fallbackCopy(body, done);
  };
  function fallbackCopy(s, done) {
    const t = document.createElement('textarea');
    t.value = s; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (e) {}
    t.remove(); done();
  }

  // A click anywhere outside the open popover (or Esc) shuts it.
  document.addEventListener('click', e => {
    if (e.target.closest('#fb-pop, #btn-feedback')) return;
    closeAll();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
})();


/* ══ PATCH NOTES IN THE APP (csharpdeveloper, Eric 12-01: "in the upper left
   can we have patch notes"). The header's top-left bubble (where the bell
   was) opens this full page inside the phone screen: every PATCH_NOTES entry,
   newest first, the newest marked New. A dot on the bubble until you've
   opened the newest one (`sd-patch-seen`, the sdbeta: shim prefixes it). */
(function () {
  const SEEN = 'sd-patch-seen';
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const newest = () => (PATCH_NOTES[0] || {}).date || '';
  function paintDot() {
    let seen = ''; try { seen = localStorage.getItem(SEEN) || ''; } catch (e) {}
    document.documentElement.classList.toggle('sd-pn-new', seen !== newest());
  }
  const langNow = () => (window.sdLang ? window.sdLang.get() : 'en');
  const themeNow = () => {
    try { if (typeof sdThemeLight === 'function') return sdThemeLight() ? 'light' : 'dark'; } catch (e) {}
    return document.documentElement.classList.contains('sd-light') ? 'light' : 'dark';
  };
  window.sdPatchOpen = function (btn, instant) {
    const host = (btn && btn.closest('.app-screen')) || document.querySelector('.app-screen') || document.body;
    const old = host.querySelector('.sd-pn'); if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'sd-pn';
    el.innerHTML = `
      <header class="sd-pn-hd">
        <b>Patch notes</b>
        <button class="sd-pn-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </header>
      <div class="sd-pn-list">${PATCH_NOTES.map(n => `
        <section class="sd-pn-entry">
          <span class="sd-pn-date">${esc(n.date)}</span>
          <h3>${esc(n.title)}</h3>
          ${n.items.map(t => `<p>${esc(t)}</p>`).join('')}
        </section>`).join('')}
        <!-- Theme and language, plain words at the foot (12-26; they were two cards on
             top). Settings has the theme too; the language is only here. -->
        <div class="sd-pn-foot">
          <div class="sd-pn-pick"><b>Appearance</b>${['dark', 'light'].map(m => `<button type="button" data-theme="${m}" class="${themeNow() === m ? 'on' : ''}">${m === 'dark' ? 'Dark' : 'Light'}</button>`).join('')}</div>
          <div class="sd-pn-pick"><b>Language</b>${[['en', 'English'], ['ko', '한국어']].map(([k, l]) => `<button type="button" data-lang="${k}" class="${langNow() === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        </div>
      </div>`;
    el.addEventListener('click', e => e.stopPropagation());
    const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 340); };
    el.querySelector('.sd-pn-x').addEventListener('click', close);
    el.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
      if (b.classList.contains('on') || !window.sdLang) return;
      window.sdLang.set(b.dataset.lang);
      el.querySelectorAll('[data-lang]').forEach(x => x.classList.toggle('on', x === b));
      try { if (typeof sdHaptic === 'function') sdHaptic(); } catch (e) {}
    }));
    el.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => {
      if (b.classList.contains('on') || typeof window.sdSetTheme !== 'function') return;
      const scroll = el.querySelector('.sd-pn-list').scrollTop;
      window.sdSetTheme(b.dataset.theme);           // re-renders the screens (this page goes with them)…
      setTimeout(() => {                            // …so it comes straight back, where you were
        const scr = [...document.querySelectorAll('.app-screen')].find(e => e.offsetParent !== null);
        window.sdPatchOpen(scr, true);
        const nl = document.querySelector('.sd-pn .sd-pn-list'); if (nl) nl.scrollTop = scroll;
      }, 0);
    }));
    host.appendChild(el);
    if (instant) el.classList.add('open', 'sd-pn-instant');
    else requestAnimationFrame(() => el.classList.add('open'));
    try { localStorage.setItem(SEEN, newest()); } catch (e) {}
    paintDot();
    try { if (typeof sdHaptic === 'function') sdHaptic(); } catch (e) {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintDot); else paintDot();
})();
