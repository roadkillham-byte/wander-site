// Gear checkout: everything on one screen. Card and wallet fields are Square's; this page only ever holds their one-off token.
(async () => {
  const $ = (s) => document.querySelector(s), form = $('#gear'), say = $('#gear-status');
  const url = window.WANDER_SHOP_URL, money = (c) => '$' + (c / 100).toFixed(2);
  const qty = {};
  let shop, card, wallet, later, pending = null, busy = false, monthly = null;   // monthly: { id, qty } while the buyer is setting up monthly beans
  const delivery = () => !monthly && !beans() && form.elements.get.value === 'delivery';
  const lines = () => monthly ? (monthly.qty ? [monthly] : []) : Object.keys(qty).filter((id) => qty[id] > 0).map((id) => ({ id, qty: qty[id] }));
  const item = (id) => shop.items.concat(shop.beans || []).find((i) => i.id === id);
  const beans = () => lines().some((l) => item(l.id).beans);   // pickup only, and no GST
  const content = (id) => (window.WANDER_GEAR || {})[id] || {};
  // Postage by packed weight, from the server's bands: [up to grams, cents].
  const fee = () => { const g = lines().reduce((t, l) => t + l.qty * item(l.id).grams, 0); return g ? (shop.postage.find((b) => g <= b[0]) || [0, 0])[1] : 0; };
  const total = () => lines().reduce((t, l) => t + l.qty * item(l.id).price, 0) + (delivery() ? fee() : 0);
  const tell = (m) => { say.textContent = m; };
  const ready = (on) => { $('#gear-pay').disabled = !on; };
  const lock = (on) => { for (const i of form.querySelectorAll('input, select')) i.disabled = on; };
  // Attached before anything loads: the form must never submit natively (that would put the buyer's details in the URL).
  form.addEventListener('submit', (e) => { e.preventDefault(); if (card) pay(card); });

  function render() {
    pending = null;   // anything changed: the next pay is a new attempt
    $('#gear-fee').textContent = fee() ? ' (' + money(fee()) + ' postage)' : '';
    $('#gear-get').hidden = !!monthly; $('#gear-deliver').hidden = beans();
    if (beans() && !monthly) form.elements.get.value = 'pickup';
    $('#gear-wallets').hidden = !!monthly; $('#gear-later').hidden = !later || !!monthly;
    const yes = $('#gear-agree'); yes.hidden = !monthly; yes.querySelector('input').required = !!monthly;
    yes.querySelector('span').textContent = 'Charge my card ' + money(total()) + ' today and every month until I stop. I can stop any time from the link in my email.';
    $('#gear-address').hidden = !delivery();
    for (const i of $('#gear-address').querySelectorAll('input')) i.required = delivery();
    $('#gear-checkout').hidden = !lines().length;
    $('#gear-pay').textContent = monthly ? 'Start monthly, ' + money(total()) + ' a month' : 'Pay ' + money(total());
    const rows = lines().map((l) => [l.qty + ' × ' + item(l.id).name, money(l.qty * item(l.id).price)]);
    rows.push(delivery() ? ['Delivery', money(fee())] : ['Pick up at the van', 'Free'], [monthly ? 'Total each month' : beans() ? 'Total' : 'Total (includes GST)', money(total())]);
    $('#gear-summary').replaceChildren(...rows.map(([a, b]) => { const r = el('div'); r.append(el('span', a), el('span', b)); return r; }));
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
      if (steps) { const l = el(title === 'How we use it' ? 'ol' : 'ul'); l.append(...steps.map((s) => el('li', s))); d.append(l); }
      return d;
    });
  }
  function list() {
    // Main products first, then add-ons (never ticked for the buyer).
    for (const i of [...shop.items].sort((a, b) => !!content(a.id).addon - !!content(b.id).addon)) {
      const c = content(i.id);
      if (c.addon) {
        const row = el('label', '', 'gear-addon'), tick = el('input'); tick.type = 'checkbox';
        tick.onchange = () => { qty[i.id] = tick.checked ? 1 : 0; render(); };
        row.append(tick, el('span', (c.pitch ? c.pitch + ': ' : '') + i.name), el('span', '+' + money(i.price), 'gear-price'));
        $('#gear-addons').append(row); continue;
      }
      const card = el('article', '', 'gear-item'), buy = el('div', '', 'gear-buy'), pick = el('select');
      pick.setAttribute('aria-label', 'How many ' + i.name);
      for (let n = 0; n <= 5; n++) pick.append(new Option(n ? String(n) : 'None', n));
      if (!(shop.beans || []).length && shop.items.filter((x) => !content(x.id).addon).length === 1) pick.value = qty[i.id] = 1;
      pick.onchange = () => { qty[i.id] = Number(pick.value); render(); };
      buy.append(el('span', money(i.price), 'gear-price'), pick);
      card.append(photos(c), el('h2', i.name), el('p', c.intro || i.about), buy, ...more(c));
      $('#gear-items').append(card);
    }
  }

  // The beans card is on the page already (closed). While the shop sends beans, it takes orders: one-off bags join the cart, monthly is its own order.
  function openBeans() {
    const box = $('#beans'), one = (shop.beans || []).find((b) => !b.monthly), month = (shop.beans || []).find((b) => b.monthly);
    if (!box || !one || !month) return;
    const row = (text, b, each, set) => {
      const r = el('label', '', 'gear-buy'), n = el('input'); n.type = 'number'; n.min = 0; n.step = 1; n.value = 0; n.inputMode = 'numeric'; n.className = 'gear-bags';
      n.setAttribute('aria-label', text + ', how many bags');
      n.oninput = () => { set(Math.max(0, Math.floor(Number(n.value)) || 0)); render(); };
      r.append(el('span', text), el('span', money(b.price) + each, 'gear-price'), n); return [r, n];
    };
    const [a, an] = row('One-off', one, ' a bag', (n) => { qty[one.id] = n; if (n) { monthly = null; mn.value = 0; } });
    const [m, mn] = row('Every month, ' + Math.round(100 - 100 * month.price / one.price) + '% off', month, ' a bag', (n) => { monthly = n ? { id: month.id, qty: n } : null; if (n) { qty[one.id] = 0; an.value = 0; } });
    for (const old of box.querySelectorAll('div.gear-buy')) old.remove();   // the closed card's prices: Square's replace them
    box.querySelector('.gear-order').replaceChildren(a, m, el('p', 'Type how many bags you want: there is no limit. Monthly beans are their own order, so buy any gear separately. Pick up at the van.'));
    $('#gear-items').append(box);
    const link = $('a[href="#beans"]'); if (link) link.textContent = 'The beans are here too.';
  }
  // From the link in the monthly email: a button, never an automatic stop, so a mail scanner opening the link changes nothing.
  function stopPanel() {
    const code = (window.location.hash.match(/^#stop=(.+)$/) || [])[1]; if (!code) return;
    const box = $('#gear-stop'), b = box.querySelector('button'), p = box.querySelector('p'); box.hidden = false; box.scrollIntoView();
    b.onclick = async () => {
      b.disabled = true; p.textContent = 'Stopping…'; let r;
      try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ stop: code }) })).json(); } catch (e) { r = {}; }
      b.hidden = !!r.ok; b.disabled = false;
      p.textContent = r.ok ? "Done. Your card won't be charged again. We appreciate you." : "We couldn't stop it from here, or it has already stopped. Call or text 0492 801 058 and we'll sort it.";
    };
  }

  async function send() {
    busy = true; ready(false); lock(true); tell('Paying…');
    let r;
    try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify(pending) })).json(); } catch (e) { r = { error: 'retry' }; }
    busy = false; ready(true);
    lock(r.error === 'retry');   // unknown outcome: stay locked so an edit can't start a second charge
    if (r.ok) {
      form.hidden = true; const done = $('#gear-done'); done.hidden = false;
      if (r.monthly) done.querySelector('h2').textContent = 'Monthly beans are set up. We appreciate you!';
      done.querySelector('p').textContent = r.monthly ? money(r.total) + ' a month. Check your email: it has your link to stop any time, and we tell you when each bag is ready.' : 'Order ' + r.ref + ', ' + money(r.total) + '. Check your email: we order it in and tell you when it is ready.';
      done.scrollIntoView(); return;
    }
    if (r.error !== 'retry') pending = null;
    tell({ retry: "We couldn't confirm that. Tap Pay again: you won't be charged twice. Please don't reload.",
      declined: 'That card was declined and you were not charged. Try another card.', price: 'A price just changed. Reload to see it. You were not charged.',
      address: 'Please check the delivery address.', pickup: 'Beans are pick up only. You were not charged.' }[r.error] || 'Please check your details. You were not charged.');
  }

  async function pay(method) {
    if (busy) return;
    if (pending) return send();   // unknown outcome: resend the very same request
    busy = true; ready(false);   // before tokenising, so a second tap does nothing
    const f = form.elements;
    const typed = { monthly: !!monthly, agreed: form.elements.agree.checked, name: f.name.value, email: f.email.value, phone: f.phone.value, delivery: delivery(), lines: lines(), expected: total(),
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
  if (!shop || !shop.ok || !shop.items.length) return tell('The gear shelf is being restocked. Ask us at the van!');
  list(); openBeans(); ready(false); form.hidden = false; tell(''); render();
  form.addEventListener('change', (e) => { if (e.target.name === 'get') render(); });
  form.addEventListener('input', () => { pending = null; });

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
})();
