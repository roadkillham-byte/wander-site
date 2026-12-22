// Gear checkout: everything on one screen. Card and wallet fields are Square's; this page only ever holds their one-off token.
(async () => {
  const $ = (s) => document.querySelector(s), form = $('#gear'), say = $('#gear-status');
  const url = window.WANDER_SHOP_URL, money = (c) => '$' + (c / 100).toFixed(2);
  const qty = {};
  let shop, card, wallet, pending = null, busy = false;
  const delivery = () => form.elements.get.value === 'delivery';
  const lines = () => Object.keys(qty).filter((id) => qty[id] > 0).map((id) => ({ id, qty: qty[id] }));
  const units = () => lines().reduce((t, l) => t + l.qty, 0);
  const fee = () => shop.postage[units()] || 0;   // worked out from how many are in the order
  const total = () => lines().reduce((t, l) => t + l.qty * shop.items.find((i) => i.id === l.id).price, 0) + (delivery() ? fee() : 0);
  const tell = (m) => { say.textContent = m; };
  const ready = (on) => { $('#gear-pay').disabled = !on; };
  const lock = (on) => { for (const i of form.querySelectorAll('input, select')) i.disabled = on; };
  // Attached before anything loads: the form must never submit natively (that would put the buyer's details in the URL).
  form.addEventListener('submit', (e) => { e.preventDefault(); if (card) pay(card); });

  function render() {
    pending = null;   // anything changed: the next pay is a new attempt
    $('#gear-fee').textContent = units() && fee() ? ' (' + money(fee()) + ' postage)' : '';
    $('#gear-address').hidden = !delivery();
    for (const i of $('#gear-address').querySelectorAll('input')) i.required = delivery();
    $('#gear-checkout').hidden = !lines().length;
    $('#gear-pay').textContent = 'Pay ' + money(total());
    if (wallet) wallet.update({ total: { amount: (total() / 100).toFixed(2), label: 'Wander' } });
  }
  function el(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function list() {
    for (const i of shop.items) {
      const row = el('div', '', 'gear-item'), info = el('div'), pick = el('select');
      info.append(el('h2', i.name), el('p', i.about), el('p', money(i.price), 'gear-price'));
      pick.setAttribute('aria-label', 'How many ' + i.name);
      for (let n = 0; n <= 5; n++) pick.append(new Option(n ? String(n) : 'None', n));
      if (shop.items.length === 1) { pick.value = qty[i.id] = 1; }
      pick.onchange = () => { qty[i.id] = Number(pick.value); render(); };
      row.append(info, pick); $('#gear-items').append(row);
    }
  }

  async function send() {
    busy = true; ready(false); lock(true); tell('Paying…');
    let r;
    try { r = await (await fetch(url, { method: 'POST', body: JSON.stringify(pending) })).json(); } catch (e) { r = { error: 'retry' }; }
    busy = false; ready(true);
    lock(r.error === 'retry');   // unknown outcome: stay locked so an edit can't start a second charge
    if (r.ok) {
      form.hidden = true; const done = $('#gear-done'); done.hidden = false;
      done.querySelector('p').textContent = 'Order ' + r.ref + ', ' + money(r.total) + '. Check your email: we order it in and tell you when it is ready.';
      done.scrollIntoView(); return;
    }
    if (r.error !== 'retry') pending = null;
    tell({ retry: "We couldn't confirm that. Tap Pay again: you won't be charged twice. Please don't reload.",
      declined: 'That card was declined and you were not charged. Try another card.', price: 'A price just changed. Reload to see it. You were not charged.',
      address: 'Please check the delivery address.' }[r.error] || 'Please check your details. You were not charged.');
  }

  async function pay(method) {
    if (busy) return;
    if (pending) return send();   // unknown outcome: resend the very same request
    busy = true; ready(false);   // before tokenising, so a second tap does nothing
    const f = form.elements;
    const typed = { name: f.name.value, email: f.email.value, phone: f.phone.value, delivery: delivery(), lines: lines(), expected: total(),
      address: { line: f.line.value, city: f.city.value, state: f.state.value, postcode: f.postcode.value } };
    let t;
    try {
      t = await method.tokenize(method === card ? { amount: (typed.expected / 100).toFixed(2), currencyCode: 'AUD', intent: 'CHARGE', customerInitiated: true,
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

  try { shop = await (await fetch(url)).json(); } catch (e) { shop = null; }
  if (!shop || !shop.ok || !shop.items.length) return tell('The gear shelf is being restocked. Ask us at the van!');
  list(); ready(false); form.hidden = false; tell(''); render();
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
