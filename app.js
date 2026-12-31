(function(root, core) {
'use strict';
var CHECKED=core.CHECKED, PRESETS=core.PRESETS, ORDER=core.ORDER, FLOOR_KBPS=core.FLOOR_KBPS, DEFAULTS=core.DEFAULTS, plan=core.plan, decide=core.decide, ceil2=core.ceil2, floor50=core.floor50;
var $ = function (s) { return root.querySelector(s); };
var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
var form = $('[data-form]');
var videoSource = 'preset';
var audioSource = 'preset';
var last = null;

function fmt(n, d) { return n.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
function trim(n, d) { return n.toLocaleString('en-US', { maximumFractionDigits: d }); }
function mbps(x) { return fmt(ceil2(x), 2) + ' Mbps'; }
function rowLabel(key) { var p = key.split('-'); return p[0] + 'p' + p[1]; }
function radio(name) { var el = root.querySelector('input[name="sbc-' + name + '"]:checked'); return el ? el.value : ''; }
function setRadio(name, val) { $$('input[name="sbc-' + name + '"]').forEach(function (el) { el.checked = el.value === val; }); }
function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

function readNum(id, o) {
  var input = $('#sbc-' + id);
  var raw = input.value.trim();
  if (input.validity && input.validity.badInput) return { err: o.label + ': enter a number.' };
  if (raw === '') return o.optional ? { val: null } : { err: o.label + ' is empty. ' + o.empty };
  var n = Number(raw);
  if (!isFinite(n)) return { err: o.label + ': enter a number.' };
  if (n < 0) return { err: o.label + ' cannot be negative.' };
  if (o.positive && n === 0) return { err: o.zero || (o.label + ' must be greater than 0.') };
  if (n > o.max) return { err: o.maxMsg || (o.label + ' must be ' + fmt(o.max) + ' or less.') };
  if (o.whole && n !== Math.floor(n)) return { err: o.label + ': enter a whole number of kbps. OBS only accepts whole numbers.' };
  return { val: n };
}

function gather() {
  var r = { platform: radio('platform'), res: radio('res'), fps: radio('fps'), errs: {} };
  var f = {
    v: readNum('v', { label: 'Video bitrate', positive: true, whole: true, max: 100000, empty: 'Enter kbps, or pick a platform preset.' }),
    a: readNum('a', { label: 'Audio bitrate', positive: true, whole: true, max: 512, empty: 'Enter kbps, for example 128 or 160.' }),
    u: readNum('u', { label: 'Upload speed', optional: true, positive: true, max: 10000, zero: 'Upload speed of 0 Mbps cannot carry a stream. Enter your measured speed, or leave the field empty.' }),
    e: readNum('e', { label: 'Other uploads', max: 10000, empty: 'Enter 0 if nothing else uploads while you stream.' }),
    r: readNum('r', { label: 'Headroom', max: 90, empty: 'Enter 0 to 90 (default 25).', maxMsg: 'Headroom must be between 0% and 90%. At 100% nothing is left for the stream.' }),
    o: readNum('o', { label: 'Overhead', max: 50, empty: 'Enter 0 to 50 (default 5).', maxMsg: 'Overhead must be between 0% and 50%.' })
  };
  var p = PRESETS[r.platform];
  if (!f.a.err && p && p.audioMax && f.a.val > p.audioMax) {
    f.a = { err: 'Audio bitrate: ' + p.name + ' states ' + p.audioMax + ' kbps as the AAC maximum. Enter ' + p.audioMax + ' kbps or less, or use the preset.' };
  }
  Object.keys(f).forEach(function (k) { if (f[k].err) r.errs[k] = f[k].err; });
  if (!Object.keys(r.errs).length) {
    r.V = f.v.val; r.A = f.a.val; r.U = f.u.val; r.E = f.e.val;
    r.rPct = f.r.val; r.oPct = f.o.val; r.R = f.r.val / 100; r.O = f.o.val / 100;
  }
  return r;
}

function render() {
  var i = gather();
  var p = PRESETS[i.platform];
  var key = i.res + '-' + i.fps;
  var row = p ? p.rows[key] : null;

  /* preset hints (shown even when other fields are invalid) */
  if (row) {
    $('[data-v-hint]').textContent = p.name + ' H.264 ' + rowLabel(key) + ': ' +
      (row.min != null ? fmt(row.min) + ' kbps minimum, ' + fmt(row.rec) + ' kbps recommended.' : fmt(row.rec) + ' kbps recommended in the guidelines (guidance, not a limit).') +
      ' Checked ' + CHECKED + '.' + (videoSource === 'custom' ? ' Using your own value.' : '');
  } else {
    $('[data-v-hint]').textContent = 'Custom: no platform values apply. Enter the bitrate you plan to use.';
  }
  var vBtn = $('[data-use-preset="v"]');
  vBtn.hidden = !(row && $('#sbc-v').value.trim() !== String(row.rec));
  if (row) vBtn.textContent = 'Use preset (' + fmt(row.rec) + ' kbps)';

  var aText = p ? p.audioNote : 'Common AAC values are 96, 128 and 160 kbps.';
  if (p && audioSource === 'custom') aText += ' Using your own value.';
  $('[data-a-hint]').textContent = aText;
  var aBtn = $('[data-use-preset="a"]');
  aBtn.hidden = !(p && $('#sbc-a').value.trim() !== String(p.audio));
  if (p) aBtn.textContent = 'Use preset (' + p.audio + ' kbps)';

  $('[data-tag]').textContent = (p ? p.name : 'Custom') + ' · ' + i.res + 'p' + i.fps;

  /* errors */
  $$('[data-err]').forEach(function (n) {
    var k = n.getAttribute('data-err');
    n.textContent = i.errs[k] || '';
    var input = $('#sbc-' + k);
    if (i.errs[k]) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  });
  if (i.errs.r || i.errs.o) $('[data-adv]').open = true;
  var errs = Object.keys(i.errs).map(function (k) { return i.errs[k]; });
  $('[data-invalid]').hidden = !errs.length;
  $('[data-ok]').hidden = !!errs.length;
  if (errs.length) {
    var ul = $('[data-invalid-list]'); ul.innerHTML = '';
    errs.forEach(function (m) { ul.appendChild(el('li', null, m)); });
    /* clear the hidden result so no stale value stays in the page */
    $('[data-rec]').textContent = '—'; $('[data-rec-up]').textContent = '—';
    $('[data-alts]').innerHTML = ''; $('[data-alts]').hidden = true;
    last = null;
    setCopy(false, 'Fix the highlighted fields to get a result.');
    mini('—', '—', 'error', 'Fix inputs');
    return;
  }

  var d = decide(i);
  var t = d.target;
  var recPlan = d.rec != null ? plan(i, d.rec) : null;
  last = { i: i, d: d, plan: recPlan };

  /* status */
  var S = {
    unchecked: ['?', 'Upload not checked.', 'Add your measured upload speed to see whether this fits.'],
    fit: ['✓', 'Target fits your upload.', 'On paper only: run a test stream to confirm it stays stable.'],
    adjusted: ['!', 'Target does not fit. Use the adjusted setting below.', 'Streaming is still possible at a lower bitrate.'],
    'switch': ['!', 'No ' + rowLabel(key) + ' setting fits this upload.', (row && row.min != null ? 'The budget is below YouTube\'s ' + fmt(row.min) + ' kbps minimum for ' + rowLabel(key) + '. ' : '') + 'Switch to a lower resolution or frame rate below.'],
    none: ['✕', 'No supported preset fits.', ''],
    targetlow: ['!', row && row.min != null ? 'Target is below the platform minimum.' : 'Target is below this tool\'s minimum.',
      row && row.min != null ? fmt(i.V) + ' kbps is under YouTube\'s ' + fmt(row.min) + ' kbps H.264 minimum for ' + rowLabel(key) + '. Raise it or pick a lower row.'
        : fmt(i.V) + ' kbps is under this tool\'s ' + fmt(FLOOR_KBPS) + ' kbps planning floor (a tool assumption, not a platform rule). Enter ' + fmt(FLOOR_KBPS) + ' kbps or more.']
  }[d.state];
  if (d.state === 'none') {
    if (d.usable <= 0) S[2] = 'Other uploads (' + trim(i.E, 3) + ' Mbps) use all of the ' + trim(Math.max(0, i.U * (1 - i.R)), 3) + ' Mbps left after headroom.';
    else S[2] = 'The video budget is about ' + fmt(Math.round(d.budget)) + ' kbps, below ' +
      (p && i.platform === 'youtube' ? 'YouTube\'s lowest H.264 minimum for 720p (3,000 kbps).' : 'this tool\'s ' + fmt(FLOOR_KBPS) + ' kbps floor.');
    S[2] += ' Pause other uploads, use a wired connection, or fix the network, then re-check.';
  }
  var st = $('[data-status]');
  st.setAttribute('data-state', d.state);
  $('[data-status-icon]').textContent = S[0];
  $('[data-status-title]').textContent = S[1];
  $('[data-status-text]').textContent = S[2] ? ' ' + S[2] : '';

  /* main result */
  var main = $('[data-main]');
  main.setAttribute('data-state', d.state);
  if (recPlan) {
    $('[data-rec]').textContent = fmt(d.rec);
    $('[data-rec-unit]').hidden = false;
    $('[data-rec-up]').textContent = mbps(recPlan.need);
    $('[data-rec-up-wrap]').hidden = false;
    var note = d.state === 'adjusted'
      ? 'Lowered from ' + fmt(i.V) + ' kbps to fit a budget of about ' + fmt(Math.round(d.budget)) + ' kbps (rounded down to 50).'
      : 'Video only. Audio is set separately in OBS.';
    if (d.state === 'adjusted' && i.platform === 'twitch' && row && d.rec < row.rec) note += ' Below Twitch\'s ' + fmt(row.rec) + ' kbps guideline for ' + rowLabel(key) + '; a lower row may look cleaner.';
    if (d.state === 'adjusted' && i.platform === 'custom') note += ' Below ' + fmt(FLOOR_KBPS) + ' kbps this tool stops suggesting a value.';
    $('[data-rec-note]').textContent = note;
  } else {
    $('[data-rec]').textContent = d.state === 'switch' ? 'Change resolution' : d.state === 'targetlow' ? 'Raise the target' : 'No setting fits';
    $('[data-rec-unit]').hidden = true;
    $('[data-rec-up]').textContent = '—';
    $('[data-rec-up-wrap]').hidden = true;
    $('[data-rec-note]').textContent = d.state === 'switch' ? 'No value is shown for ' + rowLabel(key) + ' because it would be below the platform minimum.'
      : d.state === 'targetlow' ? 'No value is shown because the target is below the minimum that applies here.'
      : 'Nothing to enter in OBS until the upload improves.';
  }

  /* switch / alternative rows */
  var alt = $('[data-alts]');
  alt.innerHTML = '';
  var showAlts = (d.state === 'switch' || d.state === 'adjusted' || d.state === 'targetlow') && d.alts.length;
  alt.hidden = !showAlts;
  if (showAlts) {
    alt.appendChild(el('p', 'sbc-alts-title', d.state === 'switch' ? 'Pick a row your upload supports:' : d.state === 'targetlow' ? (d.unverified ? 'Rows whose minimum your target meets (not yet checked against your upload):' : 'Rows your upload supports:') : 'Or switch to a lower ' + p.name + ' row:'));
    var box = el('div', 'sbc-alts-btns');
    d.alts.forEach(function (a) {
      var b = el('button', 'sf-btn sf-btn-ghost sf-btn-sm', 'Switch to ' + rowLabel(a.key));
      b.type = 'button';
      b.setAttribute('data-switch', a.key);
      b.setAttribute('aria-describedby', 'sbc-alt-' + a.key);
      var wrap = el('div', 'sbc-alt');
      wrap.appendChild(b);
      wrap.appendChild(el('span', 'sbc-alt-note', a.row.min != null ? 'YouTube minimum ' + fmt(a.row.min) + ' kbps' : 'Twitch guideline ' + fmt(a.row.rec) + ' kbps'));
      wrap.lastChild.id = 'sbc-alt-' + a.key;
      box.appendChild(wrap);
    });
    alt.appendChild(box);
  }

  /* target vs upload */
  $('[data-target]').textContent = fmt(i.V) + ' kbps video + ' + trim(i.A, 1) + ' kbps audio needs ' + mbps(t.need) + ' sustained upload.';
  var up = $('[data-upline]');
  if (i.U == null) up.textContent = 'Your upload: not entered.';
  else if (d.budget == null) up.textContent = 'Your upload: ' + trim(i.U, 3) + ' Mbps.';
  else if (d.budget >= i.V - 1e-9) up.textContent = 'Your upload: ' + trim(i.U, 3) + ' Mbps covers it. Video budget about ' + fmt(Math.round(d.budget)) + ' kbps; no need to raise the bitrate to use it.';
  else up.textContent = 'Your upload: ' + trim(i.U, 3) + ' Mbps, short by ' + mbps(d.short) + '. Video budget about ' + fmt(Math.round(d.budget)) + ' kbps.';

  /* breakdown for the setting actually recommended (or the target if none) */
  var b = recPlan || t;
  $('[data-break-cap]').textContent = d.state === 'adjusted' ? 'Breakdown for the adjusted setting' : (recPlan ? 'Breakdown for this setting' : 'Breakdown for your target (no setting suggested)');
  $('[data-out="va"]').textContent = fmt(b.V) + ' + ' + trim(i.A, 1) + ' kbps = ' + trim(b.P, 3) + ' Mbps';
  $('[data-out="w"]').textContent = trim(b.W, 3) + ' Mbps (+' + trim(i.oPct, 2) + '%)';
  $('[data-out="e"]').textContent = trim(i.E, 3) + ' Mbps';
  $('[data-out="total"]').textContent = trim(b.total, 3) + ' Mbps';
  $('[data-out="need"]').textContent = mbps(b.need) + ' (' + trim(i.rPct, 2) + '% kept free)';
  $('[data-out="gb"]').textContent = 'about ' + fmt(b.gbStream, 2) + ' GB';
  $('[data-gb-total-row]').hidden = !(i.E > 0);
  $('[data-out="gbtotal"]').textContent = 'about ' + fmt(b.gbTotal, 2) + ' GB';

  setCopy(!!recPlan, recPlan ? '' : 'Nothing to copy: no supported setting fits yet.');
  mini(recPlan ? fmt(d.rec) + ' kbps' : '—', recPlan ? mbps(recPlan.need) : '—', d.state,
    { unchecked: 'Not checked', fit: 'Fits', adjusted: 'Adjusted', 'switch': 'Change res.', none: 'No fit', targetlow: 'Too low' }[d.state]);
}

function setCopy(on, why) {
  $('[data-copy]').disabled = !on;
  $('[data-copy-why]').textContent = why || '';
}
function mini(rec, up, state, label) {
  $('[data-mini-rec]').textContent = rec;
  $('[data-mini-up]').textContent = up;
  $('[data-mini-state]').setAttribute('data-state', state);
  $('[data-mini-fit]').textContent = label;
}

function applyVideoPreset() {
  var p = PRESETS[radio('platform')];
  var row = p ? p.rows[radio('res') + '-' + radio('fps')] : null;
  if (row) { $('#sbc-v').value = String(row.rec); videoSource = 'preset'; }
}
function applyAudioPreset(force) {
  var p = PRESETS[radio('platform')];
  if (p && (force || audioSource === 'preset')) { $('#sbc-a').value = String(p.audio); audioSource = 'preset'; }
}

function copyText() {
  if (!last || !last.plan) return '';
  var i = last.i, d = last.d, q = last.plan;
  var name = PRESETS[i.platform] ? PRESETS[i.platform].name : 'Custom';
  var L = [
    'OBS stream plan: ' + name + ', ' + i.res + 'p' + i.fps + ', H.264 + AAC',
    'Video Bitrate (OBS): ' + d.rec + ' kbps',
    'Audio Bitrate: ' + trim(i.A, 1) + ' kbps',
    'Sustained upload needed: ' + mbps(q.need) + ' (' + trim(i.oPct, 2) + '% overhead, ' + trim(i.rPct, 2) + '% headroom, ' + trim(i.E, 3) + ' Mbps other uploads)',
    'Stream data: about ' + fmt(q.gbStream, 2) + ' GB/hour' + (i.E > 0 ? ' (all uploads: about ' + fmt(q.gbTotal, 2) + ' GB/hour)' : '')
  ];
  if (i.U == null) L.push('Measured upload: not entered, fit not checked');
  else if (d.state === 'fit') L.push('Measured upload: ' + trim(i.U, 3) + ' Mbps, target fits');
  else L.push('Measured upload: ' + trim(i.U, 3) + ' Mbps; original target ' + i.V + ' kbps needed ' + mbps(d.target.need) + ', adjusted down');
  L.push('Enter in OBS: Settings > Output > Streaming. Run a test stream and watch for dropped frames.');
  return L.join('\n');
}

function fallbackCopy(text) {
  var ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
  root.appendChild(ta); ta.select();
  var ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  root.removeChild(ta);
  return ok;
}
function say(msg, tone) {
  var m = $('[data-copy-msg]');
  m.textContent = msg;
  if (tone) m.setAttribute('data-tone', tone); else m.removeAttribute('data-tone');
}
function onCopy() {
  var text = copyText();
  if (!text) return;
  var done = function (ok) { say(ok ? 'Copied to clipboard.' : 'Copy failed. Select the numbers manually.', ok ? 'ok' : 'bad'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
  else done(fallbackCopy(text));
}
function onReset() {
  setRadio('platform', DEFAULTS.platform); setRadio('res', DEFAULTS.res); setRadio('fps', DEFAULTS.fps);
  ['v', 'a', 'u', 'e', 'r', 'o'].forEach(function (k) { $('#sbc-' + k).value = DEFAULTS[k]; });
  videoSource = 'preset'; audioSource = 'preset';
  $('[data-adv]').open = false;
  render();
  say('All fields reset to defaults.');
}

form.addEventListener('submit', function (e) { e.preventDefault(); });
form.addEventListener('change', function (e) {
  /* number fields already re-render on input; re-rendering again on blur would rebuild the switch buttons mid-click */
  if (e.target.type !== 'radio') return;
  var n = e.target.name;
  if (n === 'sbc-platform') { applyVideoPreset(); applyAudioPreset(false); }
  if (n === 'sbc-res' || n === 'sbc-fps') applyVideoPreset();
  render();
});
form.addEventListener('input', function (e) {
  if (e.target.id === 'sbc-v') videoSource = 'custom';
  if (e.target.id === 'sbc-a') audioSource = 'custom';
  say('');
  render();
});
root.addEventListener('click', function (e) {
  var t = e.target.closest ? e.target.closest('button') : null;
  if (!t || !root.contains(t)) return;
  if (t.hasAttribute('data-copy')) onCopy();
  else if (t.hasAttribute('data-reset')) onReset();
  else if (t.getAttribute('data-use-preset') === 'v') { applyVideoPreset(); render(); $('#sbc-v').focus(); }
  else if (t.getAttribute('data-use-preset') === 'a') { applyAudioPreset(true); render(); $('#sbc-a').focus(); }
  else if (t.hasAttribute('data-switch')) {
    var k = t.getAttribute('data-switch').split('-');
    setRadio('res', k[0]); setRadio('fps', k[1]);
    applyVideoPreset(); render();
    say('Switched to ' + k[0] + 'p' + k[1] + '. Set the same output resolution and frame rate in OBS (Settings → Video).');
    $('[data-main]').focus();
  }
});

/* Mobile: compact summary while the results panel is off screen; hidden while a number field has focus. */
(function () {
  var bar = $('[data-mini]');
  var panel = $('[data-results]');
  if (!('IntersectionObserver' in window) || !window.matchMedia) return;
  var mq = window.matchMedia('(max-width: 900px)');
  var visible = true, below = false, typing = false;
  function update() { bar.hidden = !(mq.matches && !visible && below && !typing); }
  new IntersectionObserver(function (en) {
    visible = en[0].isIntersecting;
    below = en[0].boundingClientRect.top > 0;
    update();
  }).observe(panel);
  root.addEventListener('focusin', function (e) { if (e.target.type === 'number') { typing = true; update(); } });
  root.addEventListener('focusout', function (e) { if (e.target.type === 'number') { typing = false; update(); } });
  if (mq.addEventListener) mq.addEventListener('change', update);
})();

render();

})(document.querySelector('[data-calculator]'), StreamingBitrateCore);

