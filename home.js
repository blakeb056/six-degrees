// The home page's three moving parts. Each works from one clock (t, in seconds,
// from 0 to its end), so nothing in it can drift apart, and `draw(t)` alone
// decides what's on the screen: a page nobody is looking at gets no frames, and
// is simply drawn finished.
//   1. The first screen: six steps down to the person you want, then named back
//      up to the one you know, who's your key to them.
//   2. The ranking: 150 people change places when you rank them for something
//      else. The orders are the app's own (scripts/site-home.mjs).
//   3. One company: who to ask there, who you share with them, and the message.
// The company is one choice, carried down the page: pick it on the first screen
// or further down, and the rest follows.
(() => {
  const root = document.documentElement;
  const all = (sel, from = document) => [...from.querySelectorAll(sel)];
  const $ = (id) => document.getElementById(id);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const out = (x) => 1 - (1 - clamp(x)) ** 4;
  const inOut = (x) => { const c = clamp(x); return c < 0.5 ? 4 * c ** 3 : 1 - (-2 * c + 2) ** 3 / 2; };

  /** One clock: calls draw(t) from `start` to `end`, always finishing on draw(end). Returns a stop. */
  function clock(end, draw, start = 0, done = () => {}) {
    let raf = 0;
    let from = 0;
    let over = false;
    const finish = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(guard); draw(end); done(); };
    const guard = setTimeout(finish, (end - start + 1.5) * 1000);
    if (still.matches || document.hidden) { finish(); return () => {}; }
    const tick = (now) => {
      if (over) return;
      from = from || now - start * 1000;
      const t = (now - from) / 1000;
      if (t >= end) { finish(); return; }
      draw(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { over = true; cancelAnimationFrame(raf); clearTimeout(guard); };
  }

  // ------------------------------------------------------------ 1. the steps
  // Invented people: one from each tier, S to D, then someone at the company. The first is
  // the key the company screen gives you there (tests/site-home.test.mjs).
  const ROUTES = {
    nike: [['Idris Delacroix', 'VP Engineering, Stripe'], ['Mina Aldous', 'Director of Product, Shopify'], ['Juno Marchetti', 'Senior Product Designer, Sony'], ['Kasimir Bell', 'Brand Strategist, Red Bull'], ['Odile Farrant', 'Marketing Intern, Costco'], ['Neve Castellan', 'Director of Marketing, Nike']],
    netflix: [['Emeka Dumont', 'Founder'], ['Gideon Okafor', 'Engineering Manager, OpenAI'], ['Anouk Reyes', 'Senior Data Scientist, Reddit'], ['Tomas Lindgren', 'Software Engineer, Roblox'], ['Priya Falk', 'Design Intern, Discord'], ['Otis Halloway', 'Director of Product, Netflix']],
    disney: [['Idris Delacroix', 'VP Engineering, Stripe'], ['Tilda Brandt', 'Director of Research, Pfizer'], ['Soren Adeyemi', 'Senior Recruiter, Adobe'], ['Pilar Voss', 'Data Analyst, Lyft'], ['Teo Vantongeren', 'Engineering Intern, Boeing'], ['Vera Tennant', 'Director of Partnerships, Disney']],
    airbnb: [['Hana Halvorsen', 'Founder'], ['Sabine Achterberg', 'Director of Partnerships, Visa'], ['Dario Mbeki', 'Senior Brand Strategist, Starbucks'], ['Freja Vestergaard', 'Program Coordinator, Marriott'], ['Luca Birch', 'Marketing Intern, Twitch'], ['Ines Calloway', 'Senior Product Manager, Airbnb']],
  };
  const first = document.querySelector('.first');
  const rows = all('.six .r');
  const tags = all('#who p');
  const notes = all('.note > *');
  const wide = window.matchMedia('(min-width: 861px)');
  const DOWN = (n) => 0.15 + (n - 1) * 0.15;
  const NAMED = 1.75;
  const UP = (n) => NAMED + (5 - n) * 0.17;
  const END = UP(0) + 0.75;
  let route = 'nike';
  let stopSteps = () => {};
  let noted = 0;

  function placeNames() {
    ROUTES[route].forEach(([name, role], n) => {
      const [b, s] = tags[n].children;
      // The answer sits in the first row: where you want to be, and who gets you there.
      b.textContent = n ? name : `${name.split(' ')[0]} is your key to ${ROUTES[route][5][1].split(', ').pop()}.`;
      s.textContent = n ? role : `${name.split(' ')[0]}, ${role}`;
    });
    if (!wide.matches) { for (const p of tags) p.style.left = p.style.top = p.style.width = ''; return; }
    const box = first.getBoundingClientRect();
    const m = parseFloat(getComputedStyle(rows[0]).paddingLeft);
    rows.forEach((r, n) => {
      const a = r.getBoundingClientRect();
      const p = tags[n];
      const x = n ? a.right - box.left + m * 0.3 : r.firstElementChild.getBoundingClientRect().right - box.left + m * 0.6;
      p.style.left = `${x}px`;
      p.style.width = n ? '' : `${box.width - x - m}px`;
      p.style.top = `${a.top - box.top + (a.height - p.offsetHeight) / 2}px`;
    });
  }
  function drawSteps(t) {
    rows.forEach((r, n) => { if (n) r.style.clipPath = `inset(0 ${(1 - out((t - DOWN(n)) / 0.55)) * 100}% 0 0)`; });
    tags.forEach((p, n) => { const k = out((t - UP(n)) / 0.5); p.style.opacity = k; p.style.transform = `translateX(${(k - 1) * 22}px)`; });
    noted = Math.max(noted, out((t - END + 0.3) / 0.5)); // once it's there it stays: its buttons play this again
    for (const n of notes) n.style.opacity = noted;
  }
  const playSteps = (start) => { stopSteps(); stopSteps = clock(END, drawSteps, start); };
  function reach(company, play) {
    if (!ROUTES[company] || company === route) return;
    route = company;
    placeNames();
    if (play) playSteps(NAMED - 0.1);
  }
  const fonts = Promise.race([document.fonts.load('800 80px Manrope'), new Promise((go) => setTimeout(go, 1200))]);
  fonts.catch(() => {}).then(() => {
    const late = !root.classList.contains('starting'); // home-start.js gave up waiting: the steps are being read already
    window.homeReady = true;
    root.classList.add('js');
    $('first-pick').hidden = false;
    placeNames();
    drawSteps(late ? NAMED : 0);
    root.classList.remove('starting');
    playSteps(late ? NAMED : 0);
    document.fonts.ready.then(placeNames);
    window.addEventListener('resize', placeNames);
  });

  // ------------------------------------------------------------ 2. the ranking
  const order = $('order');
  const data = JSON.parse($('rank-data').textContent);
  const bands = all('.band', order);
  const heads = bands.map((b) => b.querySelector('h3'));
  const lists = bands.map((b) => b.querySelector('ol'));
  const people = all('.band ol li', order); // in the order of data.people
  const tierNames = ['S', 'A', 'B', 'C', 'D'];
  const PHONE = 12; // names a tier shows on a phone (home.css, and site-home.mjs writes the first count)
  const reachTier = [];
  data.orders.reach.forEach((list, tier) => { for (const i of list) reachTier[i] = tier; });
  const SAY = {
    reach: $('rank-say').textContent,
    job: 'For a job at Spotify, the six people who work there go first. Two of them are only a C by reach. Bodhi Pereira, first by reach, drops to a B.',
    founder: 'For a co-founder, the five founders go first. Three of them are only an A by reach. Bodhi Pereira, first by reach, drops to a B.',
  };
  const fills = tierNames.map((t) => { const f = document.createElement('div'); f.className = `fill t-${t.toLowerCase()}`; order.prepend(f); return f; });
  const dSays = $('d-says').textContent;
  let shown = 'reach';
  let stopMove = () => {};

  const boxes = () => {
    const o = order.getBoundingClientRect();
    const rel = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
    return { height: o.height, bands: (order.classList.contains('moving') ? fills : bands).map(rel), people: people.map(rel) };
  };
  function rank(by) {
    if (by === shown) return;
    const was = boxes();
    const faded = people.map((p) => (p.style.opacity === '' ? 1 : Number(p.style.opacity)));
    // The ones to watch: whoever was first, and the five who are now. The rest fade as they pass.
    const watch = new Set([data.orders[shown].flat()[0], ...data.orders[by].flat().slice(0, 5)]);
    stopMove();
    settle();
    shown = by;
    data.orders[by].forEach((list, tier) => {
      lists[tier].replaceChildren(...list.flatMap((i) => [people[i], ' ']));
      if (list.length > PHONE) lists[tier].dataset.more = list.length - PHONE; else delete lists[tier].dataset.more;
      heads[tier].lastElementChild.textContent = `${list.length} ${list.length === 1 ? 'person' : 'people'}`;
    });
    for (const p of people) p.removeAttribute('tabindex');
    lists[0].firstElementChild.tabIndex = 0;
    $('rank-say').textContent = SAY[by];
    $('d-says').textContent = by === 'reach' ? dSays : 'A D here means someone can’t help much with this one. That’s all it means.';
    for (const b of all('#rank-pick button')) b.setAttribute('aria-pressed', String(b.value === by));
    look(null);
    const now = boxes();
    order.classList.add('moving');
    people.forEach((p, i) => p.classList.toggle('watch', watch.has(i)));
    const between = (a, b, c) => a + (b - a) * c;
    stopMove = clock(1.1, (t) => {
      const c = inOut(t / 1.1);
      order.style.height = `${between(was.height, now.height, c)}px`;
      bands.forEach((band, i) => {
        const y = between(was.bands[i].y, now.bands[i].y, c);
        fills[i].style.top = `${y}px`;
        fills[i].style.height = `${between(was.bands[i].h, now.bands[i].h, c) + 1}px`;
        heads[i].style.transform = `translateY(${y - now.bands[i].y}px)`;
      });
      people.forEach((p, i) => {
        const a = was.people[i];
        const b = now.people[i];
        if (!b.h) return; // past the names a phone shows
        if (!a.h) { p.style.opacity = c; return; }
        p.style.transform = `translate(${(a.x - b.x) * (1 - c)}px, ${(a.y - b.y) * (1 - c)}px) scale(${between(a.h / b.h, 1, c)})`;
        p.style.opacity = watch.has(i) ? 1 : between(faded[i], 1, c) * (1 - 0.86 * Math.sin(Math.PI * c));
      });
    }, 0, settle);
    say(lists[0].firstElementChild);
  }
  /** Everyone where the page itself puts them. */
  function settle() {
    order.classList.remove('moving');
    order.style.height = '';
    for (const el of [...heads, ...people]) el.style.transform = el.style.opacity = '';
  }
  $('rank-pick').hidden = false;
  $('rank-pick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) rank(b.value); });

  // Point at anyone, or walk through them with the arrow keys. The line at the top says who they
  // are and why they're there, and they're the one underlined: at rest too, so the two are clearly
  // the same person. Everyone else steps back but the people at the same company.
  const line = $('rank-line');
  const [lineNumber, lineName, lineWhy] = line.children;
  let at = null;
  let looking = null;
  let soon = 0;
  function say(p) {
    if (at) { at.classList.remove('at'); at.removeAttribute('aria-describedby'); }
    at = p;
    p.classList.add('at');
    p.setAttribute('aria-describedby', line.id);
    const i = people.indexOf(p);
    const [title, company, titleScore, companyScore, score, circle, only] = data.people[i];
    const reach = shown === 'reach';
    lineNumber.firstChild.textContent = reach ? score.toFixed(1) : tierNames[lists.indexOf(p.parentElement)];
    lineNumber.lastChild.textContent = reach ? 'score' : 'tier';
    lineName.textContent = p.firstElementChild.textContent;
    lineWhy.firstChild.textContent = [title, company, only && `and the only way to ${only} people`].filter(Boolean).join(', ');
    lineWhy.lastChild.textContent = reach
      ? `Job title ${titleScore} of 10, company reach ${companyScore == null ? 'not known' : `${companyScore} of 10`}: together ${Number((score - circle).toFixed(1))}.${circle ? ` Who they know adds ${circle}.` : ''}`
      : `${tierNames[reachTier[i]]} by reach, score ${score.toFixed(1)}.`;
  }
  function look(p) {
    clearTimeout(soon);
    if (p === looking) return;
    looking = p;
    order.classList.toggle('looking', Boolean(p));
    if (!p) return;
    const company = data.people[people.indexOf(p)][1];
    people.forEach((x, i) => x.classList.toggle('with', Boolean(company) && data.people[i][1] === company));
    say(p);
  }
  line.hidden = false;
  say(people[0]);
  const person = (e) => { const li = e.target.closest('.band ol li'); return li && order.contains(li) ? li : null; };
  // A finger scrolling past isn't pointing: a tap is, and that's a click. The same tap again undoes it.
  // Nor is the pointer crossing the list on its way down the page: the first person takes a moment.
  order.addEventListener('pointerover', (e) => {
    const p = person(e);
    if (e.pointerType === 'touch') return;
    clearTimeout(soon);
    if (p && looking) look(p); else if (p) soon = setTimeout(look, 70, p);
  });
  order.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') look(null); });
  let tapped = null;
  order.addEventListener('pointerdown', (e) => { tapped = e.pointerType === 'touch' ? looking : null; });
  order.addEventListener('click', (e) => { const p = person(e); look(p === tapped ? null : p); });
  new IntersectionObserver((seen) => { if (!seen[0].isIntersecting) look(null); }).observe(order);
  people[0].tabIndex = 0;
  order.addEventListener('focusin', (e) => { const p = person(e); if (p) look(p); });
  order.addEventListener('focusout', () => look(null));
  order.addEventListener('keydown', (e) => {
    const p = person(e);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') look(null);
    if (!p || !step) return;
    e.preventDefault();
    const seen = all('.band ol li', order).filter((li) => li.offsetHeight);
    const next = seen[seen.indexOf(p) + step];
    if (!next) return;
    p.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });

  // ------------------------------------------------------------ 3. one company
  const placePick = $('place-pick');
  const firstPick = $('first-pick');
  const PARTS = '.way-ask, .way-who p + p, .way-to h3, .way-to li, .way-to p, .way-to .btn';
  let place = 'nike';
  let stopWay = () => {};
  let stopWords = () => {};
  /** Show one of a few blocks. They share a place, so nothing around them moves. */
  const swap = (blocks, id) => { for (const b of blocks) b.hidden = b.id !== id; };
  function go(to, from) {
    if (to === place) return;
    place = to;
    for (const b of all('button', placePick)) b.setAttribute('aria-pressed', String(b.value === to));
    // The first screen has four of them.
    if (ROUTES[to]) for (const b of all('button', firstPick)) b.setAttribute('aria-pressed', String(b.value === to));
    reach(to, from === firstPick);

    stopWay();
    for (const p of all(PARTS, $('ways'))) p.style.clipPath = '';
    swap(all('.way'), `way-${to}`);
    // Its parts come in from the left, one after another.
    const now = all(PARTS, $(`way-${to}`));
    const end = 0.55 + (now.length - 1) * 0.05;
    stopWay = clock(end, (t) => now.forEach((p, i) => {
      const k = out((t - i * 0.05) / 0.55);
      p.style.clipPath = k >= 1 || t >= end ? '' : `inset(-10% ${(1 - k) * 100}% -10% 0)`;
    }));
    // Somewhere else has no message of its own: the last one stays.
    if (!$(`ask-${to}`)) return;
    swap(asks, `ask-${to}`);
    if (reading) write(); else unwrite();
  }
  for (const pick of [placePick, firstPick]) {
    pick.hidden = false;
    pick.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.value, pick); });
  }

  // The message, written a word at a time when you get to it, and again for another company.
  const asks = all('.ask');
  const quote = () => asks.find((a) => !a.hidden).lastElementChild;
  /** A message's words, each in a span: its text stays as the app wrote it. */
  function wordsOf(el) {
    if (!el.dataset.words) {
      el.dataset.words = 'yes';
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const texts = [];
      while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('.role, b')) texts.push(walk.currentNode);
      for (const t of texts) {
        t.replaceWith(...t.data.split(/(\s+)/).filter(Boolean).map((w) => {
          if (/^\s/.test(w)) return w;
          const span = document.createElement('span');
          span.className = 'word';
          span.textContent = w;
          return span;
        }));
      }
    }
    return all('.word, .role, b', el);
  }
  function write() {
    stopWords();
    $('asks').classList.remove('unwritten');
    const words = wordsOf(quote());
    const gap = 0.034;
    stopWords = clock(words.length * gap + 0.22, (t) => words.forEach((w, i) => { const k = clamp((t - i * gap) / 0.22); w.style.opacity = k === 1 ? '' : k; }));
  }
  const unwrite = () => { if (!still.matches) $('asks').classList.add('unwritten'); };
  let reading = false;
  new IntersectionObserver((seen) => {
    reading = seen[0].isIntersecting;
    if (reading && $('asks').classList.contains('unwritten')) write();
  }, { threshold: 0.3 }).observe($('asks'));
  if ($('asks').getBoundingClientRect().top > window.innerHeight) unwrite();

  // The role is the visitor's to change, tidied as the app does (lib/referral.js roleOf).
  const role = $('role');
  $('role-in').hidden = false;
  role.addEventListener('input', () => {
    const r = role.value.replace(/\s+/g, ' ').trim().replace(/^(the|an?)\s+/i, '').replace(/\s+(roles?|positions?|jobs?)$/i, '').trim();
    const words = r && !/^(roles?|positions?|jobs?)$/i.test(r) ? `the ${r} role` : 'a role';
    for (const el of all('.role', $('asks'))) el.textContent = words;
  });

  window.homeDraw = { steps: (t) => { stopSteps(); drawSteps(t); }, rank }; // for checking still frames
})();
