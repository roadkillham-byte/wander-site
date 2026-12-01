/* Wander flair: the top-bar "open" pill and the depth on button hovers. No network, no tracking, nothing stored. */
(function (root) {
  'use strict';
  // Sam, 2 Dec 2026: the van is at 63A Myall St most days (any day he is not at GABC or an event) and at the Fold and Faire markets
  // every Saturday. Weekdays vary, so the pill no longer counts down to posted hours: it names Saturday's market, and otherwise asks.
  // site.js replaces the text with today's spot when today.json is dated today, which is the only proof of where the van is.
  function sydneyParts(d) {
    var wd = '';
    new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short' }).formatToParts(d).forEach(function (p) { if (p.type === 'weekday') wd = p.value; });
    return { saturday: wd === 'Sat' };
  }
  function status(d) {
    return sydneyParts(d).saturday ? { state: 'closed', text: 'Saturdays: at the markets' } : { state: 'closed', text: "Where's the van today?" };
  }
  function pill(doc) {
    var els = doc.querySelectorAll('[data-open]');
    if (!els.length) return;
    var s; try { s = status(new Date()); } catch (e) { return; }
    for (var i = 0; i < els.length; i++) { if (els[i].getAttribute && els[i].getAttribute('data-today')) continue; els[i].textContent = s.text; els[i].setAttribute('data-state', s.state); }
  }
  // Each button label gets a span, so the label can drift a little against the button when it tilts.
  function wrap(doc) {
    var list = doc.querySelectorAll('.btn');
    for (var i = 0; i < list.length; i++) {
      var b = list[i], f = b.firstElementChild;
      if (f && f.className === 'btn-t') continue;
      var s = doc.createElement('span'); s.className = 'btn-t';
      while (b.firstChild) s.appendChild(b.firstChild);
      b.appendChild(s);
    }
  }
  var VARS = ['--rx', '--ry', '--tx', '--ty', '--sx', '--dy', '--mx', '--my'];
  function tilt(win, doc) {
    var mq = win.matchMedia;
    if (!mq || !mq('(hover:hover) and (pointer:fine)').matches || mq('(prefers-reduced-motion:reduce)').matches) return;
    var cur = null, last = null, queued = false;
    function reset(b) { if (b) VARS.forEach(function (v) { b.style.removeProperty(v); }); }
    function paint() {
      queued = false;
      if (!cur || !last) return;
      var r = cur.getBoundingClientRect(); if (!r.width || !r.height) return;
      var nx = Math.max(-1, Math.min(1, ((last.clientX - r.left) / r.width) * 2 - 1)), ny = Math.max(-1, Math.min(1, ((last.clientY - r.top) / r.height) * 2 - 1)), st = cur.style;
      st.setProperty('--rx', (-ny * 9).toFixed(1) + 'deg'); st.setProperty('--ry', (nx * 11).toFixed(1) + 'deg');
      st.setProperty('--tx', (nx * 4).toFixed(1) + 'px'); st.setProperty('--ty', (ny * 3).toFixed(1) + 'px');
      st.setProperty('--sx', (-nx * 5).toFixed(1) + 'px'); st.setProperty('--dy', (-ny * 2).toFixed(1) + 'px');
      st.setProperty('--mx', ((nx + 1) * 50).toFixed(0) + '%'); st.setProperty('--my', ((ny + 1) * 50).toFixed(0) + '%');
    }
    doc.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var b = e.target && e.target.closest ? e.target.closest('.btn') : null;
      if (cur && cur !== b) reset(cur);
      cur = b; last = e;
      if (b && !queued) { queued = true; (win.requestAnimationFrame || setTimeout)(paint); }
    }, { passive: true });
    win.addEventListener('blur', function () { reset(cur); cur = null; });
  }
  function init(win, doc) { try { pill(doc); wrap(doc); tilt(win, doc); } catch (e) {} }
  root.WanderFlair = { status: status, init: init };
  if (root.document && root.document.addEventListener) init(root, root.document);
})(typeof window !== 'undefined' ? window : this);
