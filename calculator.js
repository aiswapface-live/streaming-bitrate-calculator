/* Streaming bitrate calculator. Runs only in the browser: no requests, no storage, no tracking. */
var CHECKED = '2026-12-30';

/* H.264 rows only, checked on CHECKED.
   Twitch Broadcasting Guidelines: one recommended bitrate per row (NVENC and x264 tables match); treated as guidance, not limits.
   AAC: 96 kbps recommended for maximum compatibility, 160 kbps stated maximum (enforced as an input error).
   YouTube "Choose live encoder settings": H.264 minimum and recommended per row. Stereo AAC 128 kbps recommended. */
var PRESETS = {
  twitch: {
    name: 'Twitch',
    rows: { '1080-60': { rec: 6000 }, '1080-30': { rec: 4500 }, '720-60': { rec: 4500 }, '720-30': { rec: 3000 } },
    audio: 160, audioMax: 160,
    audioNote: 'Twitch recommends 96 kbps for maximum compatibility and states 160 kbps as the AAC maximum. The tool defaults to 160 so the upload estimate stays on the safe side.'
  },
  youtube: {
    name: 'YouTube Live',
    rows: {
      '1080-60': { min: 6000, rec: 17000 }, '1080-30': { min: 5000, rec: 14000 },
      '720-60': { min: 3000, rec: 8000 }, '720-30': { min: 3000, rec: 8000 }
    },
    audio: 128, audioMax: null,
    audioNote: 'YouTube recommends 128 kbps for stereo AAC.'
  }
};
var ORDER = ['1080-60', '1080-30', '720-60', '720-30'];
var FLOOR_KBPS = 500; /* tool planning floor for Twitch and Custom; an assumption, not a platform rule */
var DEFAULTS = { platform: 'twitch', res: '1080', fps: '60', v: '6000', a: '160', u: '', e: '0', r: '25', o: '5' };

function ceil2(x) { return Math.ceil(x * 100 - 1e-9) / 100; }
function floor50(x) { return Math.floor(x / 50 + 1e-9) * 50; }
/* One formula set for everything. */
function plan(i, V) {
  var P = (V + i.A) / 1000;          /* audio + video, Mbps */
  var W = P * (1 + i.O);             /* stream upload incl. overhead */
  var total = W + i.E;               /* E is already an actual rate: no overhead added */
  return { V: V, P: P, W: W, total: total, need: total / (1 - i.R), gbStream: W * 0.45, gbTotal: total * 0.45 };
}

function decide(i) {
  var p = PRESETS[i.platform];
  var key = i.res + '-' + i.fps;
  var row = p ? p.rows[key] : null;
  var out = { target: plan(i, i.V), row: row, key: key, alts: [], unverified: false };
  var minHere = row && row.min != null ? row.min : FLOOR_KBPS;  /* YouTube row minimum, otherwise the tool floor */
  out.minHere = minHere;
  if (i.U != null) {
    out.usable = i.U * (1 - i.R) - i.E;
    out.budget = out.usable > 0 ? Math.max(0, out.usable * 1000 / (1 + i.O) - i.A) : 0;
    out.short = out.target.need - i.U;
  }
  if (i.V < minHere) {
    /* the target itself is below the minimum that applies here */
    out.rec = null;
    if (row && row.min != null) {
      ORDER.forEach(function (k) {
        if (k === key) return;
        var m = p.rows[k].min;
        if (i.U == null ? m <= i.V : floor50(out.budget) >= m) out.alts.push({ key: k, row: p.rows[k] });
      });
      out.unverified = i.U == null && out.alts.length > 0;
      if (i.U != null && !out.alts.length && floor50(out.budget) < minHere) { out.state = 'none'; return out; }
    }
    out.state = 'targetlow';
    return out;
  }
  if (i.U == null) { out.state = 'unchecked'; out.rec = i.V; return out; }
  if (out.budget >= i.V - 1e-9) { out.state = 'fit'; out.rec = i.V; return out; }
  var cand = floor50(Math.min(out.budget, i.V));
  /* other rows of the same platform the budget can serve */
  if (p) ORDER.forEach(function (k) {
    if (k === key) return;
    var rr = p.rows[k];
    var lo = rr.min != null ? rr.min : rr.rec;  /* YouTube: its minimum; Twitch: its guideline value */
    if (floor50(out.budget) >= lo) out.alts.push({ key: k, row: rr });
  });
  if (cand >= minHere) { out.state = 'adjusted'; out.rec = cand; return out; }
  out.rec = null;
  out.state = out.alts.length ? 'switch' : 'none';
  return out;
}


var StreamingBitrateCore = { PRESETS: PRESETS, ORDER: ORDER, DEFAULTS: DEFAULTS, CHECKED: CHECKED, FLOOR_KBPS: FLOOR_KBPS, plan: plan, decide: decide, ceil2: ceil2, floor50: floor50 };
if (typeof module !== 'undefined' && module.exports) module.exports = StreamingBitrateCore;

