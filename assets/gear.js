// Gear checkout: everything on one screen. Card and wallet fields are Square's; this page only ever holds their one-off token.
(async () => {
  const $ = (s) => document.querySelector(s), form = $('#gear'), say = $('#gear-status');
  const url = window.WANDER_SHOP_URL, money = (c) => '$' + (c / 100).toFixed(2);
  const qty = {};
  let shop, card, wallet, later, paying = false, pending = null, busy = false, monthly = null;   // monthly: { id, qty } while the buyer is setting up monthly beans
  const delivery = () => !monthly && !lessonsOnly() && (clothes().length > 0 || (!beans() && form.elements.get.value === 'delivery'));   // clothes are always posted
  const lines = () => monthly ? (monthly.qty ? [monthly] : []) : Object.keys(qty).filter((id) => qty[id] > 0).map((id) => ({ id, qty: qty[id] }));
  const item = (id) => shop.items.concat(shop.beans || [], shop.lessons || [], shop.merch || []).find((i) => i.id === id);
  const beans = () => lines().some((l) => item(l.id).beans);   // pickup only, and no GST
  const clothes = () => (monthly ? [] : lines()).map((l) => ({ ...item(l.id), qty: l.qty })).filter((g) => g.merch);
  const clash = () => clothes().length > 0 && beans();   // one is posted, the other picked up: two orders
  const lessonsOnly = () => lines().length > 0 && lines().every((l) => item(l.id).lesson);   // nothing to post or pick up
  const refills = () => !monthly && lines().some((l) => item(l.id).refill);   // something that runs out, bought once
  const content = (id) => (window.WANDER_GEAR || {})[id] || {};
  // Postage by packed weight, from the server's bands: [up to grams, cents].
  // Clothes come from the printer at its own rate, first item then each extra, one parcel per place they're printed.
  const fee = () => { const g = lines().reduce((t, l) => t + l.qty * item(l.id).grams, 0); return (g ? (shop.postage.find((b) => g <= b[0]) || [0, 0])[1] : 0) + clothesFee(); };
  const clothesFee = () => Object.entries(shop.merchPostage || {}).reduce((t, [from, [one, extra]]) => { const n = clothes().reduce((a, g) => a + (g.ships === from ? g.qty : 0), 0); return t + (n ? one + (n - 1) * extra : 0); }, 0);
  const total = () => lines().reduce((t, l) => t + l.qty * item(l.id).price, 0) + (delivery() ? fee() : 0);
  const tell = (m) => { say.textContent = m; };
  let loaded = false; const ready = (on) => { $('#gear-pay').disabled = !on || clash(); };
  const lock = (on) => { for (const i of document.querySelectorAll('#gear input, #gear select, #gear-shelf button, #gear-summary button')) i.disabled = on; };
  // Attached before anything loads: the form must never submit natively (that would put the buyer's details in the URL).
  form.addEventListener('submit', (e) => { e.preventDefault(); if (card) pay(card); });

  function render() {
    if (!lines().some((l) => item(l.id).lesson)) for (const l of lines()) if (item(l.id).withLesson) qty[l.id] = 0;   // the lesson came out of the order, so its extra does too
    pending = null;   // anything changed: the next pay is a new attempt
    $('#gear-fee').textContent = fee() ? ' (' + money(fee()) + ' postage)' : '';
    $('#gear-get').hidden = !!monthly || lessonsOnly() || clothes().length > 0; $('#gear-deliver').hidden = beans();
    if (loaded && !busy) ready(true);
    const warn = 'Beans are pick up only and clothes come by post, so they need an order each. Remove one to keep going.'; if (clash()) tell(warn); else if (say.textContent === warn) tell('');
    if (beans() && !monthly) form.elements.get.value = 'pickup';
    $('#gear-wallets').hidden = !!monthly; $('#gear-later').hidden = !later || !!monthly;
    const yes = $('#gear-agree'); yes.hidden = !monthly; yes.querySelector('input').required = !!monthly;
    yes.querySelector('span').textContent = 'Charge my card ' + money(total()) + ' today and every month until I stop. I can stop any time from the link in my email.';
    const refill = $('#gear-refill'); refill.hidden = !refills(); if (refill.hidden) form.elements.refill.checked = false;
    $('#gear-address').hidden = !delivery();
    for (const i of $('#gear-address').querySelectorAll('input')) i.required = delivery();
    $('#gear-checkout').hidden = !lines().length;
    $('#gear-pay').textContent = monthly ? 'Start monthly, ' + money(total()) + ' a month' : 'Pay ' + money(total());
    const rows = lines().map((l) => [item(l.id).name, money(l.qty * item(l.id).price), l.id]);
    rows.push(delivery() ? [clothes().length && clothes().some((g) => g.ships === 'OS') && lines().length > 1 ? 'Delivery, in separate parcels' : 'Delivery', money(fee())] : lessonsOnly() ? ['At the van, at a time that suits us both', ''] : ['Pick up at the van', 'Free'], [monthly ? 'Total each month' : beans() ? 'Total' : 'Total (includes GST)', money(total())]);
    const held = document.activeElement && document.activeElement.closest && document.activeElement.closest('#gear-summary') ? document.activeElement.dataset.key : '';   // the list is redrawn: keep the buyer's place
    $('#gear-summary').replaceChildren(...rows.map(([a, b, id]) => {
      const r = el('div'), name = el('span', a); r.append(name, el('span', b));
      if (id) r.append(editLine(id));
      return r;
    }));
    if (held) { const b = [...document.querySelectorAll('#gear-summary button')], k = b.find((x) => x.dataset.key === held && !x.disabled) || b.find((x) => x.dataset.key.split(' ')[1] === held.split(' ')[1]) || b[0]; if (k) k.focus(); }
    for (const t of tiles) { const n = lines().filter((l) => t.ids.includes(l.id)).reduce((a, l) => a + l.qty, 0); t.tag.textContent = n ? n + ' in your order' : t.closed === SOON ? '' : t.closed; t.tag.hidden = !t.tag.textContent; }
    if (lines().length) startPaying();
    if (later) later.update({ total: { amount: (total() / 100).toFixed(2), label: 'Wander' } });
    if (wallet) wallet.update({ total: { amount: (total() / 100).toFixed(2), label: 'Wander' } });
  }
  // Change or remove a line right where the buyer pays.
  function editLine(id) {
    const i = item(id), line = lines().find((l) => l.id === id), box = el('span', '', 'gear-edit'), most = i.lesson || i.withLesson ? 1 : i.beans ? Infinity : 5;
    const put = (n) => { if (monthly) { if (n) monthly.qty = n; else monthly = null; } else qty[id] = n; render(); };
    const button = (text, label, cls, n) => { const x = el('button', text, cls); x.type = 'button'; x.dataset.key = label.split(' ')[0] + ' ' + id; x.setAttribute('aria-label', label + ' ' + i.name); x.onclick = () => { if (cls === 'gear-remove' || (n > 0 && n <= most)) put(n); }; return x; };   // checked here too: unlocking after a failed payment switches every button back on
    if (most > 1) {
      const less = button('−', 'Fewer', 'gear-step', line.qty - 1), more = button('+', 'More', 'gear-step', line.qty + 1); less.disabled = line.qty < 2; more.disabled = line.qty >= most;
      box.append(less, el('b', String(line.qty)), more);
    }
    box.append(button('Remove', 'Remove', 'gear-remove', 0)); return box;
  }
  function el(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function photos(c) {
    const box = el('div', '', 'gear-photos');
    for (const [src, alt] of c.photos || []) { const img = el('img'); img.src = src; img.alt = alt; img.width = img.height = 720; img.loading = 'lazy'; box.append(img); }   // loads when the pop-up opens
    return box;
  }
  function more(c) {
    return (c.sections || []).map(([title, paras, steps], n) => {
      const d = el('details'); d.open = !n; d.append(el('summary', title), ...paras.map((p) => el('p', p)));
      if (steps) { const l = el(title === 'How I use it' ? 'ol' : 'ul'); l.append(...steps.map((s) => el('li', s))); d.append(l); }
      return d;
    });
  }
  // The shelf: one island per product (photo, name, price). Tapping it opens the rest in a pop-up, and adding closes it on to the order below.
  const tiles = [], SOON = 'Coming Soon';
  const small = (src) => src.replace(/\.webp$/, '-sm.webp');   // 400 px copies beside each photo
  function island({ ids, name, price, photo, closed = '', body, review }) {
    const tile = el('button', '', 'gear-island'), sheet = el('dialog', '', 'gear-sheet'), shut = el('button', '×', 'gear-shut'), tag = el('span', closed, 'gear-tag');
    tile.type = shut.type = 'button'; tile.setAttribute('aria-haspopup', 'dialog'); shut.setAttribute('aria-label', 'Close'); sheet.setAttribute('aria-label', name); tag.hidden = !closed;
    if (photo) { const img = el('img'); img.src = small(photo); img.alt = ''; img.width = img.height = 400; tile.append(img); }
    tile.append(tag, el('span', name, 'gear-name'), el('span', price, 'gear-price'));
    const said = review ? reviewsOf(review) : [];
    if (said.length) tile.append(el('span', '★ ' + average(said) + ' (' + said.length + ')', 'gear-stars'));
    if (review) { const old = body.querySelector('.gear-reviews'); if (old) old.remove(); body.append(reviewBox(review, name, said)); }
    sheet.append(shut, body); sheet.addEventListener('close', () => { if (waiting) refresh(waiting); });
    tile.onclick = () => sheet.showModal(); shut.onclick = () => sheet.close();
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });   // a tap outside the pop-up
    const soon = closed === SOON; if (soon) tag.hidden = true;   // its shelf already says so
    (soon ? $('#gear-soon .gear-shelf') : $('#gear-shelf')).append(tile, sheet); if (first && window.WANDER_TAP === name) sheet.showModal();   // tapped before this script was ready
    tiles.push({ ids, tag, closed }); return sheet;
  }
  const added = (sheet) => { render(); sheet.close(); if (lines().length) $('#gear-checkout').scrollIntoView({ block: 'start' }); };

  function gearIsland(i, addons) {
    const c = content(i.id), body = el('div', '', 'gear-item'), pick = el('select'), buy = el('div', '', 'gear-buy'), add = el('button', 'Add to order', 'btn'), ticks = [];
    pick.setAttribute('aria-label', 'How many ' + i.name); add.type = 'button';
    for (let n = 0; n <= 5; n++) pick.append(new Option(n ? String(n) : 'None', n));
    pick.value = 1; buy.append(el('span', money(i.price), 'gear-price'), pick);
    body.append(photos(c), el('h2', i.name), el('p', c.intro || i.about), buy);
    for (const a of addons) {   // never ticked for the buyer
      const row = el('label', '', 'gear-addon'), tick = el('input'), pitch = content(a.id).pitch; tick.type = 'checkbox'; ticks.push([a.id, tick]);
      row.append(tick, el('span', (pitch ? pitch + ': ' : '') + a.name), el('span', '+' + money(a.price), 'gear-price')); body.append(row);
    }
    body.append(add, ...more(c));
    const sheet = island({ ids: [i.id, ...addons.map((a) => a.id)], name: i.name, price: money(i.price), photo: ((c.photos || [])[0] || [])[0], body, review: c.review });
    add.onclick = () => { monthly = null; qty[i.id] = Number(pick.value); for (const [id, t] of ticks) qty[id] = t.checked ? 1 : 0; added(sheet); };
  }

  // Clothes: one island per garment, one Square variation per size.
  function clothesIslands() {
    const all = shop.merch || [];
    for (const name of new Set(all.map((m) => m.item))) {
      const sizes = all.filter((m) => m.item === name), c = (Object.entries(window.WANDER_MERCH || {}).find(([n]) => n.toLowerCase() === name.toLowerCase()) || [])[1] || {}, from = Math.min(...sizes.map((m) => m.price)), same = sizes.every((m) => m.price === from);
      const body = el('div', '', 'gear-item'), size = el('select'), many = el('select'), buy = el('div', '', 'gear-buy'), cost = el('span', '', 'gear-price'), add = el('button', 'Add to order', 'btn'); add.type = 'button';
      size.setAttribute('aria-label', name + ', size'); many.setAttribute('aria-label', 'How many ' + name);
      size.append(new Option('Size', ''), ...sizes.map((m) => new Option(m.option, m.id))); for (let n = 1; n <= 5; n++) many.append(new Option(String(n), n));
      const show = () => { const m = sizes.find((x) => x.id === size.value); cost.textContent = m ? money(m.price) : (same ? '' : 'From ') + money(from); }; size.onchange = show; show();
      buy.append(cost, size, many); body.append(photos(c), el('h2', name), el('p', c.intro || sizes[0].about), buy, add, ...more(c));
      const sheet = island({ ids: sizes.map((m) => m.id), name, price: (same ? '' : 'From ') + money(from), photo: ((c.photos || [])[0] || [])[0], body });
      add.onclick = () => { if (!size.value) { size.focus(); add.textContent = 'Pick your size first'; return; } add.textContent = 'Add to order'; monthly = null; qty[size.value] = Number(many.value); added(sheet); };
    }
  }

  // The beans card is on the page already (closed). While the shop sends beans it takes orders: one-off bags join the cart, monthly is its own order.
  function cardIslands() {
    // What you can have today comes first; build.py draws the same order into the page.
    const boxes = [...document.querySelectorAll('article.gear-item[data-tag]:not(#beans):not(#lesson)')], ready = (b) => b.dataset.tag !== SOON;
    lessonIsland(); boxes.filter(ready).forEach(card); beansIsland(); boxes.filter((b) => !ready(b)).forEach(card);
    function card(box) {   // nothing to order here: a gift card is sold on Square's own page, the rest aren't in yet
      const sheet = island({ ids: [], name: box.querySelector('h2').textContent, price: box.dataset.price, photo: box.querySelector('img').getAttribute('src'), closed: box.dataset.tag, body: box });
      if (first && window.location.hash === '#' + box.id) sheet.showModal();
    }
  }
  // What a card says while it's closed, kept so it can come back.
  const closedBox = new Map();
  function orderBox(box, open) {
    const o = box.querySelector('.gear-order'); if (!closedBox.has(box)) closedBox.set(box, [...o.childNodes]);
    if (!open) { o.replaceChildren(...closedBox.get(box)); for (const old of box.querySelectorAll(':scope > div.gear-buy')) old.hidden = false; }
  }

  // Reviews: what people wrote, and a form. Sam publishes each one from an email, so sending one never changes the page by itself.
  const reviewsOf = (product) => ((shop && shop.reviews) || []).filter((v) => v.product === product);
  const average = (all) => (all.reduce((t, v) => t + v.stars, 0) / all.length).toFixed(1).replace('.0', '');
  const stars = (n) => { const e = el('span', '★'.repeat(n) + '☆'.repeat(5 - n), 'gear-stars'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', n + ' out of 5'); return e; };
  function reviewBox(product, name, said) {
    const box = el('section', '', 'gear-reviews'), open = el('button', 'Write a review', 'btn ghost'); open.type = 'button';
    box.append(el('h3', said.length ? 'What people say: ' + average(said) + ' out of 5' : 'Reviews'));
    if (!said.length) box.append(el('p', 'None yet. If you\'ve tried it, be the first!'));
    for (const v of said) { const b = el('blockquote'), who = el('p', v.name + (v.friend ? ', a friend of Wander' : '') + ' ', 'gear-who'); who.append(stars(v.stars)); b.append(who, el('p', v.text)); box.append(b); }
    open.onclick = () => { open.replaceWith(reviewForm(product, name)); const f = box.querySelector('select'); if (f) f.focus(); };
    box.append(open); return box;
  }
  function reviewForm(product, name) {
    const f = el('form', '', 'gear-review'), pick = el('select'), who = el('input'), words = el('textarea'), tried = el('input'), friend = el('input'), trap = el('input'), go = el('button', 'Send my review', 'btn'), note = el('p');
    const field = (label, input, cls) => { const l = el('label', '', cls); if (input.type === 'checkbox') l.append(input, el('span', label)); else l.append(el('span', label), input); return l; };
    pick.append(new Option('Pick your stars', ''), ...[5, 4, 3, 2, 1].map((n) => new Option('★'.repeat(n) + ' ' + n, n))); pick.required = who.required = words.required = tried.required = true;
    who.maxLength = 30; who.autocomplete = 'given-name'; words.maxLength = 600; words.rows = 4; tried.type = friend.type = 'checkbox'; go.type = 'submit'; note.setAttribute('role', 'status');
    trap.tabIndex = -1; trap.autocomplete = 'off'; const hide = field('Leave this empty', trap, 'gear-trap'); hide.setAttribute('aria-hidden', 'true');
    f.append(field('How was it?', pick), field('Your first name', who), field('What would you tell a friend?', words), field('I\'ve tried it myself', tried, 'gear-tick'), field('I\'m a friend or family of Wander', friend, 'gear-tick'), hide,
      el('p', 'Your first name and words go on this page once I\'ve read them. I post the unhappy ones too.', 'gear-small'), go, note);
    f.onsubmit = async (e) => {
      e.preventDefault(); go.disabled = true; note.textContent = 'Sending…'; let r;
      try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ review: { product, stars: Number(pick.value), name: who.value, text: words.value, tried: tried.checked, friend: friend.checked, website: trap.value } }) })).json(); } catch (x) { r = {}; }
      go.disabled = false;
      if (!r.ok) { note.textContent = r.error === 'review' ? 'Please fill in every box, then send it again.' : "I couldn't get that just now. Please try again soon."; return; }
      const thanks = el('p', 'Got it. I appreciate you! It goes up once I\'ve read it.'); thanks.setAttribute('role', 'status'); f.replaceWith(thanks);
    };
    return f;
  }
  // From the link in the email about a new review.
  async function moderatePanel() {
    const [, code] = window.location.hash.match(/^#review=(.+)$/) || []; if (!code) return;
    const box = $('#gear-stop'), b = box.querySelector('button'), p = box.querySelector('p'), h = box.querySelector('h2'), no = el('button', 'Remove it', 'btn ghost'); no.type = 'button';
    const ask = async (decision) => { b.disabled = no.disabled = true; let r; try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ moderate: code, decision }) })).json(); } catch (e) { r = {}; } b.disabled = no.disabled = false; return r; };
    const show = (r) => {
      const v = r.review; b.hidden = !v || v.live; no.hidden = !v;
      h.textContent = !r.ok ? "That didn't work" : !v ? 'That review is gone' : v.live ? 'This review is live' : 'Publish this review?';
      p.textContent = !r.ok ? 'Check the link, or try again in a minute.' : v ? v.product + ', ' + v.stars + ' out of 5. ' + v.name + (v.friend ? ' (friend or family)' : '') + ': ' + v.text : 'Nothing more to do.';
    };
    h.textContent = 'Opening the review…'; p.textContent = ''; b.textContent = 'Publish it'; b.hidden = no.hidden = true; box.append(no); box.hidden = false; box.scrollIntoView();
    b.onclick = async () => show(await ask('publish')); no.onclick = async () => show(await ask('remove'));
    show(await ask());
  }
  // Sam's own link, for the end of a lesson: who came, then their thank-you email goes out.
  function taughtPanel() {
    const [, code] = window.location.hash.match(/^#taught=(.+)$/) || []; if (!code) return;
    const box = $('#gear-stop'), f = el('form', '', 'gear-review'), name = el('input'), email = el('input'), go = el('button', 'Send their thank-you', 'btn'), note = el('p');
    const field = (label, input) => { const l = el('label'); l.append(el('span', label), input); return l; };
    name.required = email.required = true; name.maxLength = 60; email.type = 'email'; email.maxLength = 120; name.autocomplete = email.autocomplete = 'off'; go.type = 'submit'; note.setAttribute('role', 'status');
    f.append(field('Their name', name), field('Their email', email), go, note);
    f.onsubmit = async (e) => {
      e.preventDefault(); go.disabled = true; note.textContent = 'Sending…'; let r;
      try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ taught: code, name: name.value, email: email.value }) })).json(); } catch (x) { r = {}; }
      go.disabled = false;
      note.textContent = r.ok ? (r.already ? 'They already have it.' : 'Sent to ' + email.value + '. Someone else there too? Add them now.') : r.error === 'details' ? 'Check their name and email.' : r.error === 'stop' ? 'This link is not right. Use the one in your email.' : "That didn't send. Try again in a minute.";
      if (r.ok) { name.value = email.value = ''; }
    };
    box.replaceChildren(el('h2', 'Lesson finished?'), el('p', 'They get a thank-you with your Google review link and the lesson page to pass on. Ask them first.'), f); box.hidden = false; box.scrollIntoView();
  }
  function beansIsland() {
    const box = $('#beans'); if (!box) return;
    const one = shop && (shop.beans || []).find((b) => !b.monthly), month = shop && (shop.beans || []).find((b) => b.monthly), open = one && month;
    const sheet = island({ ids: open ? [one.id, month.id] : [], name: box.querySelector('h2').textContent, price: open ? 'From ' + money(month.price) + ' a bag' : box.dataset.price,
      photo: box.querySelector('img').getAttribute('src'), closed: open ? '' : box.dataset.tag, body: box, review: open && 'beans' });
    if (first && window.location.hash === '#beans') sheet.showModal();
    orderBox(box, open); if (!open) return;
    const row = (text, b, label, set) => {
      const r = el('div', '', 'gear-bean'), l = el('label', '', 'gear-buy'), n = el('input'), go = el('button', label, 'btn'); go.type = 'button';
      n.type = 'number'; n.min = 1; n.step = 1; n.value = 1; n.inputMode = 'numeric'; n.className = 'gear-bags'; n.setAttribute('aria-label', text + ', how many bags');
      go.onclick = () => { const bags = Math.floor(Number(n.value)); if (!(bags >= 1)) { n.value = 1; return n.focus(); } set(bags); added(sheet); };
      l.append(el('span', text), el('span', money(b.price) + ' a bag', 'gear-price'), n); r.append(l, go); return r;
    };
    for (const old of box.querySelectorAll(':scope > div.gear-buy')) old.hidden = true;   // the closed card's prices: Square's replace them
    box.querySelector('.gear-order').replaceChildren(
      row('One-off', one, 'Add to order', (n) => { monthly = null; qty[one.id] = n; }),
      row('Every month, ' + Math.round(100 - 100 * month.price / one.price) + '% off', month, 'Get it monthly', (n) => { monthly = { id: month.id, qty: n }; }),
      el('p', 'Type how many bags you want: there is no limit. Monthly is its own order, so buy anything else separately. Pick up at the van.'));
  }
  // Lessons: Square's prices, and the introduction price only while the server still offers it.
  function lessonIsland() {
    const box = $('#lesson'); if (!box) return;
    const all = (shop && shop.lessons) || [], pick = (name) => all.find((l) => l.option === name), intro = all.find((l) => l.intro), one = pick('One person'), two = pick('Two people'), open = one && two;
    const sheet = island({ ids: open ? all.map((l) => l.id) : [], name: box.querySelector('h2').textContent, price: open ? (intro ? 'Introduction ' + money(intro.price) : 'From ' + money(one.price)) : box.dataset.price,
      photo: box.querySelector('img').getAttribute('src'), closed: open ? box.dataset.tag : 'Back soon', body: box, review: 'lesson' });
    if (first && window.location.hash === '#lesson') sheet.showModal();
    orderBox(box, open); if (!open) return;
    const kit = shop.items.find((i) => i.withLesson), alone = kit && shop.items.find((i) => !i.withLesson && i.name.split(' (')[0] === kit.name.split(' (')[0]), extra = el('label', '', 'gear-addon'), tick = el('input');
    tick.type = 'checkbox';   // never ticked for the buyer
    if (kit) { extra.append(tick, el('span', 'Add a ' + kit.name.split(' (')[0] + ': an AeroPress, a metal filter, coffee and my recipe card' + (alone ? '. ' + money(alone.price) + ' on its own' : '')), el('span', '+' + money(kit.price), 'gear-price')); const soon = box.querySelector('.lesson-kit'); if (soon) soon.hidden = true; }
    const row = (text, l, label) => {
      const r = el('div', '', 'gear-bean'), line = el('div', '', 'gear-buy'), go = el('button', label, 'btn'); go.type = 'button';
      line.append(el('span', text), el('span', money(l.price), 'gear-price')); r.append(line, go);
      go.onclick = () => { monthly = null; for (const x of all) qty[x.id] = 0; qty[l.id] = 1; if (kit) qty[kit.id] = tick.checked ? 1 : 0; added(sheet); }; return r;
    };
    box.querySelector('.gear-order').replaceChildren(...(kit ? [extra] : []),
      intro ? row('Introduction, one person', intro, 'Get the introduction') : row('One person', one, 'Get a lesson'),
      ...(intro ? [el('p', (shop.introLeft === 1 ? 'The last one' : 'Only ' + shop.introLeft + ' left') + ' at this price. After that a lesson is ' + money(one.price) + '.')] : []),
      row('You and a friend, together', two, 'Get it for two'),
      el('p', money(two.price / 2) + ' each instead of ' + money(one.price) + '. Pay now, pick the time later: it\'s good for 3 years.'));
  }
  function list() {
    const addons = shop.items.filter((i) => content(i.id).addon);
    shop.items.filter((i) => !content(i.id).addon && !i.withLesson).forEach((i, n) => gearIsland(i, n ? [] : addons));
    clothesIslands();
  }
  // From the links in our emails (stop monthly beans, stop refill reminders): a button, never an automatic stop, so a mail scanner opening the link changes nothing.
  function stopPanel() {
    const [, what, code] = window.location.hash.match(/^#(stop|norefill)=(.+)$/) || []; if (!code) return;
    const box = $('#gear-stop'), b = box.querySelector('button'), p = box.querySelector('p'), reminders = what === 'norefill';
    if (reminders) { box.querySelector('h2').textContent = 'Stop your refill reminders?'; p.textContent = "I won't email you about refills again unless you ask me to."; b.textContent = 'Stop my reminders'; }
    box.hidden = false; box.scrollIntoView();
    b.onclick = async () => {
      b.disabled = true; p.textContent = 'Stopping…'; let r;
      try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ [what]: code }) })).json(); } catch (e) { r = {}; }
      b.hidden = !!r.ok; b.disabled = false;
      p.textContent = r.ok ? reminders ? 'Done. No more refill reminders. We appreciate you.' : "Done. Your card won't be charged again. We appreciate you." : "I couldn't stop it from here, or it has already stopped. Call or text me on 0492 801 058 and I'll sort it.";
    };
  }

  // Square's card box loads with the first thing added: it can't size itself inside a hidden checkout.
  function startPaying() {
    if (paying) return; paying = true;
    const sdk = document.createElement('script');
    sdk.src = window.WANDER_SQUARE_SDK || (shop.sandbox ? 'https://sandbox.web.squarecdn.com/v1/square.js' : 'https://web.squarecdn.com/v1/square.js');
    sdk.onerror = () => tell("Payment didn't load. Please reload the page.");
    sdk.onload = async () => {
      const payments = window.Square.payments(shop.appId, shop.locationId);
      card = await payments.card(); await card.attach('#gear-card');
      loaded = true; ready(true);
      wallet = payments.paymentRequest({ countryCode: 'AU', currencyCode: 'AUD', requestShippingContact: true,
        total: { amount: (total() / 100).toFixed(2), label: 'Wander' } });
      try {
        const request = payments.paymentRequest({ countryCode: 'AU', currencyCode: 'AUD', total: { amount: (total() / 100).toFixed(2), label: 'Wander' } });
        const after = await payments.afterpayClearpay(request);
        await after.attach('#gear-afterpay');
        later = request; $('#gear-later').hidden = !!monthly;
        $('#gear-afterpay').addEventListener('click', (e) => { e.preventDefault(); if (lines().length && form.reportValidity()) pay(after); });
      } catch (e) { /* Afterpay not switched on for this account, device or amount */ }
      for (const [make, id] of [['applePay', '#gear-apple'], ['googlePay', '#gear-google']]) {
        try {
          const w = await payments[make](wallet), box = $(id);
          if (make === 'googlePay') await w.attach(id);
          box.hidden = false;
          box.onclick = (e) => { e.preventDefault(); if (lines().length) pay(w); };
        } catch (e) { /* this device has no such wallet */ }
      }
    };
    document.head.append(sdk);
  }

  // Sam's wording, 26 Dec 2026. The order email (docs/gear-shop/Code.gs) says the same things: change both.
  function thanks(r) {
    if (r.monthly) return [money(r.total).replace('.00', '') + " a month. I'll email you when the order is ready.", "Don't want beans? The link to stop is in your email."];
    const all = lines().map((l) => item(l.id)), worn = all.filter((g) => g.merch), lesson = all.some((g) => g.lesson), goods = all.some((g) => !g.merch && !g.lesson);
    const say = ['Order ' + r.ref + ' is paid: ' + money(r.total) + ". I've emailed you the details."];
    if (goods) say.push((worn.length || lesson ? 'Your gear is' : "It's") + ' on its way, usually about a week. ' + (delivery() ? "You'll get a confirmation email when it's being shipped." : "You'll receive a confirmation email when it's ready to pick up."));
    if (worn.length) say.push((goods || lesson ? 'Your clothes are' : 'Your order is') + " being printed! It might take a little while 😔 but I'll email you the tracking.");
    if (worn.some((g) => g.ships === 'OS')) say.push('The sweatpants are printed overseas, so they come in their own parcel and can take longer.');
    if (lesson) say.push("Reply to my email and we'll find a time for your lesson that suits us both. Is it a present? Just forward the email.");
    return say;
  }

  async function send() {
    busy = true; ready(false); lock(true); tell('Paying…');
    let r;
    try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify(pending) })).json(); } catch (e) { r = { error: 'retry' }; }
    busy = false; ready(true);
    lock(r.error === 'retry');   // unknown outcome: stay locked so an edit can't start a second charge
    if (r.ok) {
      form.hidden = $('#gear-shelf').hidden = $('#gear-soon').hidden = true; const done = $('#gear-done'); done.hidden = false;
      done.querySelector('h2').textContent = 'Thanks, ' + pending.name.trim().split(/\s+/)[0] + ', and I appreciate you.';
      done.querySelector('p').replaceWith(...thanks(r).map((t) => el('p', t)));
      done.scrollIntoView(); return;
    }
    if (r.error !== 'retry') pending = null;
    tell({ retry: "I couldn't confirm that. Tap Pay again: you won't be charged twice. Please don't reload.",
      declined: 'That card was declined and you were not charged. Try another card.', price: 'A price just changed. Reload to see it. You were not charged.',
      address: 'Please check the delivery address.', mixed: 'Beans and clothes need an order each. You were not charged.', pickup: 'Beans are pick up only. You were not charged.' }[r.error] || 'Please check your details. You were not charged.');
  }

  async function pay(method) {
    if (busy || clash()) return;
    if (pending) return send();   // unknown outcome: resend the very same request
    busy = true; ready(false);   // before tokenising, so a second tap does nothing
    const f = form.elements;
    const typed = { monthly: !!monthly, agreed: form.elements.agree.checked, refill: refills() && form.elements.refill.checked, name: f.name.value, email: f.email.value, phone: f.phone.value, delivery: delivery(), lines: lines(), expected: total(),
      address: { line: f.line.value, city: f.city.value, state: f.state.value, postcode: f.postcode.value } };
    let t;
    try {
      t = await method.tokenize(method === card ? { amount: (typed.expected / 100).toFixed(2), currencyCode: 'AUD', intent: monthly ? 'STORE' : 'CHARGE', customerInitiated: true,
        sellerKeyedIn: false, billingContact: { givenName: typed.name, email: typed.email } } : undefined);
    } catch (e) { t = null; }
    busy = false; ready(true);
    if (!t || t.status !== 'OK') return tell('Please check your card details.');
    const w = (t.details && t.details.shipping && t.details.shipping.contact) || {};   // what a wallet returned
    const name = [w.givenName, w.familyName].filter(Boolean).join(' ');
    pending = { ...typed, attempt: crypto.randomUUID(), at: Date.now(), token: t.token, name: name || typed.name, email: w.email || typed.email, phone: w.phone || typed.phone,
      address: w.addressLines ? { line: w.addressLines.join(' '), city: w.city, state: w.state, postcode: w.postalCode } : typed.address };
    return send();
  }

  // The page is built with the shelf already in it (window.WANDER_SHOP), so products show at once. The live shelf follows behind and replaces it only if something changed.
  const usable = (d) => !!(d && d.ok && d.items && d.items.length);
  let first = true, waiting = null;
  function build() {
    const section = $('.prose');
    for (const box of document.querySelectorAll('.gear-shelf article.gear-item')) section.append(box);   // the cards are used again, with whatever was typed in them
    for (const s of document.querySelectorAll('.gear-shelf')) s.replaceChildren(); tiles.length = 0;
    list(); cardIslands(); first = false;
    for (const id of Object.keys(qty)) if (!item(id)) delete qty[id];
    if (monthly && !item(monthly.id)) monthly = null;
    form.hidden = false; render();
  }
  function refresh(next) {
    waiting = next;
    if (document.querySelector('.gear-shelf dialog[open]')) return;   // someone is reading: the pop-up's close brings us back
    waiting = null; if (busy || pending) return;   // mid-payment: the server checks the price anyway
    shop = next; build();
  }
  form.addEventListener('change', (e) => { if (e.target.name === 'get') render(); });
  form.addEventListener('input', () => { pending = null; });
  stopPanel(); moderatePanel(); taughtPanel();
  shop = usable(window.WANDER_SHOP) ? window.WANDER_SHOP : null;
  ready(false);
  if (shop) { tell(''); build(); }
  let live; try { live = await (await fetch(url)).json(); } catch (e) { live = null; }
  if (!shop && !usable(live)) { for (const s of document.querySelectorAll('.gear-shelf')) s.replaceChildren(); cardIslands(); return tell('The rest of the shelf is being restocked. Ask me at the van!'); }
  if (usable(live) && JSON.stringify(live) !== JSON.stringify(shop)) { if (!shop) tell(''); refresh(live); }
})();
