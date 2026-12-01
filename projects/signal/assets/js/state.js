/* state.js — прогресс: фрагменты, счётчики, карточки, полосы, журнал.
   Хранится по аккаунту в localStorage. Гостевая запись — отдельный ключ. */
window.SIG = window.SIG || {};

SIG.state = (function () {
  'use strict';

  var PREFIX = 'sig.save.v2.';
  var MAX_FRAGS = 40;
  var MAX_LOG = 80;

  var data = null;
  var listeners = [];
  var saveTimer = null;

  function blank(callsign, role) {
    return {
      v: 2,
      callsign: callsign || null,
      role: role || 'guest',
      created: Date.now(),
      frags: [],
      counters: { total: 0, audio: 0, cams: 0, quiet: 0, mirror: 0, chans: {} },
      cards: {},
      bands: { fm: true, oob: false, sw: false, zero: false },
      flags: { ending: false, hintCarrier: false },
      journal: []
    };
  }

  function key(callsign) { return PREFIX + (callsign ? String(callsign).toLowerCase() : 'guest'); }

  function emit(ev) {
    listeners.forEach(function (fn) {
      try { fn(data, ev); } catch (e) { console.error('[state]', e); }
    });
  }

  function save() {
    try { localStorage.setItem(key(data.callsign), JSON.stringify(data)); } catch (e) { /* quota */ }
  }

  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 700);
  }

  function load(callsign) {
    var raw = null;
    try { raw = localStorage.getItem(key(callsign)); } catch (e) {}
    var d = null;
    if (raw) { try { d = JSON.parse(raw); } catch (e) { d = null; } }
    if (!d || d.v !== 2) d = blank(callsign);
    if (!d.counters) d.counters = blank().counters;
    if (!d.counters.chans) d.counters.chans = {};
    if (!d.cards) d.cards = {};
    if (!d.bands) d.bands = { fm: true, oob: false, sw: false, zero: false };
    if (!d.flags) d.flags = { ending: false, hintCarrier: false };
    if (!Array.isArray(d.frags)) d.frags = [];
    if (!Array.isArray(d.journal)) d.journal = [];
    d.callsign = callsign || null;
    data = d;
    emit('load');
    return data;
  }

  function note(text, hot) {
    if (!data) return;
    data.journal.unshift({ t: Date.now(), text: text, hot: !!hot });
    if (data.journal.length > MAX_LOG) data.journal.length = MAX_LOG;
    saveSoon();
    emit('note');
  }

  function addFragment(frag) {
    if (!data) return null;
    data.frags.unshift(frag);
    if (data.frags.length > MAX_FRAGS) data.frags.length = MAX_FRAGS;
    data.counters.total += 1;
    if (frag.kind === 'AUDIO') data.counters.audio += 1;
    if (frag.channelId) {
      data.counters.chans[frag.channelId] = (data.counters.chans[frag.channelId] || 0) + 1;
    }
    note(frag.label + ' · ' + (frag.channel || 'без несущей') + ' · ' + frag.kind, false);
    saveSoon();
    emit('fragment');
    return frag;
  }

  function tick(name, amount) {
    if (!data) return;
    data.counters[name] = (data.counters[name] || 0) + (amount == null ? 1 : amount);
    saveSoon();
    emit('tick');
  }

  function setRole(role) {
    if (!data) return;
    data.role = role || 'guest';
    saveSoon();
    emit('role');
  }

  function setBand(name, on) {
    if (!data || !data.bands) return;
    data.bands[name] = !!on;
    saveSoon();
    emit('band');
  }

  function unlockCard(id, layer) {
    if (!data) return;
    if (!data.cards[id]) data.cards[id] = { base: data.counters.total, layer: layer || 0 };
    else data.cards[id].layer = Math.max(data.cards[id].layer, layer || 0);
    saveSoon();
    emit('unlock');
  }

  function clearFrags() {
    if (!data) return;
    data.frags = [];
    saveSoon();
    emit('fragment');
  }

  function reset() {
    var cs = data ? data.callsign : null;
    var role = data ? data.role : 'guest';
    data = blank(cs, role);
    save();
    emit('reset');
  }

  function init() {
    if (!data) load(null);
  }

  return {
    init: init,
    load: load,
    get: function () { return data; },
    save: save,
    saveSoon: saveSoon,
    note: note,
    addFragment: addFragment,
    tick: tick,
    setRole: setRole,
    setBand: setBand,
    unlockCard: unlockCard,
    clearFrags: clearFrags,
    reset: reset,
    on: function (fn) { listeners.push(fn); },
    emit: emit
  };
})();
