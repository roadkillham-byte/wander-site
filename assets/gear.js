// Gear checkout: everything on one screen. Card and wallet fields are Square's; this page only ever holds their one-off token.
(async () => {
  const $ = (s) => document.querySelector(s), form = $('#gear'), say = $('#gear-status');
  const url = window.WANDER_SHOP_URL, money = (c) => '$' + (c / 100).toFixed(2);
  const qty = {};
  let shop, card, wallet, later, paying = false, pending = null, busy = false, monthly = null;   // monthly: { id, qty } while the buyer is setting up monthly beans
  const delivery = () => !monthly && !beans() && !lessonsOnly() && form.elements.get.value === 'delivery';
  const lines = () => monthly ? (monthly.qty ? [monthly] : []) : Object.keys(qty).filter((id) => qty[id] > 0).map((id) => ({ id, qty: qty[id] }));
  const item = (id) => shop.items.concat(shop.beans || [], shop.lessons || []).find((i) => i.id === id);
  const beans = () => lines().some((l) => item(l.id).beans);   // pickup only, and no GST
  const lessonsOnly = () => lines().length > 0 && lines().every((l) => item(l.id).lesson);   // nothing to post or pick up
  const refills = () => !monthly && lines().some((l) => item(l.id).refill);   // something that runs out, bought once
  const content = (id) => (window.WANDER_GEAR || {})[id] || {};
  // Postage by packed weight, from the server's bands: [up to grams, cents].
  const fee = () => { const g = lines().reduce((t, l) => t + l.qty * item(l.id).grams, 0); return g ? (shop.postage.find((b) => g <= b[0]) || [0, 0])[1] : 0; };
  const total = () => lines().reduce((t, l) => t + l.qty * item(l.id).price, 0) + (delivery() ? fee() : 0);
  const tell = (m) => { say.textContent = m; };
  const ready = (on) => { $('#gear-pay').disabled = !on; };
  const lock = (on) => { for (const i of document.querySelectorAll('#gear input, #gear select, #gear-shelf button, #gear-summary button')) i.disabled = on; };
  // Attached before anything loads: the form must never submit natively (that would put the buyer's details in the URL).
  form.addEventListener('submit', (e) => { e.preventDefault(); if (card) pay(card); });

  function render() {
    pending = null;   // anything changed: the next pay is a new attempt
    $('#gear-fee').textContent = fee() ? ' (' + money(fee()) + ' postage)' : '';
    $('#gear-get').hidden = !!monthly || lessonsOnly(); $('#gear-deliver').hidden = beans();
    if (beans() && !monthly) form.elements.get.value = 'pickup';
    $('#gear-wallets').hidden = !!monthly; $('#gear-later').hidden = !later || !!monthly;
    const yes = $('#gear-agree'); yes.hidden = !monthly; yes.querySelector('input').required = !!monthly;
    yes.querySelector('span').textContent = 'Charge my card ' + money(total()) + ' today and every month until I stop. I can stop any time from the link in my email.';
    const refill = $('#gear-refill'); refill.hidden = !refills(); if (refill.hidden) form.elements.refill.checked = false;
    $('#gear-address').hidden = !delivery();
    for (const i of $('#gear-address').querySelectorAll('input')) i.required = delivery();
    $('#gear-checkout').hidden = !lines().length;
    $('#gear-pay').textContent = monthly ? 'Start monthly, ' + money(total()) + ' a month' : 'Pay ' + money(total());
    const rows = lines().map((l) => [l.qty + ' × ' + item(l.id).name, money(l.qty * item(l.id).price), l.id]);
    rows.push(delivery() ? ['Delivery', money(fee())] : lessonsOnly() ? ['At the van, at a time that suits us both', ''] : ['Pick up at the van', 'Free'], [monthly ? 'Total each month' : beans() ? 'Total' : 'Total (includes GST)', money(total())]);
    $('#gear-summary').replaceChildren(...rows.map(([a, b, id]) => {
      const r = el('div'), name = el('span', a); r.append(name, el('span', b));
      if (id) {
        const x = el('button', 'Remove', 'gear-remove'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + item(id).name);
        x.onclick = () => { if (monthly) monthly = null; else qty[id] = 0; render(); }; name.append(' ', x);
      }
      return r;
    }));
    for (const t of tiles) { const n = lines().filter((l) => t.ids.includes(l.id)).reduce((a, l) => a + l.qty, 0); t.tag.textContent = n ? n + ' in your order' : t.closed; t.tag.hidden = !t.tag.textContent; }
    if (lines().length) startPaying();
    if (later) later.update({ total: { amount: (total() / 100).toFixed(2), label: 'Wander' } });
    if (wallet) wallet.update({ total: { amount: (total() / 100).toFixed(2), label: 'Wander' } });
  }
  function el(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function photos(c) {
    const box = el('div', '', 'gear-photos');
    for (const [src, alt] of c.photos || []) { const img = el('img'); img.src = src; img.alt = alt; img.width = img.height = 720; box.append(img); }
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
  const tiles = [];
  function island({ ids, name, price, photo, closed = '', body }) {
    const tile = el('button', '', 'gear-island'), sheet = el('dialog', '', 'gear-sheet'), shut = el('button', '×', 'gear-shut'), tag = el('span', closed, 'gear-tag');
    tile.type = shut.type = 'button'; tile.setAttribute('aria-haspopup', 'dialog'); shut.setAttribute('aria-label', 'Close'); sheet.setAttribute('aria-label', name); tag.hidden = !closed;
    if (photo) { const img = el('img'); img.src = photo; img.alt = ''; img.width = img.height = 720; tile.append(img); }
    tile.append(tag, el('span', name, 'gear-name'), el('span', price, 'gear-price'));
    sheet.append(shut, body);
    tile.onclick = () => sheet.showModal(); shut.onclick = () => sheet.close();
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });   // a tap outside the pop-up
    $('#gear-shelf').append(tile, sheet); tiles.push({ ids, tag, closed }); return sheet;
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
    const sheet = island({ ids: [i.id, ...addons.map((a) => a.id)], name: i.name, price: money(i.price), photo: ((c.photos || [])[0] || [])[0], body });
    add.onclick = () => { monthly = null; qty[i.id] = Number(pick.value); for (const [id, t] of ticks) qty[id] = t.checked ? 1 : 0; added(sheet); };
  }

  // The beans card is on the page already (closed). While the shop sends beans it takes orders: one-off bags join the cart, monthly is its own order.
  function cardIslands() {
    beansIsland(); lessonIsland();
    for (const box of document.querySelectorAll('article.gear-item[data-tag]:not(#beans):not(#lesson)')) {   // coming soon: nothing to order yet
      const sheet = island({ ids: [], name: box.querySelector('h2').textContent, price: box.dataset.price, photo: box.querySelector('img').getAttribute('src'), closed: box.dataset.tag, body: box });
      if (window.location.hash === '#' + box.id) sheet.showModal();
    }
  }
  function beansIsland() {
    const box = $('#beans'); if (!box) return;
    const one = shop && (shop.beans || []).find((b) => !b.monthly), month = shop && (shop.beans || []).find((b) => b.monthly), open = one && month;
    const sheet = island({ ids: open ? [one.id, month.id] : [], name: box.querySelector('h2').textContent, price: open ? 'From ' + money(month.price) + ' a bag' : box.dataset.price,
      photo: box.querySelector('img').getAttribute('src'), closed: open ? '' : box.dataset.tag, body: box });
    if (window.location.hash === '#beans') sheet.showModal();
    if (!open) return;
    const row = (text, b, label, set) => {
      const r = el('div', '', 'gear-bean'), l = el('label', '', 'gear-buy'), n = el('input'), go = el('button', label, 'btn'); go.type = 'button';
      n.type = 'number'; n.min = 1; n.step = 1; n.value = 1; n.inputMode = 'numeric'; n.className = 'gear-bags'; n.setAttribute('aria-label', text + ', how many bags');
      go.onclick = () => { const bags = Math.floor(Number(n.value)); if (!(bags >= 1)) { n.value = 1; return n.focus(); } set(bags); added(sheet); };
      l.append(el('span', text), el('span', money(b.price) + ' a bag', 'gear-price'), n); r.append(l, go); return r;
    };
    for (const old of box.querySelectorAll('div.gear-buy')) old.remove();   // the closed card's prices: Square's replace them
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
      photo: box.querySelector('img').getAttribute('src'), closed: open ? box.dataset.tag : 'Back soon', body: box });
    if (window.location.hash === '#lesson') sheet.showModal();
    if (!open) return;
    const row = (text, l, label) => {
      const r = el('div', '', 'gear-bean'), line = el('div', '', 'gear-buy'), go = el('button', label, 'btn'); go.type = 'button';
      line.append(el('span', text), el('span', money(l.price), 'gear-price')); r.append(line, go);
      go.onclick = () => { monthly = null; for (const x of all) qty[x.id] = 0; qty[l.id] = 1; added(sheet); }; return r;
    };
    box.querySelector('.gear-order').replaceChildren(
      intro ? row('Introduction, one person', intro, 'Get the introduction') : row('One person', one, 'Get a lesson'),
      ...(intro ? [el('p', (shop.introLeft === 1 ? 'The last one' : 'Only ' + shop.introLeft + ' left') + ' at this price. After that a lesson is ' + money(one.price) + '.')] : []),
      row('You and a friend, together', two, 'Get it for two'),
      el('p', money(two.price / 2) + ' each instead of ' + money(one.price) + '. Pay now, pick the time later: it\'s good for 3 years.'));
  }
  function list() {
    const addons = shop.items.filter((i) => content(i.id).addon);
    shop.items.filter((i) => !content(i.id).addon).forEach((i, n) => gearIsland(i, n ? [] : addons));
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
      ready(true);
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

  async function send() {
    busy = true; ready(false); lock(true); tell('Paying…');
    let r;
    try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify(pending) })).json(); } catch (e) { r = { error: 'retry' }; }
    busy = false; ready(true);
    lock(r.error === 'retry');   // unknown outcome: stay locked so an edit can't start a second charge
    if (r.ok) {
      form.hidden = $('#gear-shelf').hidden = true; const done = $('#gear-done'); done.hidden = false;
      if (r.monthly) done.querySelector('h2').textContent = 'Monthly beans are set up. We appreciate you!';
      done.querySelector('p').textContent = r.monthly ? money(r.total) + ' a month. Check your email: it has your link to stop any time, and I\'ll tell you when each bag is ready.' : 'Order ' + r.ref + ', ' + money(r.total) + (lessonsOnly() ? '. Check your email: it says how to pick your time, and you can forward it if it\'s a present.' : '. Check your email: I\'ll order it in and tell you when it\'s ready.');
      done.scrollIntoView(); return;
    }
    if (r.error !== 'retry') pending = null;
    tell({ retry: "I couldn't confirm that. Tap Pay again: you won't be charged twice. Please don't reload.",
      declined: 'That card was declined and you were not charged. Try another card.', price: 'A price just changed. Reload to see it. You were not charged.',
      address: 'Please check the delivery address.', pickup: 'Beans are pick up only. You were not charged.' }[r.error] || 'Please check your details. You were not charged.');
  }

  async function pay(method) {
    if (busy) return;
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

  stopPanel();
  try { shop = await (await fetch(url)).json(); } catch (e) { shop = null; }
  if (!shop || !shop.ok || !shop.items.length) { cardIslands(); return tell('The rest of the shelf is being restocked. Ask me at the van!'); }
  list(); cardIslands(); ready(false); form.hidden = false; tell(''); render();
  form.addEventListener('change', (e) => { if (e.target.name === 'get') render(); });
  form.addEventListener('input', () => { pending = null; });
})();
