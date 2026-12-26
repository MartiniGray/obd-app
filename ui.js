/*
 * OBD 2.0 — UI controller (redesign)
 * Wires the unchanged engine modules (window.E46.*) to the new interface.
 * Engines: DB, Garage, GForce, Audio, Core, Telemetry, Diagnostics, Trips, DemoSim.
 */
(function (window, document) {
  'use strict';

  // -------------------------------------------------------------------------
  // Storage (same keys as the original app, so settings carry over)
  // -------------------------------------------------------------------------
  var KEY_THEME = 'e46_m47n_theme_v2';
  var KEY_PALETTES = 'e46_m47n_custom_palettes_v1';
  var KEY_ISLAND = 'e46_m47n_island_mode_v1';
  var KEY_DIALS = 'e46_m47n_analog_cfg_v1';
  var DEFAULT_DIAL_SLOTS = ['rpm', 'speed', 'boostBar', 'coolantC', 'kw', 'voltageV'];

  var THEMES = [
    { id: 'oem-night', name: 'Noc', note: 'Tmavá, oranžové zvýraznění', sw: ['#0D0E0F', '#16171A', '#FF8A1F'], meta: '#0D0E0F' },
    { id: 'daylight-track', name: 'Den', note: 'Světlá, čitelná na přímém slunci', sw: ['#EFEEEA', '#FFFFFF', '#C24E00'], meta: '#EFEEEA' },
    { id: 'yellow-track', name: 'Okruh (Žluto-šedá)', note: 'Původní vysoko-kontrastní šedo-žlutá', sw: ['#050505', '#222222', '#FFD600'], meta: '#050505' },
    { id: 'stealth-cruiser', name: 'Klidná jízda', note: 'Tlumená modrá, bez signalizace řazení', sw: ['#0A0D11', '#12171E', '#6CB4EE'], meta: '#0A0D11' }
  ];
  var STYLE_LABELS = { analog: 'Kruhový', 'half-gauge': 'Půlkruh', digital: 'Číslo', bar: 'LED pruh', sparkline: 'Graf 15 s' };
  var SIZE_LABELS = { '1x1': 'Malý', '2x1': 'Široký', '2x2': 'Velký' };

  function read(key, fallback) { try { var v = localStorage.getItem(key); return v === null ? fallback : v; } catch (_) { return fallback; } }
  function write(key, val) { try { localStorage.setItem(key, val); } catch (_) {} }
  function readJSON(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (_) { return fallback; } }

  function hex(v, fb) { var s = String(v || '').trim(); return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fb; }
  function contrastText(h) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || '');
    if (!m) return '#0D0E0F';
    var lum = 0.2126 * parseInt(m[1], 16) / 255 + 0.7152 * parseInt(m[2], 16) / 255 + 0.0722 * parseInt(m[3], 16) / 255;
    return lum > 0.52 ? '#0D0E0F' : '#FFFFFF';
  }
  function cleanPalette(p, i) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || typeof p.name !== 'string') return null;
    return {
      id: p.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'pal_' + i,
      name: p.name.trim().slice(0, 24) || 'Vlastní barvy',
      bgMain: hex(p.bgMain, '#0D0E0F'), bgPanel: hex(p.bgPanel, '#16171A'),
      accentPrimary: hex(p.accentPrimary, '#FF8A1F'), textMain: hex(p.textMain, '#ECEBE7'),
      alarmColor: hex(p.alarmColor, '#F0503C')
    };
  }
  function loadPalettes() {
    var raw = readJSON(KEY_PALETTES, []);
    if (!Array.isArray(raw)) return [];
    var seen = {}, out = [];
    raw.forEach(function (p, i) { var c = cleanPalette(p, i); if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); } });
    return out;
  }
  function loadDialCfg() {
    var p = readJSON(KEY_DIALS, null);
    var cfg = { mode: 'modular', count: 6, slots: DEFAULT_DIAL_SLOTS.slice() };
    if (!p || typeof p !== 'object') return cfg;
    cfg.mode = p.mode === 'analog' ? 'analog' : 'modular';
    cfg.count = [3, 4, 6].indexOf(Number(p.count)) !== -1 ? Number(p.count) : 6;
    var cat = E().Telemetry ? E().Telemetry.PID_CATALOG : null;
    for (var i = 0; i < 6; i++) {
      var s = Array.isArray(p.slots) && typeof p.slots[i] === 'string' ? p.slots[i] : '';
      cfg.slots[i] = s && (!cat || cat[s]) ? s : DEFAULT_DIAL_SLOTS[i];
    }
    return cfg;
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------
  function E() { return window.E46 || {}; }
  function $(id) { return document.getElementById(id); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fx(v, d) { var n = Number(v); return Number.isFinite(n) ? n.toFixed(d) : '--'; }
  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }
  function fmtMM(pk, d) {
    if (!pk || pk.min == null || pk.max == null) return '–';
    return fx(pk.min, d) + ' – ' + fx(pk.max, d);
  }
  function fmtS(v) { return v == null ? '–' : Number(v).toFixed(2) + ' s'; }
  function fmtDur(sec) { var m = Math.floor(sec / 60), s = sec % 60; return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); }
  function fmtDate(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' }) + ' ' + d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  // UI screen -> engine poll profile (ble-core's VALID_TABS)
  var CORE_TAB = { gauges: 'cockpit', data: 'alldata', perf: 'drag', trips: 'alldata', car: 'diagnostics' };

  var state = {
    screen: 'gauges',
    themeSel: read(KEY_THEME, 'oem-night'),
    appliedTheme: 'oem-night',
    palettes: loadPalettes(),
    island: read(KEY_ISLAND, 'auto') === 'extra' ? 'extra' : 'auto',
    dials: null,
    dialsKey: '',
    swapSlot: null,
    editing: { cockpit: false, telemetry: false },
    widgetSig: { cockpit: '', telemetry: '' },
    draft: null,
    palEdit: { id: null, backup: null, saved: false, preview: false },
    simMode: 'auto',
    tempTest: 'normal',
    leakTest: false,
    prevShiftFlash: false,
    lastBeep: 0,
    dtcCount: 0,
    loadDtc: { highSince: null, lastCheckAt: 0, inFlight: false, lastCodesKey: '' },
    showPeaks: true,
    prevThermalAura: null,
    warmedTimer: null,
    last: null,
    safety: null,
    trip: { id: null, data: null, tile: 'dark', metric: 'speed' },
    countdown: { active: false, step: 0, timers: [] }
  };

  function cap() {
    var G = E().Garage;
    if (G && G.getCapabilities) return G.getCapabilities();
    return {
      hasRpm: true, hasSpeed: true, hasCoolant: true, hasMap: true, hasMaf: true, hasVoltage: true,
      hasTurbo: true, hasPower: true, hasFuel: true, hasGear: true, fuelType: 'diesel',
      vehicle: { id: 'preset_bmw_e46', name: 'BMW E46 318d', subtitle: 'M47N · DDE 5.0', rpmMax: 5200, shiftRpm: 4450 }
    };
  }
  function pidOk(pid) { var G = E().Garage; return G && G.isPidAvailable ? G.isPidAvailable(pid) : true; }
  function limits() { var D = E().Diagnostics; return D ? D.getLimits() : { shiftRpm: 4450, coldTempMax: 75 }; }
  function catalog() { var T = E().Telemetry; return T && T.PID_CATALOG ? T.PID_CATALOG : {}; }

  // -------------------------------------------------------------------------
  // Theme & palettes
  // -------------------------------------------------------------------------
  var CORE_VARS = ['--bg-main', '--bg-panel', '--accent-primary', '--text-main', '--alarm-color', '--accent-contrast', '--warn'];
  function clearPaletteVars() { CORE_VARS.forEach(function (p) { document.documentElement.style.removeProperty(p); }); }
  function setPaletteVars(p) {
    var s = document.documentElement.style;
    s.setProperty('--bg-main', p.bgMain);
    s.setProperty('--bg-panel', p.bgPanel);
    s.setProperty('--accent-primary', p.accentPrimary);
    s.setProperty('--text-main', p.textMain);
    s.setProperty('--alarm-color', p.alarmColor);
    s.setProperty('--accent-contrast', contrastText(p.accentPrimary));
  }
  function findPalette(id) { for (var i = 0; i < state.palettes.length; i++) if (state.palettes[i].id === id) return state.palettes[i]; return null; }

  function applyTheme() {
    if (state.palEdit.preview) return;
    var html = document.documentElement;
    var meta = document.querySelector('meta[name="theme-color"]');
    var sel = state.themeSel;
    if (sel.indexOf('custom:') === 0) {
      var pal = findPalette(sel.slice(7));
      if (pal) {
        html.setAttribute('data-theme', 'custom');
        setPaletteVars(pal);
        state.appliedTheme = sel;
        meta.setAttribute('content', pal.bgMain);
        renderThemeList();
        return;
      }
      sel = state.themeSel = 'oem-night';
      write(KEY_THEME, sel);
    }
    var th = THEMES.filter(function (t) { return t.id === sel; })[0] || THEMES[0];
    clearPaletteVars();
    html.setAttribute('data-theme', th.id);
    state.appliedTheme = th.id;
    meta.setAttribute('content', th.meta);
    renderThemeList();
  }

  function renderThemeList() {
    var list = $('theme-list');
    if (!list) return;
    var html = THEMES.map(function (t) {
      return '<label class="theme-opt"><input type="radio" name="theme" value="' + t.id + '"' + (state.themeSel === t.id ? ' checked' : '') + '>' +
        '<span class="sw">' + t.sw.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</span>' +
        '<span><b>' + esc(t.name) + '</b><small>' + esc(t.note) + '</small></span></label>';
    }).join('');
    html += state.palettes.map(function (p) {
      var key = 'custom:' + p.id;
      return '<label class="theme-opt"><input type="radio" name="theme" value="' + esc(key) + '"' + (state.themeSel === key ? ' checked' : '') + '>' +
        '<span class="sw"><i style="background:' + esc(p.bgMain) + '"></i><i style="background:' + esc(p.bgPanel) + '"></i><i style="background:' + esc(p.accentPrimary) + '"></i></span>' +
        '<span><b>' + esc(p.name) + '</b><small>Vlastní barvy</small></span>' +
        '<button type="button" class="icon-btn" data-pal-edit="' + esc(p.id) + '" aria-label="Upravit barvy ' + esc(p.name) + '"><svg class="ic"><use href="#i-edit"/></svg></button></label>';
    }).join('');
    if (list.innerHTML !== html) list.innerHTML = html;
  }

  function openPalette(id) {
    var p = id ? findPalette(id) : null;
    state.palEdit = { id: p ? p.id : null, backup: state.themeSel, saved: false, preview: true };
    $('dlg-palette-t').textContent = p ? 'Upravit barvy' : 'Vlastní barvy';
    $('btn-pal-delete').hidden = !p;
    $('pal-name').value = p ? p.name : 'Moje barvy';
    $('pal-bg').value = p ? p.bgMain : '#0D0E0F';
    $('pal-panel').value = p ? p.bgPanel : '#16171A';
    $('pal-accent').value = p ? p.accentPrimary : '#FF8A1F';
    $('pal-text').value = p ? p.textMain : '#ECEBE7';
    $('pal-alarm').value = p ? p.alarmColor : '#F0503C';
    previewPalette();
    $('dlg-palette').showModal();
  }
  function paletteDraft() {
    return {
      bgMain: hex($('pal-bg').value, '#0D0E0F'), bgPanel: hex($('pal-panel').value, '#16171A'),
      accentPrimary: hex($('pal-accent').value, '#FF8A1F'), textMain: hex($('pal-text').value, '#ECEBE7'),
      alarmColor: hex($('pal-alarm').value, '#F0503C')
    };
  }
  function previewPalette() {
    document.documentElement.setAttribute('data-theme', 'custom');
    setPaletteVars(paletteDraft());
  }
  function onPaletteClosed() {
    var ed = state.palEdit;
    state.palEdit = { id: null, backup: null, saved: false, preview: false };
    if (!ed.saved && ed.backup) state.themeSel = ed.backup;
    state.dialsKey = '';
    applyTheme();
  }
  function savePalette() {
    var d = paletteDraft();
    d.id = state.palEdit.id || 'pal_' + Date.now().toString(36);
    d.name = ($('pal-name').value.trim() || 'Vlastní barvy').slice(0, 24);
    var i = state.palettes.findIndex(function (p) { return p.id === d.id; });
    if (i >= 0) state.palettes[i] = d; else state.palettes.push(d);
    write(KEY_PALETTES, JSON.stringify(state.palettes));
    state.themeSel = 'custom:' + d.id;
    write(KEY_THEME, state.themeSel);
    state.palEdit.saved = true;
    $('dlg-palette').close();
  }
  function deletePalette() {
    var id = state.palEdit.id;
    if (!id) return;
    state.palettes = state.palettes.filter(function (p) { return p.id !== id; });
    write(KEY_PALETTES, JSON.stringify(state.palettes));
    if (state.palEdit.backup === 'custom:' + id || state.themeSel === 'custom:' + id) {
      state.themeSel = 'oem-night';
      write(KEY_THEME, 'oem-night');
    }
    state.palEdit.saved = true;
    $('dlg-palette').close();
  }

  function applyIsland() {
    document.documentElement.classList.toggle('island-extra', state.island === 'extra');
    $('sw-island').checked = state.island === 'extra';
  }

  function syncViewportMetrics() {
    var vv = window.visualViewport;
    var w = vv ? Math.round(vv.width) : window.innerWidth;
    var h = vv ? Math.round(vv.height) : window.innerHeight;
    if (w > 0 && h > 0) {
      document.documentElement.style.setProperty('--app-w', w + 'px');
      document.documentElement.style.setProperty('--app-h', h + 'px');
      var maxScreen = window.screen ? Math.max(window.screen.width || 0, window.screen.height || 0) : 0;
      var isPhoneLandscape = w > h && h <= 520;
      var alreadyInsetX = isPhoneLandscape && maxScreen > 0 && (maxScreen - w) >= 56;
      document.documentElement.classList.toggle('viewport-inset-x', alreadyInsetX);
    }
  }

  // -------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------
  function go(screen) {
    if (!$('screen-' + screen)) return;
    if (state.screen === 'perf' && screen !== 'perf') cancelCountdown(true);
    state.screen = screen;
    $$('.screen').forEach(function (s) { s.classList.toggle('is-active', s.id === 'screen-' + screen); });
    $$('.tab').forEach(function (t) {
      var on = t.getAttribute('data-screen') === screen;
      t.classList.toggle('is-on', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    var Core = E().Core;
    if (Core && Core.setActiveTab) Core.setActiveTab(CORE_TAB[screen]);
    if (screen === 'gauges') syncGaugeMode();
    if (screen === 'data') syncTiles('telemetry', true);
    if (screen === 'trips') refreshTrips();
    if (screen === 'perf') renderBests();
    if (state.last) renderFrame(state.last, state.safety);
    window.scrollTo(0, 0);
  }

  // -------------------------------------------------------------------------
  // Vehicle capabilities -> UI
  // -------------------------------------------------------------------------
  function syncVehicle() {
    var c = cap(), v = c.vehicle || {};
    var T = E().Telemetry;
    if (T && T.setVehicleProfile) T.setVehicleProfile(v, c);

    setText($('car-name'), v.name || 'Vozidlo');
    setText($('car-sub'), v.subtitle || '');
    var kind = (c.hasTurbo ? 'Turbo' : 'Atmosférický') + ' · ' + (c.fuelType === 'gasoline' ? 'Benzín' : 'Nafta');
    setText($('data-sub'), (v.name || '') + ' · ' + kind);
    setText($('car-kind'), kind);

    // All Data master cards by capability
    var show = {
      rpm: c.hasRpm, speed: c.hasSpeed, coolantC: c.hasCoolant, mafGs: c.hasMaf, voltageV: c.hasVoltage,
      boostBar: c.hasTurbo, targetVsActual: c.hasTurbo, gear: c.hasGear !== false,
      kw: c.hasPower !== false, nm: c.hasPower !== false, fuelL100: c.hasFuel !== false
    };
    Object.keys(show).forEach(function (k) {
      var card = document.querySelector('#alldata-master-grid [data-master="' + k + '"]');
      if (card) card.hidden = !show[k];
    });
    $('grp-turbo').hidden = !c.hasTurbo;
    setText($('ad-gear-unit'), (v.gearRatios ? v.gearRatios.length : 5) + 'M');
    setText($('ad-ecu-unit'), (v.ecu || 'OBD-II').toUpperCase());

    // Turbo-only controls
    $('row-bov').hidden = !c.hasTurbo;
    $('sl-boost').hidden = !c.hasTurbo;
    $('t-bov').hidden = !c.hasTurbo;
    $('t-leak').hidden = !c.hasTurbo;
    $('lim-leak-field').hidden = !c.hasTurbo;
    $('trip-metric-boost').hidden = !c.hasTurbo;

    $('s-rpm').max = String(v.rpmMax || 7500);
    $('sim-car-e46').classList.toggle('is-on', v.id === 'preset_bmw_e46');
    $('sim-car-jimny').classList.toggle('is-on', v.id === 'preset_suzuki_jimny');

    renderGarage(v, c);
    state.dialsKey = '';
    syncTiles('cockpit', true);
    syncTiles('telemetry', true);
    if (state.dials.mode === 'analog') renderDials(state.last, limits(), state.safety);
  }

  function renderGarage(v, c) {
    var G = E().Garage;
    if (!G) return;
    var list = G.getVehicles();
    $('car-select').innerHTML = list.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === v.id ? ' selected' : '') + '>' + esc(x.name + (x.vin ? ' · ' + x.vin.slice(-6) : '')) + '</option>';
    }).join('');
    $('btn-car-delete').hidden = Boolean(v.isPreset) || list.length <= 1;
    if (v.vin && document.activeElement !== $('vin-input')) $('vin-input').value = v.vin;
    if (document.activeElement !== $('car-name-in')) $('car-name-in').value = v.name || '';
    if (document.activeElement !== $('car-fuel')) $('car-fuel').value = v.fuelType || 'diesel';
    if (document.activeElement !== $('car-turbo')) $('car-turbo').value = v.hasTurbo ? '1' : '0';
    if (document.activeElement !== $('car-disp')) $('car-disp').value = v.displacementL || 2.0;
    if (document.activeElement !== $('car-rpmmax')) $('car-rpmmax').value = v.rpmMax || 5200;
    if (document.activeElement !== $('car-shift')) $('car-shift').value = v.shiftRpm || 4450;
    var caps = [['Otáčky', c.hasRpm], ['Rychlost', c.hasSpeed], ['Chladivo', c.hasCoolant], ['Tlak sání', c.hasMap],
      ['Turbo', c.hasTurbo], ['MAF', c.hasMaf], ['Napětí', c.hasVoltage], ['G-senzor', true]];
    $('caps').innerHTML = caps.map(function (x) { return '<span class="cap' + (x[1] ? '' : ' off') + '">' + x[0] + '</span>'; }).join('');
  }

  // -------------------------------------------------------------------------
  // Gauge tiles (engine widgets)
  // -------------------------------------------------------------------------
  function widgetValue(en, pid) {
    if (!en) return null;
    if (pid === 'kw') return en.power ? en.power.kw : 0;
    if (pid === 'nm') return en.power ? en.power.nm : 0;
    if (pid === 'fuelL100') return en.power ? en.power.fuelL100 : 0;
    if (pid === 'gForce') return en.gForce !== undefined ? en.gForce : 0;
    return en[pid];
  }
  function widgetWarn(w, val) {
    var m = catalog()[w.pid];
    if (!m || val == null) return false;
    var n = w.pid === 'gear' ? (val === 'N' ? 0 : Number(val)) : Number(val);
    if (!Number.isFinite(n)) return false;
    var thr = Number.isFinite(Number(w.warnThreshold)) && w.warnThreshold !== '' && w.warnThreshold !== null ? Number(w.warnThreshold) : m.defaultWarn;
    return m.warnDirection === 'low' ? n <= thr : n >= thr;
  }
  function gridFor(scr) { return scr === 'telemetry' ? $('tiles-data') : $('tiles-gauges'); }
  function visibleWidgets(scr) { var T = E().Telemetry; return T ? (T.getWidgets(scr) || []).filter(function (w) { return pidOk(w.pid); }) : []; }

  function syncActivePids() {
    var Core = E().Core;
    if (!Core || !Core.setActivePids) return;
    if (state.dials.mode === 'analog') Core.setActivePids(['gear'].concat(dialSlots()));
    else Core.setActivePids(visibleWidgets('cockpit').map(function (w) { return w.pid; }));
  }

  function syncTiles(scr, force) {
    var grid = gridFor(scr);
    if (!grid || !E().Telemetry) return;
    var editing = state.editing[scr];
    grid.classList.toggle('is-editing', editing);
    if (scr === 'cockpit') {
      $('editbar-gauges').hidden = !editing;
      $('btn-edit-gauges').hidden = editing;
    } else {
      $('editbar-data').hidden = !editing;
      $('btn-edit-data').hidden = editing;
    }
    var ws = visibleWidgets(scr);
    var sig = ws.map(function (w) { return [w.id, w.pid, w.style, w.size, w.warnThreshold, w.title].join('|'); }).join(';') + '|' + editing;
    if (!force && state.widgetSig[scr] === sig) return;
    state.widgetSig[scr] = sig;
    if (scr === 'cockpit') syncActivePids();

    if (!ws.length) {
      grid.innerHTML = '<p class="empty" style="grid-column:1/-1">Zatím tu nic není. Klepněte na „Upravit“ a přidejte budík.</p>';
      return;
    }
    grid.innerHTML = ws.map(function (w, i) {
      var size = w.size === '2x1' || w.size === '2x2' ? w.size : '1x1';
      return '<article class="tile size-' + size + '" data-widget-id="' + esc(w.id) + '" data-pid="' + esc(w.pid) + '">' +
        '<div class="tile-head"><span class="tile-title">' + esc(w.title || (catalog()[w.pid] || {}).label || w.pid) + '</span>' +
        '<span class="tile-flag" data-size="' + SIZE_LABELS[size] + '"></span></div>' +
        '<div class="tile-body"></div>' +
        '<div class="tile-tools">' +
          '<button type="button" data-act="edit" aria-label="Upravit budík"><svg class="ic"><use href="#i-edit"/></svg></button>' +
          '<button type="button" data-act="size" aria-label="Změnit velikost"><svg class="ic"><use href="#i-resize"/></svg></button>' +
          '<button type="button" data-act="left" aria-label="Posunout dopředu"' + (i === 0 ? ' disabled' : '') + '><svg class="ic"><use href="#i-left"/></svg></button>' +
          '<button type="button" data-act="right" aria-label="Posunout dozadu"' + (i === ws.length - 1 ? ' disabled' : '') + '><svg class="ic"><use href="#i-right"/></svg></button>' +
          '<button type="button" data-act="delete" aria-label="Odebrat budík"><svg class="ic"><use href="#i-trash"/></svg></button>' +
        '</div></article>';
    }).join('');
    updateTiles(scr, state.last, state.safety);
  }

  function updateTiles(scr, en, safety) {
    var T = E().Telemetry, grid = gridFor(scr);
    if (!T || !grid) return;
    var peaks = T.getPeaks ? T.getPeaks() : {};
    var aura = safety ? safety.thermalAura : '';
    var editing = state.editing[scr];
    visibleWidgets(scr).forEach(function (w) {
      var tile = grid.querySelector('[data-widget-id="' + CSS.escape(w.id) + '"]');
      if (!tile) return;
      var val = widgetValue(en, w.pid);
      var warn = widgetWarn(w, val);
      tile.classList.toggle('is-warn', warn);
      var flag = tile.querySelector('.tile-flag');
      if (w.pid === 'coolantC' && aura) {
        tile.setAttribute('data-thermal', aura);
        setText(flag, editing ? '' : (aura === 'cold' ? 'Studený' : aura === 'overheat' ? 'Přehřátí' : 'OK'));
      } else {
        tile.removeAttribute('data-thermal');
        setText(flag, '');
      }
      if (T.patchWidgetBodyDOM) {
        T.patchWidgetBodyDOM(tile.querySelector('.tile-body'), w, val, w.style === 'sparkline' ? T.getSparklineData(w.pid, 15) : null, warn,
          { peak: peaks[w.pid], thermalAura: w.pid === 'coolantC' ? aura : '' });
      }
    });
  }

  function onTileAction(scr, ev) {
    var b = ev.target.closest('[data-act]');
    if (!b) return;
    var tile = b.closest('[data-widget-id]'), T = E().Telemetry;
    if (!tile || !T) return;
    var id = tile.getAttribute('data-widget-id'), act = b.getAttribute('data-act');
    if (act === 'edit') return openWidget(scr, id);
    if (act === 'size') T.toggleWidgetSize(scr, id);
    else if (act === 'left') T.moveWidget(scr, id, -1);
    else if (act === 'right') T.moveWidget(scr, id, 1);
    else if (act === 'delete') T.removeWidget(scr, id);
    syncTiles(scr, true);
  }

  function setEditing(scr, on) {
    state.editing[scr] = on;
    syncTiles(scr, true);
  }

  // Add / edit gauge sheet
  function openWidget(scr, id) {
    var T = E().Telemetry;
    if (!T) return;
    var existing = id ? (T.getWidgets(scr) || []).filter(function (w) { return w.id === id; })[0] : null;
    var pid = existing ? existing.pid : (pidOk('gForce') ? 'gForce' : 'rpm');
    var m = catalog()[pid] || catalog().rpm;
    state.draft = {
      scr: scr, id: existing ? existing.id : null, pid: m.id,
      style: existing ? existing.style : 'digital',
      size: existing && (existing.size === '2x1' || existing.size === '2x2') ? existing.size : '1x1',
      warn: existing && Number.isFinite(Number(existing.warnThreshold)) ? Number(existing.warnThreshold) : m.defaultWarn,
      title: existing ? existing.title || '' : ''
    };
    $('dlg-widget-t').textContent = existing ? 'Upravit budík' : 'Nový budík';
    $('btn-w-save').textContent = existing ? 'Uložit' : 'Přidat budík';
    renderWidgetSheet();
    $('dlg-widget').showModal();
  }
  function renderWidgetSheet() {
    var d = state.draft, cat = catalog(), T = E().Telemetry;
    $('w-pids').innerHTML = Object.keys(cat).filter(pidOk).map(function (k) {
      var m = cat[k];
      return '<button type="button" class="pick' + (d.pid === k ? ' is-on' : '') + '" data-pid="' + esc(k) + '"><b>' + esc(m.label) + '</b><small>' + esc(m.unit || m.shortLabel) + '</small></button>';
    }).join('');
    $('w-styles').innerHTML = (T.WIDGET_STYLES || Object.keys(STYLE_LABELS)).map(function (s) {
      return '<button type="button" class="seg-btn' + (d.style === s ? ' is-on' : '') + '" data-style="' + esc(s) + '">' + esc(STYLE_LABELS[s] || s) + '</button>';
    }).join('');
    $$('#w-sizes [data-size]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-size') === d.size); });
    var m = cat[d.pid];
    $('w-warn').value = d.warn;
    $('w-warn-unit').textContent = m && m.unit ? '(' + m.unit + ')' : '';
    $('w-title').value = d.title;
    $('w-title').placeholder = m ? m.label : '';
  }
  function saveWidget() {
    var T = E().Telemetry, d = state.draft, m = catalog()[d.pid];
    var warn = Number($('w-warn').value);
    var payload = {
      pid: d.pid, style: d.style, size: d.size,
      warnThreshold: $('w-warn').value.trim() !== '' && Number.isFinite(warn) ? warn : (m ? m.defaultWarn : 0),
      title: $('w-title').value.trim() || (m ? m.label : d.pid)
    };
    if (d.id) T.updateWidget(d.scr, d.id, payload); else T.addWidget(d.scr, payload);
    $('dlg-widget').close();
    syncTiles(d.scr, true);
  }

  // -------------------------------------------------------------------------
  // Analog dials
  // -------------------------------------------------------------------------
  function dialSlots() {
    var pool = ['rpm', 'speed', 'coolantC', 'kw', 'nm', 'voltageV', 'fuelL100', 'gear'];
    return state.dials.slots.slice(0, state.dials.count).map(function (p) {
      if (pidOk(p)) return p;
      for (var i = 0; i < pool.length; i++) if (pidOk(pool[i])) return pool[i];
      return 'rpm';
    });
  }
  function buildDials() {
    var slots = dialSlots(), c = cap();
    var key = state.dials.count + ':' + slots.join(',') + ':' + (c.vehicle ? c.vehicle.rpmMax : '') + ':' + state.appliedTheme;
    var grid = $('dials');
    if (state.dialsKey === key && grid.children.length === state.dials.count) return;
    state.dialsKey = key;
    grid.setAttribute('data-count', String(state.dials.count));
    var m = catalog();
    grid.innerHTML = slots.map(function (p, i) {
      return '<button type="button" class="dial" data-slot="' + i + '" data-pid="' + esc(p) + '" aria-label="' + esc((m[p] || {}).label || p) + ' – změnit veličinu"></button>';
    }).join('');
  }
  function dialWarn(pid, val, lim) {
    var m = catalog()[pid];
    if (!m || val == null || !Number.isFinite(Number(val))) return { thr: m ? m.defaultWarn : undefined, warn: false, text: '' };
    var thr = m.defaultWarn, text = m.warnDirection === 'low' ? 'NÍZKO' : 'LIMIT';
    if (pid === 'rpm' && lim && Number.isFinite(Number(lim.shiftRpm))) { thr = Number(lim.shiftRpm); text = 'ŘAĎTE'; }
    else if (pid === 'coolantC' && lim && Number.isFinite(Number(lim.overheatTemp))) { thr = Number(lim.overheatTemp); text = 'PŘEHŘÁTÍ'; }
    else if (pid === 'boostBar') text = 'VYSOKÝ TLAK';
    var n = Number(val);
    return { thr: thr, warn: m.warnDirection === 'low' ? n <= thr : n >= thr, text: text };
  }
  function renderDials(en, lim, safety) {
    var T = E().Telemetry;
    if (!T) return;
    buildDials();
    var slots = dialSlots(), aura = safety ? safety.thermalAura : '';
    slots.forEach(function (pid, i) {
      var el = $('dials').querySelector('[data-slot="' + i + '"]');
      if (!el) return;
      var val = widgetValue(en, pid);
      var w = pid === 'gear' ? { thr: 7, warn: false, text: '' } : dialWarn(pid, val, lim);
      el.classList.toggle('is-warn', w.warn);
      if (pid === 'coolantC' && aura) el.setAttribute('data-thermal', aura);
      else el.removeAttribute('data-thermal');
      if (T.patchAnalogDialDOM) {
        T.patchAnalogDialDOM(el, pid, val, w.warn, { compact: state.dials.count >= 6, warnThreshold: w.thr, warnText: w.text, thermalAura: pid === 'coolantC' ? aura : '' });
      }
    });
  }
  function syncGaugeMode() {
    var analog = state.dials.mode === 'analog';
    $('view-tiles').classList.toggle('is-on', !analog);
    $('view-tiles').setAttribute('aria-selected', String(!analog));
    $('view-dials').classList.toggle('is-on', analog);
    $('view-dials').setAttribute('aria-selected', String(analog));
    $('tiles-actions').hidden = analog;
    $('dials-actions').hidden = !analog;
    $('tiles-gauges').hidden = analog;
    $('dials').hidden = !analog;
    $('dials-hint').hidden = !analog;
    if (analog && state.editing.cockpit) setEditing('cockpit', false);
    $('editbar-gauges').hidden = analog || !state.editing.cockpit;
    $$('[data-dial-count]').forEach(function (b) { b.classList.toggle('is-on', Number(b.getAttribute('data-dial-count')) === state.dials.count); });
    if (analog) renderDials(state.last, limits(), state.safety);
    else syncTiles('cockpit', true);
    syncActivePids();
  }
  function saveDials() { write(KEY_DIALS, JSON.stringify(state.dials)); }

  function openPidSwap(slot) {
    state.swapSlot = slot;
    var cur = state.dials.slots[slot], cat = catalog();
    $('pid-swap').innerHTML = Object.keys(cat).filter(pidOk).map(function (k) {
      return '<button type="button" class="pick' + (k === cur ? ' is-on' : '') + '" data-pid="' + esc(k) + '"><b>' + esc(cat[k].label) + '</b><small>' + esc(cat[k].unit || cat[k].shortLabel) + '</small></button>';
    }).join('');
    $('dlg-pid').showModal();
  }

  // -------------------------------------------------------------------------
  // Drag race (Classic Semaphore + Split Cards)
  // -------------------------------------------------------------------------
  function lights(on) {
    $$('#lights .sema-lamp').forEach(function (l, i) { l.classList.toggle('is-on', on.indexOf(i) !== -1); });
  }
  function dragState(text, cls) {
    var el = $('drag-state');
    setText(el, text);
    el.className = 'semaphore-banner' + (cls ? ' ' + cls : '');
  }
  function clearTimers() { state.countdown.timers.forEach(clearTimeout); state.countdown.timers = []; }
  function cancelCountdown(reset) {
    clearTimers();
    state.countdown.active = false;
    state.countdown.step = 0;
    var en = E();
    if (reset && en.Core && en.Core.stopDemoLaunch) en.Core.stopDemoLaunch();
    if (reset && en.Telemetry) { var s = en.Telemetry.resetDragRace(); if (state.last) state.last.drag = s; }
    lights([]);
    dragState('READY / STAGE');
    var b = $('btn-drag-start');
    b.disabled = false; b.classList.remove('is-armed', 'is-running'); b.textContent = 'START ODPOČTU (3-2-1-GO)';
  }
  function startCountdown() {
    var en = E();
    if (!en.Telemetry || state.countdown.active) return;
    if (en.Audio && en.Audio.unlock) en.Audio.unlock();
    clearTimers();
    var s = en.Telemetry.resetDragRace();
    if (state.last) state.last.drag = s;
    state.countdown.active = true;
    var b = $('btn-drag-start');
    b.disabled = true; b.classList.remove('is-armed', 'is-running');
    var steps = [[3, [0, 1]], [2, [0, 1, 2]], [1, [0, 1, 2, 3]]];
    steps.forEach(function (st, i) {
      state.countdown.timers.push(setTimeout(function () {
        if (!state.countdown.active) return;
        state.countdown.step = st[0];
        lights(st[1]);
        dragState('ODPOČET: ' + st[0], 'is-countdown');
        b.textContent = String(st[0]) + '…';
        if (en.Audio) en.Audio.playCountdownBeep(false);
      }, i * 1000));
    });
    state.countdown.timers.push(setTimeout(function () {
      if (!state.countdown.active) return;
      state.countdown.active = false;
      state.countdown.step = 4;
      if (en.Audio) en.Audio.playCountdownBeep(true);
      var armed = en.Telemetry.armDragRace();
      if (en.Core && en.Core.isDemoMode && en.Core.isDemoMode() && state.simMode === 'auto') en.Core.startDemoLaunch();
      if (state.last) { state.last.drag = armed; renderFrame(state.last, state.safety); }
      else { lights([4]); dragState('GO! ROZJEZĎTE SE', 'is-go'); }
    }, 3000));
  }
  function renderBests() {
    var T = E().Telemetry;
    if (!T) return;
    var b = T.getDragBests ? T.getDragBests() || {} : {};
    setText($('best-50'), fmtS(b.t0_50));
    setText($('best-100-card'), fmtS(b.t0_100));
    setText($('best-q'), fmtS(b.tQuarter));
    setText($('best-trap'), b.trapSpeedKmh == null ? '–' : Math.round(b.trapSpeedKmh) + ' km/h');
  }
  function renderDrag(en) {
    var d = en.drag || { state: 'idle', elapsedMs: 0, distanceM: 0 };
    var st = d.state || 'idle', b = $('btn-drag-start');
    var spd = Math.round(en.speed || 0);
    if (!state.countdown.active) {
      b.classList.remove('is-armed', 'is-running');
      if (st === 'armed') {
        lights(state.countdown.step === 4 ? [4] : [2, 3]);
        dragState('ARMED · ROZJEĎTE SE', 'is-go');
        b.classList.add('is-armed'); b.disabled = false; b.textContent = 'ČEKÁM NA ROZJEZD';
      } else if (st === 'running') {
        lights([4]);
        dragState('MĚŘÍM BĚH', 'is-go');
        b.classList.add('is-running'); b.disabled = true; b.textContent = 'MĚŘÍM…';
      } else if (st === 'finished') {
        lights([4]);
        dragState('CÍL · DOKONČENO', 'is-go');
        b.disabled = false; b.textContent = 'MĚŘIT ZNOVU (3-2-1-GO)';
      } else {
        lights([]);
        dragState('READY / STAGE');
        b.disabled = false; b.textContent = 'START ODPOČTU (3-2-1-GO)';
      }
    }
    var secStr = (Number(d.elapsedMs || 0) / 1000).toFixed(2).padStart(5, '0');
    $('drag-timer').firstChild.nodeValue = secStr;
    setText($('drag-subline'), st.toUpperCase() + ' (' + spd + ' km/h) · ' + Number(d.distanceM || 0).toFixed(1) + ' m');
    $('drag-speed').innerHTML = spd + ' <small>km/h</small>';
    setText($('drag-rpm'), String(Math.round(en.rpm || 0)));
    [['50', d.t0_50], ['100', d.t0_100], ['q', d.tQuarter]].forEach(function (x) {
      setText($('cur-' + x[0]), fmtS(x[1]));
      $('sp-' + x[0]).classList.toggle('is-captured', x[1] != null);
    });
    renderBests();
  }

  // -------------------------------------------------------------------------
  // Data screen (Classic All Data Master Card Grid)
  // -------------------------------------------------------------------------
  function fmtPeakLine(pk, dec) {
    if (!pk || pk.min == null || pk.max == null) return 'MIN -- · MAX --';
    return 'MIN ' + fx(pk.min, dec) + ' · MAX ' + fx(pk.max, dec);
  }

  function renderData(en, safety) {
    var T = E().Telemetry, c = cap();
    var pk = T && T.getPeaks ? T.getPeaks() : {};
    var p = en.power || {};
    var bl = safety && safety.boostLeak ? safety.boostLeak : { expectedBar: 0, deficitBar: 0, state: 'OK', message: '', hints: [] };
    var lag = en.turboLag || {};
    var aura = safety && safety.thermalAura ? safety.thermalAura : 'ready';

    setText($('ad-rpm'), String(Math.round(en.rpm || 0)));
    setText($('ad-peak-rpm'), fmtPeakLine(pk.rpm, 0));

    setText($('ad-speed'), String(Math.round(en.speed || 0)));
    setText($('ad-peak-speed'), fmtPeakLine(pk.speed, 0));

    setText($('ad-coolant'), String(Math.round(Number(en.coolantC || 0))));
    setText($('ad-peak-coolant'), fmtPeakLine(pk.coolantC, 0));
    var coolCard = document.querySelector('#alldata-master-grid [data-master="coolantC"]');
    if (coolCard) {
      coolCard.setAttribute('data-thermal', aura);
      coolCard.classList.toggle('is-warn', Boolean(safety && safety.thermalState === 'OVERHEAT_CRIT'));
    }

    setText($('ad-maf'), fx(en.mafGs || 0, 1));
    setText($('ad-peak-maf'), fmtPeakLine(pk.mafGs, 1));

    setText($('ad-voltage'), fx(en.voltageV, 1));
    setText($('ad-peak-voltage'), fmtPeakLine(pk.voltageV, 1));

    setText($('ad-power'), Math.round(p.kw || 0) + ' kW / ' + Math.round(p.hp || 0) + ' HP');
    setText($('ad-peak-kw'), fmtPeakLine(pk.kw, 0));

    setText($('ad-nm'), String(Math.round(p.nm || 0)));
    setText($('ad-peak-nm'), fmtPeakLine(pk.nm, 0));

    setText($('ad-gear'), String(en.gear || 'N'));
    setText($('ad-peak-gear'), pk.gear && pk.gear.max != null ? 'MAX STUPEŇ ' + (Number(pk.gear.max) === 0 ? 'N' : Math.round(pk.gear.max)) : 'MAX STUPEŇ --');

    setText($('ad-fuel'), fx(p.fuelL100 || 0, 1));
    setText($('ad-peak-fuel'), fmtPeakLine(pk.fuelL100, 1));

    setText($('ad-gforce'), fx(en.gForce || 0, 2));
    setText($('ad-peak-gforce'), pk.gForce && pk.gForce.max != null ? 'MAX ' + fx(pk.gForce.max, 2) + ' G' : 'MAX --');

    var okStatus = safety && safety.thermalState === 'OVERHEAT_CRIT' ? 'PŘEHŘÁTÍ' : (aura === 'cold' ? 'STUDENÝ' : 'OK');
    setText($('ad-engine-status'), okStatus + ' · ' + state.dtcCount + ' DTC');
    setText($('ad-engine-detail'), (safety && safety.thermalMessage) ? safety.thermalMessage : 'Teplota i provozní hodnoty v normě');

    if (c.hasTurbo) {
      setText($('ad-boost'), fx(en.boostBar || 0, 2));
      setText($('ad-peak-boost'), fmtPeakLine(pk.boostBar, 2));
      setText($('ad-target-actual'), fx(bl.expectedBar || 0, 2) + ' / ' + fx(en.boostBar || 0, 2));
      setText($('ad-peak-target'), 'DEFICIT ' + fx(bl.deficitBar || 0, 2) + ' bar');
      var tCard = document.querySelector('#alldata-master-grid [data-master="targetVsActual"]');
      if (tCard) tCard.classList.toggle('is-warn', bl.state === 'LEAK');

      setText($('ad-lag-meta'), 'Prodleva: ' + (lag.lastMs != null ? lag.lastMs : '--') + ' ms (ø ' + (lag.avgMs != null ? lag.avgMs : '--') + ' ms)');
      var leak = $('leak');
      leak.setAttribute('data-state', bl.state || 'OK');
      setText($('leak-title'), bl.state === 'LEAK' ? 'Únik plnicího tlaku' : bl.state === 'SUSPECT' ? 'Možný únik tlaku' : 'Sání těsní');
      setText($('leak-msg'), bl.message || 'Plnicí tlak odpovídá požadavku řídicí jednotky.');
      var hints = Array.isArray(bl.hints) && bl.state !== 'OK' ? bl.hints : [];
      $('leak-hints').hidden = !hints.length;
      var hh = hints.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('');
      if ($('leak-hints').innerHTML !== hh) $('leak-hints').innerHTML = hh;
    }

    syncTiles('telemetry', false);
    updateTiles('telemetry', en, safety);
  }

  // -------------------------------------------------------------------------
  // Frame rendering
  // -------------------------------------------------------------------------
  function triggerWarmupPulse() {
    clearTimeout(state.warmedTimer);
    var targets = [ $('temp-pill') ];
    $$('.tile[data-pid="coolantC"], .dial[data-pid="coolantC"], .master-card[data-master="coolantC"]').forEach(function (el) {
      targets.push(el);
    });
    targets.forEach(function (el) {
      if (!el) return;
      el.classList.remove('just-warmed');
      void el.offsetWidth;
      el.classList.add('just-warmed');
    });
    state.warmedTimer = setTimeout(function () {
      targets.forEach(function (el) { if (el) el.classList.remove('just-warmed'); });
    }, 2800);
  }

  function renderFrame(en, safety) {
    if (!en) return;
    var lim = limits();

    // top bar: coolant + 75 °C readiness transition
    var pill = $('temp-pill');
    setText($('temp-val'), String(Math.round(Number(en.coolantC || 0))));
    var th = 'ready';
    if (safety) {
      if (safety.thermalState === 'OVERHEAT_CRIT') th = 'critical';
      else if (safety.thermalState === 'COLD_REV_WARN') th = 'cold-warn';
      else if (safety.thermalAura === 'cold' || safety.thermalState === 'COLD_OK') th = 'cold';
    }
    pill.setAttribute('data-thermal', th);
    pill.title = th === 'cold' || th === 'cold-warn' ? 'Motor je studený – pod ' + lim.coldTempMax + ' °C nevytáčejte' : th === 'critical' ? 'Přehřátí motoru' : 'Motor má provozní teplotu';

    var curAura = safety && safety.thermalAura ? safety.thermalAura : '';
    if (state.prevThermalAura === 'cold' && curAura === 'ready') triggerWarmupPulse();
    if (curAura) state.prevThermalAura = curAura;

    // safety alert
    var show = Boolean(safety && !safety.silentCornerOnly && (safety.thermalState === 'OVERHEAT_CRIT' || safety.thermalState === 'COLD_REV_WARN'));
    var al = $('alert');
    al.hidden = !show;
    if (show) {
      al.classList.toggle('is-crit', safety.thermalState === 'OVERHEAT_CRIT');
      al.classList.toggle('is-cold', safety.thermalState === 'COLD_REV_WARN');
      setText($('alert-title'), safety.thermalLabel || 'Varování');
      setText($('alert-msg'), safety.thermalMessage || '');
    }

    if (state.screen === 'gauges') {
      var sl = en.shiftLight || { segments: [], isFlashing: false };
      var shift = $('shift'), shiftPanel = $('shift-panel'), on = 0;
      setText($('shift-limit'), String(lim.shiftRpm || 4450));
      if (shiftPanel) shiftPanel.classList.toggle('is-flash', Boolean(sl.isFlashing));
      shift.classList.toggle('is-flash', Boolean(sl.isFlashing));
      $$('#shift i').forEach(function (seg, i) {
        var s = sl.segments && sl.segments[i];
        var cls = s && s.active ? (s.state === 'red' ? 'r' : s.state === 'amber' ? 'a' : 'g') : '';
        if (cls) on++;
        if (seg.className !== cls) seg.className = cls;
      });
      shift.setAttribute('aria-valuenow', String(on));
      if (state.dials.mode === 'analog') {
        setText($('dials-gear'), String(en.gear || 'N'));
        renderDials(en, lim, safety);
      } else {
        syncTiles('cockpit', false);
        updateTiles('cockpit', en, safety);
      }
    } else if (state.screen === 'data') {
      renderData(en, safety);
    } else if (state.screen === 'perf') {
      renderDrag(en);
    }
  }

  // -------------------------------------------------------------------------
  // Connection
  // -------------------------------------------------------------------------
  function renderConn(conn) {
    if (!conn) return;
    var en = E(), Core = en.Core;
    var s = conn.status === 'connected' || conn.status === 'connecting' || conn.status === 'demo' ? conn.status : 'error';
    if (s !== 'connected') {
      state.loadDtc.highSince = null;
      state.loadDtc.lastCheckAt = 0;
      state.loadDtc.lastCodesKey = '';
    }
    var noEcu = s === 'connected' && conn.ecuConnected === false;
    var badgeStatus = noEcu ? 'connecting' : s;
    $('conn-pill').setAttribute('data-status', badgeStatus);
    $('conn').setAttribute('data-status', badgeStatus);
    setText($('conn-text'), noEcu ? 'Bez ECU' : { connected: 'Připojeno', connecting: 'Připojuji', demo: 'Demo', error: 'Odpojeno' }[s]);
    setText($('conn-title'), noEcu
      ? 'Adaptér připojen · bez ECU'
      : {
        connected: 'Připojeno · ' + (conn.protocolName || conn.deviceName || 'OBD-II'),
        connecting: 'Připojuji adaptér…',
        demo: 'Demo režim',
        error: 'Adaptér není připojen'
      }[s]);
    var detail = conn.message || '';
    if (s !== 'connected' && !('bluetooth' in navigator)) {
      detail = 'Tento prohlížeč nepodporuje Bluetooth. Na Androidu použijte Chrome, na iPhonu Bluefy nebo Safari s rozšířením beacio.';
    } else if (s === 'demo') {
      detail = 'Data pochází ze simulátoru. Pro skutečná data připojte adaptér ELM327 přes Bluetooth.';
    }
    setText($('conn-detail'), detail);
    var btn = $('btn-connect');
    btn.disabled = s === 'connecting';
    btn.textContent = s === 'connected' ? 'Odpojit' : s === 'connecting' ? 'Připojuji…' : 'Připojit adaptér';

    var hasSim = Boolean(en.DemoSim);
    $('row-demo').hidden = !hasSim;
    $('set-dev').hidden = !hasSim;
    $('sw-demo').checked = Boolean(Core && Core.isDemoMode && Core.isDemoMode());
    $('sw-wake').checked = Boolean(conn.wakeLockActive);
    if (Core && Core.getPreferredProtocol && $('obd-proto-select')) {
      $('obd-proto-select').value = Core.getPreferredProtocol();
    }
    if ($('btn-obd-retry')) $('btn-obd-retry').hidden = s !== 'connected';
    if ($('elm-log')) {
      var logLines = Array.isArray(conn.elmLog) ? conn.elmLog : [];
      $('elm-log').textContent = logLines.length ? logLines.join('\n') : 'Zatím nepřipojeno k reálnému adaptéru.';
    }
    if ($('obd-proto-details') && s === 'connected' && conn.ecuConnected === false) {
      $('obd-proto-details').open = true;
    }
    if (en.Audio) {
      $('sw-audio').checked = !en.Audio.isMuted();
      $('sw-bov').checked = en.Audio.isAutoBovEnabled();
    }
  }

  // -------------------------------------------------------------------------
  // Diagnostics (DTC)
  // -------------------------------------------------------------------------
  function renderDtcs(list, meta) {
    if (meta) setText($('dtc-meta'), meta);
    state.dtcCount = Array.isArray(list) ? list.length : 0;
    $$('[data-dtc-badge]').forEach(function (badge) {
      badge.hidden = state.dtcCount === 0;
      badge.textContent = String(state.dtcCount);
    });
    $('btn-dtc-clear').hidden = state.dtcCount === 0;
    if (!state.dtcCount) {
      $('dtc-list').innerHTML = '<p class="dtc-ok">Řídicí jednotka nehlásí žádné závady.</p>';
      return;
    }
    var sevName = { high: 'Vážná', medium: 'Střední', low: 'Nízká' };
    $('dtc-list').innerHTML = list.map(function (d) {
      var sev = d.severity === 'high' || d.severity === 'low' ? d.severity : 'medium';
      return '<article class="dtc"><div class="dtc-head"><span class="dtc-code">' + esc(d.code) + '</span><span class="sev sev-' + sev + '">' + sevName[sev] + '</span></div>' +
        '<div class="dtc-title">' + esc(d.title) + '</div>' +
        (d.description ? '<div class="dtc-desc">' + esc(d.description) + '</div>' : '') +
        (d.m47nHint ? '<div class="dtc-tip">Co zkontrolovat: ' + esc(d.m47nHint) + '</div>' : '') + '</article>';
    }).join('');
  }
  async function readDtcs() {
    var en = E();
    if (!en.Diagnostics || !en.Core) return;
    var b = $('btn-dtc-read');
    b.disabled = true;
    setText($('dtc-meta'), 'Čtu paměť závad…');
    try {
      var list = await en.Diagnostics.readDTCs(en.Core);
      renderDtcs(list, (list.length ? 'Nalezeno závad: ' + list.length : 'Bez závad') + ' · ' + new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) + (en.Core.isDemoMode() ? ' · demo' : ''));
    } catch (err) {
      setText($('dtc-meta'), 'Čtení se nezdařilo');
      $('dtc-list').innerHTML = '<p class="empty">' + esc(err && err.message ? err.message : 'Kódy se nepodařilo načíst.') + '</p>';
    } finally { b.disabled = false; }
  }
  function maybeCheckDtcsUnderLoad(en, dragMode) {
    var app = E();
    var Core = app.Core, Diag = app.Diagnostics;
    if (!en || en.source !== 'ble' || !Core || !Diag || !Core.isConnected || !Core.isConnected()) {
      state.loadDtc.highSince = null;
      return;
    }
    var conn = Core.getConnectionState ? Core.getConnectionState() : null;
    if (!conn || conn.ecuConnected !== true || dragMode || state.loadDtc.inFlight) {
      state.loadDtc.highSince = null;
      return;
    }
    var now = Date.now();
    if (state.loadDtc.lastCheckAt && (now - state.loadDtc.lastCheckAt) < 90000) {
      return;
    }
    var lim = limits();
    var c = cap();
    var rpmMin = Math.max(2400, Math.round((lim.shiftRpm || 4450) * 0.56));
    var isHighLoad =
      Number(en.speed || 0) >= 25 &&
      Number(en.rpm || 0) >= rpmMin &&
      (Number(en.loadEst || 0) >= 70 || Number(en.mafGs || 0) >= 55 || (c.hasTurbo && Number(en.boostBar || 0) >= 0.85));

    if (!isHighLoad) {
      state.loadDtc.highSince = null;
      return;
    }
    if (!state.loadDtc.highSince) {
      state.loadDtc.highSince = now;
      return;
    }
    if ((now - state.loadDtc.highSince) < 2000) {
      return;
    }

    state.loadDtc.highSince = null;
    state.loadDtc.lastCheckAt = now;
    state.loadDtc.inFlight = true;

    Diag.readDTCs(Core, { timeoutMs: 4500 }).then(function (list) {
      if (!Array.isArray(list)) return;
      var timeStr = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
      renderDtcs(list, (list.length ? 'Nalezeno závad pod zátěží: ' + list.length : 'Bez závad (pod zátěží)') + ' · ' + timeStr);
      if (list.length > 0) {
        var key = list.map(function (d) { return d.code; }).join(',');
        if (key !== state.loadDtc.lastCodesKey) {
          state.loadDtc.lastCodesKey = key;
          toast('Chyba pod zátěží: ' + list.slice(0, 2).map(function (d) { return d.code; }).join(', '));
        }
      } else {
        state.loadDtc.lastCodesKey = '';
      }
    }).catch(function () {
      // Silent during driving: do not disturb live telemetry or overwrite existing DTC list
    }).finally(function () {
      state.loadDtc.inFlight = false;
    });
  }
  async function clearDtcs() {
    var en = E();
    $('dlg-clear').close();
    if (!en.Diagnostics || !en.Core) return;
    try {
      var r = await en.Diagnostics.clearDTCs(en.Core);
      if (r && r.ok) { renderDtcs([], r.message || 'Paměť závad vymazána'); toast('Chybové kódy vymazány'); }
      else setText($('dtc-meta'), (r && r.message) || 'Vymazání nebylo potvrzeno');
    } catch (err) { setText($('dtc-meta'), err && err.message ? err.message : 'Chyba při mazání'); }
  }

  // -------------------------------------------------------------------------
  // Limits
  // -------------------------------------------------------------------------
  function parseDec(val) {
    return parseFloat(String(val == null ? '' : val).trim().replace(',', '.'));
  }

  var LIM_FIELDS = [['coldTempMax', 'lim-cold'], ['coldRpmMax', 'lim-coldrpm'], ['overheatTemp', 'lim-hot'], ['shiftRpm', 'lim-shift'], ['boostLeakDropBar', 'lim-leak']];
  function fillLimits() { var l = limits(); LIM_FIELDS.forEach(function (f) { $(f[1]).value = l[f[0]]; }); }
  function saveLimits() {
    var D = E().Diagnostics;
    if (!D) return;
    var patch = {};
    LIM_FIELDS.forEach(function (f) {
      var v = parseDec($(f[1]).value);
      if (Number.isFinite(v)) patch[f[0]] = v;
    });
    D.saveLimits(patch);
    fillLimits();
    state.dialsKey = '';
    if (state.last) renderFrame(state.last, state.safety);
    toast('Limity uloženy');
  }

  // -------------------------------------------------------------------------
  // Trips
  // -------------------------------------------------------------------------
  function renderRec(snap) {
    var on = Boolean(snap && snap.active);
    $('rec-card').setAttribute('data-rec', on ? 'on' : 'off');
    $('rec-chip').hidden = !on;
    setText($('btn-rec'), on ? 'Ukončit a uložit' : 'Začít nahrávat');
    setText($('rec-title'), on ? 'Nahrávám jízdu' : 'Nahrávání vypnuté');
    if (on) {
      var km = Number(snap.distanceKm || 0);
      setText($('rec-detail'), km.toFixed(2) + ' km · ' + fmtDur(snap.elapsedSec || 0) + ' · ' + (snap.pointsCount || 0) + ' bodů');
      setText($('rec-chip-text'), km.toFixed(1) + ' km');
    } else {
      setText($('rec-detail'), 'Spusťte před jízdou. Telefon potřebuje přístup k poloze.');
    }
  }
  function tripsMsg(msg) { var m = $('trips-msg'); m.hidden = !msg; m.textContent = msg || ''; }
  async function toggleRec() {
    var Tr = E().Trips;
    if (!Tr) return;
    tripsMsg('');
    if (Tr.isRecording()) {
      var r = await Tr.stopRecording();
      if (r && r.saved && r.trip) { go('trips'); await openTrip(r.trip.id); }
      else if (r && r.reason) { tripsMsg(r.reason); }
    } else {
      try { Tr.startRecording(); } catch (err) { tripsMsg(err && err.message ? err.message : 'Poloha není dostupná.'); }
    }
  }
  async function refreshTrips() {
    var Tr = E().Trips, el = $('trip-list');
    if (!Tr) return;
    var trips = await Tr.listTrips();
    if (!trips.length) {
      el.innerHTML = '<div class="trips-empty"><p>Zatím žádné uložené jízdy.</p>' +
        (E().DemoSim ? '<button type="button" class="btn btn-quiet" id="btn-demo-trip">Zobrazit ukázkovou jízdu</button>' : '') + '</div>';
      return;
    }
    el.innerHTML = trips.map(function (t) {
      var mins = Math.max(1, Math.round((t.durationSec || 0) / 60));
      return '<button type="button" class="trip-row" data-trip-id="' + esc(t.id) + '"><div>' +
        '<strong>' + esc(t.title) + '</strong>' +
        '<span class="num">' + esc(fmtDate(t.startedAt)) + ' · ' + fx(t.distanceKm || 0, 1) + ' km · ' + mins + ' min · max ' + Math.round(t.maxSpeed || 0) + ' km/h</span>' +
        '</div><svg class="ic"><use href="#i-chev"/></svg></button>';
    }).join('');
  }
  async function openTrip(id) {
    var Tr = E().Trips;
    if (!Tr) return;
    var data = await Tr.loadTrip(id);
    if (!data) return;
    state.trip.id = id;
    state.trip.data = data;
    var t = data.trip;
    $('trips-list-view').hidden = true;
    $('trip-detail').hidden = false;
    window.scrollTo(0, 0);
    setText($('trip-title'), t.title);
    var mins = Math.max(1, Math.round((t.durationSec || 0) / 60));
    var stats = [
      ['Vzdálenost', fx(t.distanceKm || 0, 1), 'km'], ['Doba', String(mins), 'min'],
      ['Průměr', String(t.avgSpeed || 0), 'km/h'], ['Maximum', String(Math.round(t.maxSpeed || 0)), 'km/h'],
      ['Spotřeba', fx(t.avgFuel || 0, 1), 'l/100'], ['Stoupání', '+' + (t.elevGainM || 0), 'm'],
      ['Přetížení', fx(t.maxG || 0, 2), 'G']
    ];
    if (t.hasTurbo) stats.push(['Max. tlak', fx(t.maxBoost || 0, 2), 'bar']);
    $('trip-stats').innerHTML = stats.map(function (s) { return '<div><dt>' + s[0] + '</dt><dd>' + esc(s[1]) + '<small>' + s[2] + '</small></dd></div>'; }).join('');
    $('trip-metric-boost').hidden = !t.hasTurbo;
    if (!t.hasTurbo && state.trip.metric === 'boost') state.trip.metric = 'speed';
    syncTripSegs();
    var pois = (t.pois || []).filter(function (p) { return p.type !== 'start' && p.type !== 'end'; });
    $('trip-pois').innerHTML = pois.map(function (p) { return '<span>' + esc(p.label) + '<b>' + esc(p.value) + '</b></span>'; }).join('');
    await drawTripMap();
    Tr.renderElevationProfileSVG($('trip-elev'), t, data.points);
  }
  async function drawTripMap() {
    var d = state.trip.data;
    if (!d) return;
    try {
      await E().Trips.renderTripMap($('trip-map'), d.trip, d.points, { tileStyle: state.trip.tile, metric: state.trip.metric });
    } catch (err) {
      $('trip-map').innerHTML = '<div class="empty-state">' + esc(err && err.message ? err.message : 'Mapu nelze zobrazit.') + '</div>';
    }
  }
  function syncTripSegs() {
    $$('#trip-metric [data-metric]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-metric') === state.trip.metric); });
    $$('#trip-tiles [data-tile]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-tile') === state.trip.tile); });
  }
  function closeTrip() {
    $('trip-detail').hidden = true;
    $('trips-list-view').hidden = false;
    refreshTrips();
  }
  async function demoTrip() {
    var en = E();
    if (!en.DemoSim || !en.DemoSim.createSampleTougeTrip) return;
    try {
      var r = await en.DemoSim.createSampleTougeTrip();
      if (r && r.trip) { go('trips'); await openTrip(r.trip.id); }
    } catch (err) { tripsMsg(err && err.message ? err.message : 'Ukázkovou jízdu se nepodařilo vytvořit.'); }
  }

  // -------------------------------------------------------------------------
  // Simulator
  // -------------------------------------------------------------------------
  var SLIDERS = [['rpm', 's-rpm', 'sv-rpm', 0], ['speed', 's-speed', 'sv-speed', 0], ['boostBar', 's-boost', 'sv-boost', 2],
    ['coolantC', 's-coolant', 'sv-coolant', 0], ['mafGs', 's-maf', 'sv-maf', 0], ['voltageV', 's-volt', 'sv-volt', 1]];
  function setSimMode(m) {
    state.simMode = m === 'manual' ? 'manual' : 'auto';
    $('sim-auto').classList.toggle('is-on', state.simMode === 'auto');
    $('sim-manual').classList.toggle('is-on', state.simMode === 'manual');
    $('sim-sliders').classList.toggle('is-off', state.simMode === 'auto');
    var Core = E().Core;
    if (Core) { Core.setDemoControlMode(state.simMode); if (state.simMode === 'manual') pushSliders(); }
  }
  function pushSliders() {
    var vals = {};
    SLIDERS.forEach(function (s) { var v = Number($(s[1]).value); vals[s[0]] = v; $(s[2]).textContent = v.toFixed(s[3]); });
    var Core = E().Core;
    if (Core) Core.setDemoManualValues(vals);
  }
  function ensureDemo() { var Core = E().Core; if (Core && !Core.isDemoMode()) Core.setDemoMode(true); return Core; }
  function pickDemoCar(id) {
    var G = E().Garage, D = E().Diagnostics;
    if (!G) return;
    var v = G.setActiveVehicle(id);
    if (D && v) { D.saveLimits({ shiftRpm: v.shiftRpm }); fillLimits(); }
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------
  function bind() {
    var unlock = function () {
      var A = E().Audio;
      if (A && A.unlock && A.unlock()) ['touchend', 'click', 'keydown'].forEach(function (e) { window.removeEventListener(e, unlock); });
    };
    ['touchend', 'click', 'keydown'].forEach(function (e) { window.addEventListener(e, unlock, { passive: true }); });

    // dialogs: [data-close], backdrop click
    $$('dialog').forEach(function (dlg) {
      // focus the sheet itself on open, not its close button
      dlg.tabIndex = -1;
      var open = dlg.showModal;
      dlg.showModal = function () { open.call(dlg); dlg.focus({ preventScroll: true }); };
      dlg.addEventListener('click', function (ev) {
        if (ev.target === dlg || ev.target.closest('[data-close]')) dlg.close();
      });
    });
    $('dlg-palette').addEventListener('close', onPaletteClosed);

    // nav
    $$('.tab').forEach(function (t) { t.addEventListener('click', function () { go(t.getAttribute('data-screen')); }); });
    $('car-btn').addEventListener('click', function () { go('car'); });
    $('conn-pill').addEventListener('click', function () { go('car'); });
    $('rec-chip').addEventListener('click', function () { go('trips'); });
    $('btn-settings').addEventListener('click', function () { fillLimits(); renderThemeList(); var C = E().Core; if (C) renderConn(C.getConnectionState()); $('dlg-settings').showModal(); });

    // gauges: view mode
    $('view-tiles').addEventListener('click', function () { state.dials.mode = 'modular'; saveDials(); syncGaugeMode(); });
    $('view-dials').addEventListener('click', function () { state.dials.mode = 'analog'; saveDials(); syncGaugeMode(); });
    $$('[data-dial-count]').forEach(function (b) {
      b.addEventListener('click', function () { state.dials.count = Number(b.getAttribute('data-dial-count')); saveDials(); syncGaugeMode(); });
    });
    $('dials').addEventListener('click', function (ev) { var d = ev.target.closest('[data-slot]'); if (d) openPidSwap(Number(d.getAttribute('data-slot'))); });
    $('pid-swap').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-pid]');
      if (!b || state.swapSlot === null) return;
      state.dials.slots[state.swapSlot] = b.getAttribute('data-pid');
      saveDials();
      $('dlg-pid').close();
      state.dialsKey = '';
      syncGaugeMode();
    });

    // tiles edit
    $('btn-edit-gauges').addEventListener('click', function () { setEditing('cockpit', true); });
    $('btn-edit-data').addEventListener('click', function () { setEditing('telemetry', true); });
    $$('[data-edit-done]').forEach(function (b) { b.addEventListener('click', function () { setEditing(b.getAttribute('data-edit-done'), false); }); });
    $$('[data-edit-add]').forEach(function (b) { b.addEventListener('click', function () { openWidget(b.getAttribute('data-edit-add'), null); }); });
    $$('[data-edit-reset]').forEach(function (b) {
      b.addEventListener('click', function () { var s = b.getAttribute('data-edit-reset'); E().Telemetry.resetWidgets(s); syncTiles(s, true); });
    });
    $('tiles-gauges').addEventListener('click', function (ev) { onTileAction('cockpit', ev); });
    $('tiles-data').addEventListener('click', function (ev) { onTileAction('telemetry', ev); });

    // widget sheet
    $('w-pids').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-pid]'); if (!b) return;
      var oldMeta = catalog()[state.draft.pid];
      var curTitle = $('w-title').value.trim();
      var wasDefault = !curTitle || (oldMeta && (curTitle.toUpperCase() === (oldMeta.label || '').toUpperCase() || curTitle.toUpperCase() === (oldMeta.shortLabel || '').toUpperCase()));
      state.draft.pid = b.getAttribute('data-pid');
      var m = catalog()[state.draft.pid]; if (m) state.draft.warn = m.defaultWarn;
      state.draft.title = wasDefault ? '' : curTitle;
      renderWidgetSheet();
    });
    $('w-styles').addEventListener('click', function (ev) { var b = ev.target.closest('[data-style]'); if (!b) return; state.draft.style = b.getAttribute('data-style'); state.draft.title = $('w-title').value; renderWidgetSheet(); });
    $('w-sizes').addEventListener('click', function (ev) { var b = ev.target.closest('[data-size]'); if (!b) return; state.draft.size = b.getAttribute('data-size'); state.draft.title = $('w-title').value; renderWidgetSheet(); });
    $('w-warn').addEventListener('input', function () { var n = Number($('w-warn').value); if ($('w-warn').value.trim() !== '' && Number.isFinite(n)) state.draft.warn = n; });
    $('btn-w-save').addEventListener('click', saveWidget);

    // data
    $('btn-alldata-peak-toggle').addEventListener('click', function () {
      state.showPeaks = !state.showPeaks;
      $('alldata-master-grid').classList.toggle('peaks-hidden', !state.showPeaks);
      var btn = $('btn-alldata-peak-toggle');
      btn.classList.toggle('is-on', state.showPeaks);
      setText(btn, state.showPeaks ? 'Peak Hold: ZAP' : 'Peak Hold: VYP');
    });
    $('btn-reset-peaks').addEventListener('click', function () { var T = E().Telemetry; if (T && T.resetPeaks) { T.resetPeaks(); if (state.last) renderFrame(state.last, state.safety); toast('Min/max vynulováno'); } });
    $('btn-bb-csv').addEventListener('click', function () { var T = E().Telemetry; if (T && T.exportBlackBoxCSV) T.exportBlackBoxCSV(); });

    // drag
    $('btn-drag-start').addEventListener('click', startCountdown);
    $('btn-drag-reset').addEventListener('click', function () { cancelCountdown(true); if (state.last) renderFrame(state.last, state.safety); });
    $('btn-drag-clear').addEventListener('click', function () { var T = E().Telemetry; if (T) { T.clearDragBests(); renderBests(); toast('Rekordy smazány'); } });

    // trips
    $('btn-rec').addEventListener('click', toggleRec);
    $('trip-list').addEventListener('click', function (ev) {
      if (ev.target.closest('#btn-demo-trip')) return demoTrip();
      var r = ev.target.closest('[data-trip-id]'); if (r) openTrip(r.getAttribute('data-trip-id'));
    });
    $('btn-trip-back').addEventListener('click', closeTrip);
    $('trip-metric').addEventListener('click', function (ev) { var b = ev.target.closest('[data-metric]'); if (!b) return; state.trip.metric = b.getAttribute('data-metric'); syncTripSegs(); drawTripMap(); });
    $('trip-tiles').addEventListener('click', function (ev) { var b = ev.target.closest('[data-tile]'); if (!b) return; state.trip.tile = b.getAttribute('data-tile'); syncTripSegs(); drawTripMap(); });
    $('btn-trip-gpx').addEventListener('click', function () { var d = state.trip.data; if (d) E().Trips.exportTripGPX(d.trip, d.points); });
    $('btn-trip-csv').addEventListener('click', function () { var d = state.trip.data; if (d) E().Trips.exportTripCSV(d.trip, d.points); });
    $('btn-trip-delete').addEventListener('click', async function () {
      if (!state.trip.id || !window.confirm('Smazat tuto jízdu? Tuto akci nelze vrátit.')) return;
      await E().Trips.removeTrip(state.trip.id);
      state.trip.id = null; state.trip.data = null;
      closeTrip();
      toast('Jízda smazána');
    });
    $('btn-trip-alt').addEventListener('click', async function () {
      var b = $('btn-trip-alt');
      if (!state.trip.id) return;
      b.disabled = true; b.textContent = 'Načítám…';
      try { await E().Trips.refineTripElevation(state.trip.id); await openTrip(state.trip.id); toast('Výška zpřesněna'); }
      catch (err) { toast(err && err.message ? err.message : 'Výšku se nepodařilo načíst'); }
      finally { b.disabled = false; b.textContent = 'Zpřesnit výšku'; }
    });

    // car / connection
    $('btn-connect').addEventListener('click', async function () {
      var Core = E().Core;
      if (!Core) return;
      if (Core.isConnected()) Core.disconnectBLE();
      else {
        if (!('bluetooth' in navigator)) {
          toast('V ikoně z plochy iOS blokuje Bluetooth — otevřete v Safari (beacio) nebo v Bluefy');
        }
        try { await Core.connectBLE(); }
        catch (err) { setText($('conn-detail'), err && err.message ? err.message : 'Připojení se nezdařilo.'); }
      }
    });
    $('sw-demo').addEventListener('change', function () {
      var en = E(), C = en.Core;
      if (!C) return;
      C.setDemoMode($('sw-demo').checked);
      if (en.Telemetry && en.Telemetry.resetPeaks) en.Telemetry.resetPeaks();
      if (en.GForce && en.GForce.resetPeaks) en.GForce.resetPeaks();
      renderConn(C.getConnectionState());
    });
    if ($('obd-proto-select')) {
      $('obd-proto-select').addEventListener('change', function () {
        var C = E().Core;
        if (!C || !C.setPreferredProtocol) return;
        C.setPreferredProtocol($('obd-proto-select').value);
        toast('Protokol OBD uložen');
      });
    }
    if ($('btn-obd-retry')) {
      $('btn-obd-retry').addEventListener('click', async function () {
        var C = E().Core, b = $('btn-obd-retry');
        if (!C || !C.retryProtocolHandshake) return;
        b.disabled = true;
        try { await C.retryProtocolHandshake(); }
        catch (err) { toast(err && err.message ? err.message : 'Spojení s ECU selhalo'); }
        finally { b.disabled = false; }
      });
    }
    if ($('btn-elm-copy')) {
      $('btn-elm-copy').addEventListener('click', function () {
        var el = $('elm-log');
        var txt = el ? String(el.textContent || '') : '';
        function fallbackCopy() {
          try {
            var ta = document.createElement('textarea');
            ta.value = txt;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            var ok = document.execCommand('copy');
            document.body.removeChild(ta);
            toast(ok ? 'ELM log zkopírován' : 'Log se nepodařilo zkopírovat');
          } catch (_) {
            toast('Log se nepodařilo zkopírovat');
          }
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(txt).then(function () {
            toast('ELM log zkopírován');
          }).catch(fallbackCopy);
        } else {
          fallbackCopy();
        }
      });
    }
    $('btn-dtc-read').addEventListener('click', readDtcs);
    $('btn-dtc-clear').addEventListener('click', function () { $('dlg-clear').showModal(); });
    $('btn-clear-confirm').addEventListener('click', clearDtcs);

    $('car-select').addEventListener('change', function () {
      var G = E().Garage, D = E().Diagnostics;
      if (!G) return;
      var v = G.setActiveVehicle($('car-select').value);
      if (D && v && v.shiftRpm) { D.saveLimits({ shiftRpm: v.shiftRpm }); fillLimits(); }
    });
    $('btn-car-delete').addEventListener('click', async function () {
      var G = E().Garage;
      if (!G) return;
      var cur = G.getActiveVehicle();
      if (!window.confirm('Odebrat „' + cur.name + '“ z garáže?')) return;
      await G.removeVehicle(cur.id);
    });
    $('vin-input').addEventListener('input', function () {
      var i = $('vin-input'), p = i.selectionStart;
      i.value = i.value.toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
      i.setSelectionRange(p, p);
    });
    $('btn-vin-decode').addEventListener('click', async function () {
      var G = E().Garage, b = $('btn-vin-decode');
      if (!G) return;
      b.disabled = true; setText($('vin-msg'), 'Hledám vozidlo…');
      try { var r = await G.decodeVinHybrid($('vin-input').value.trim(), { activate: true }); setText($('vin-msg'), r.note || ''); }
      catch (err) { setText($('vin-msg'), err && err.message ? err.message : 'VIN se nepodařilo rozpoznat.'); }
      finally { b.disabled = false; }
    });
    $('btn-vin-obd').addEventListener('click', async function () {
      var en = E(), b = $('btn-vin-obd');
      if (!en.Core || !en.Garage) return;
      b.disabled = true;
      try {
        var vin;
        if (en.Core.isDemoMode && en.Core.isDemoMode()) vin = en.Garage.getActiveVehicle().vin || 'WBAEU71070FM62471';
        else { setText($('vin-msg'), 'Čtu VIN z řídicí jednotky…'); vin = await en.Core.readObdVinManual(); }
        $('vin-input').value = vin;
        var r = await en.Garage.decodeVinHybrid(vin, { activate: true });
        setText($('vin-msg'), r.note || '');
      } catch (err) { setText($('vin-msg'), err && err.message ? err.message : 'VIN se z auta nepodařilo přečíst.'); }
      finally { b.disabled = false; }
    });
    $('btn-car-save').addEventListener('click', async function () {
      var G = E().Garage, D = E().Diagnostics;
      if (!G) return;
      var cur = G.getActiveVehicle();
      var disp = parseDec($('car-disp').value);
      var rpmMax = parseDec($('car-rpmmax').value);
      var shiftRpm = parseDec($('car-shift').value);
      var patch = {
        name: $('car-name-in').value.trim() || cur.name,
        fuelType: $('car-fuel').value,
        hasTurbo: $('car-turbo').value === '1',
        displacementL: Number.isFinite(disp) && disp >= 0.5 && disp <= 8.5 ? Number(disp.toFixed(1)) : cur.displacementL,
        rpmMax: Number.isFinite(rpmMax) && rpmMax >= 4000 ? Math.round(rpmMax) : cur.rpmMax,
        shiftRpm: Number.isFinite(shiftRpm) && shiftRpm >= 2500 ? Math.round(shiftRpm) : cur.shiftRpm
      };
      patch.subtitle = patch.displacementL.toFixed(1) + ' l · ' + (patch.hasTurbo ? 'turbo' : 'atmosférický') + ' · ' + (patch.fuelType === 'diesel' ? 'nafta' : 'benzín');
      await G.updateActiveVehicle(patch);
      if (D && Number.isFinite(patch.shiftRpm)) { D.saveLimits({ shiftRpm: patch.shiftRpm }); fillLimits(); }
      toast('Parametry vozidla uloženy');
    });

    // settings
    $('sw-audio').addEventListener('change', function () { var A = E().Audio; if (A) { A.unlock(); A.setMuted(!$('sw-audio').checked); } });
    $('sw-bov').addEventListener('change', function () { var A = E().Audio; if (A) { A.unlock(); A.setAutoBov($('sw-bov').checked); } });
    $('sw-wake').addEventListener('change', async function () { var C = E().Core; if (!C) return; await C.setWakeLock($('sw-wake').checked); renderConn(C.getConnectionState()); });
    $('sw-island').addEventListener('change', function () { state.island = $('sw-island').checked ? 'extra' : 'auto'; write(KEY_ISLAND, state.island); applyIsland(); });
    $('btn-g-cal').addEventListener('click', async function () { var GF = E().GForce; if (!GF) return; var r = await GF.requestPermission(); toast(r === 'granted' ? 'Snímač zkalibrován' : 'Snímač pohybu: ' + r); });
    $('btn-g-reset').addEventListener('click', function () { var GF = E().GForce; if (GF) { GF.resetPeaks(); toast('Špičky vynulovány'); } });
    $('theme-list').addEventListener('change', function (ev) {
      if (ev.target.name !== 'theme') return;
      state.themeSel = ev.target.value; write(KEY_THEME, state.themeSel);
      state.dialsKey = ''; applyTheme();
    });
    $('theme-list').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-pal-edit]');
      if (b) { ev.preventDefault(); openPalette(b.getAttribute('data-pal-edit')); }
    });
    $('btn-new-palette').addEventListener('click', function () { openPalette(null); });
    ['pal-bg', 'pal-panel', 'pal-accent', 'pal-text', 'pal-alarm'].forEach(function (id) { $(id).addEventListener('input', previewPalette); });
    $('btn-pal-save').addEventListener('click', savePalette);
    $('btn-pal-delete').addEventListener('click', deletePalette);
    $('btn-lim-save').addEventListener('click', saveLimits);
    $('btn-open-sim').addEventListener('click', function () { $('dlg-settings').close(); $('dlg-sim').showModal(); });

    // simulator
    $('sim-car-e46').addEventListener('click', function () { pickDemoCar('preset_bmw_e46'); });
    $('sim-car-jimny').addEventListener('click', function () { pickDemoCar('preset_suzuki_jimny'); });
    $('sim-auto').addEventListener('click', function () { setSimMode('auto'); });
    $('sim-manual').addEventListener('click', function () { setSimMode('manual'); });
    SLIDERS.forEach(function (s) {
      $(s[1]).addEventListener('input', function () {
        if (state.tempTest !== 'normal') { state.tempTest = 'normal'; $('t-temp').textContent = 'Teplota: normální'; $('t-temp').classList.remove('is-on'); }
        ensureDemo();
        if (state.simMode !== 'manual') setSimMode('manual'); else pushSliders();
      });
    });
    $('t-launch').addEventListener('click', function () {
      var en = E(); if (!en.Core || !en.Telemetry) return;
      ensureDemo(); setSimMode('auto'); $('dlg-sim').close(); go('perf');
      en.Telemetry.armDragRace(); en.Core.startDemoLaunch();
    });
    $('t-trip').addEventListener('click', function () { $('dlg-sim').close(); demoTrip(); });
    $('t-shift').addEventListener('click', function () { var C = ensureDemo(); if (C) C.triggerShiftLightTest(); });
    $('t-bov').addEventListener('click', function () { var C = ensureDemo(); if (C) C.triggerBlowOffTest(); });
    $('t-temp').addEventListener('click', function () {
      var C = ensureDemo(); if (!C) return;
      state.tempTest = { normal: 'cold', cold: 'overheat', overheat: 'normal' }[state.tempTest] || 'cold';
      C.triggerTempTest(state.tempTest);
      $('t-temp').textContent = { cold: 'Teplota: studený motor', overheat: 'Teplota: přehřátí', normal: 'Teplota: normální' }[state.tempTest];
      $('t-temp').classList.toggle('is-on', state.tempTest !== 'normal');
    });
    $('t-leak').addEventListener('click', function () {
      var C = ensureDemo(); if (!C) return;
      state.leakTest = !state.leakTest;
      C.triggerBoostLeakTest(state.leakTest);
      $('t-leak').classList.toggle('is-on', state.leakTest);
      $('t-leak').textContent = state.leakTest ? 'Únik tlaku: zapnuto' : 'Únik tlaku turba';
    });
    $('t-dtc').addEventListener('click', function () { var C = ensureDemo(); if (!C) return; C.triggerDtcSimulation(); $('dlg-sim').close(); go('car'); readDtcs(); });
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------
  async function init() {
    state.dials = loadDialCfg();
    syncViewportMetrics();
    window.addEventListener('resize', syncViewportMetrics, { passive: true });
    window.addEventListener('orientationchange', function () { setTimeout(syncViewportMetrics, 120); }, { passive: true });
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener('resize', syncViewportMetrics, { passive: true });
    }
    applyTheme();
    applyIsland();
    fillLimits();
    bind();
    setSimMode('auto');
    if ('serviceWorker' in navigator) {
      var hadController = Boolean(navigator.serviceWorker.controller);
      var reloadedForSw = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (hadController && !reloadedForSw) {
          reloadedForSw = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (reg) {
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') reg.update().catch(function () {});
        });
      }).catch(function () {});
    }

    var en = E();
    if (en.Garage && en.Garage.init) {
      await en.Garage.init();
      en.Garage.onVehicleChange(function () { syncVehicle(); if (state.last) renderFrame(state.last, state.safety); });
    }
    syncVehicle();
    syncGaugeMode();
    renderBests();
    if (en.Trips && en.Trips.onRecordingChange) en.Trips.onRecordingChange(renderRec);
    if (!en.Core || !en.Telemetry || !en.Diagnostics) return;

    en.Core.setActiveTab(CORE_TAB[state.screen]);
    syncActivePids();
    renderConn(en.Core.getConnectionState());
    en.Core.onStatus(renderConn);

    en.Core.onTelemetry(function (frame) {
      var lim = en.Diagnostics.getLimits(), c = cap();
      var enriched = en.Telemetry.processFrame(frame, lim);
      if (en.Trips && en.Trips.feedTelemetryFrame) en.Trips.feedTelemetryFrame(enriched);
      var flash = Boolean(enriched.shiftLight && enriched.shiftLight.isFlashing);
      var dragMode = state.screen === 'perf' || state.countdown.active ||
        Boolean(enriched.drag && (enriched.drag.state === 'armed' || enriched.drag.state === 'running'));
      var safety = en.Diagnostics.evaluateSafety(enriched, {
        activeScreen: state.screen === 'perf' ? 'drag' : state.screen,
        rideSubTab: state.screen === 'perf' ? 'drag' : 'map',
        isDragMode: dragMode,
        isShiftFlashing: flash,
        hasTurbo: c.hasTurbo
      });
      if (en.Audio) {
        if (flash && !state.prevShiftFlash && state.appliedTheme !== 'stealth-cruiser' && Date.now() - state.lastBeep > 900) {
          state.lastBeep = Date.now();
          en.Audio.playShiftBeep();
        }
        if (safety.shouldPlayAudio) en.Audio.playWarningChime(safety.thermalState === 'OVERHEAT_CRIT' ? 'crit' : 'warn');
      }
      state.prevShiftFlash = flash;
      state.last = enriched;
      state.safety = safety;
      renderFrame(enriched, safety);
      maybeCheckDtcsUnderLoad(enriched, dragMode);
    });
    en.Core.start();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window, document);
