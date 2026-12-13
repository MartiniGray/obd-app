(function (window, document) {
  'use strict';

  var THEME_STORAGE_KEY = 'e46_m47n_theme_v2';
  var CUSTOM_PALETTES_KEY = 'e46_m47n_custom_palettes_v1';
  var ISLAND_MODE_KEY = 'e46_m47n_island_mode_v1';
  var ANALOG_CFG_KEY = 'e46_m47n_analog_cfg_v1';
  var DEFAULT_ANALOG_SLOTS = ['rpm', 'speed', 'boostBar', 'coolantC', 'kw', 'voltageV'];
  var PRESET_THEMES = ['oem-night', 'daylight-track', 'stealth-cruiser'];

  var THEME_LABELS = {
    'oem-night': 'OEM E46 Night',
    'daylight-track': 'Daylight Track',
    'stealth-cruiser': 'Stealth Cruiser',
    'drag-race': 'Drag Race'
  };

  var THEME_META_COLORS = {
    'oem-night': '#080808',
    'daylight-track': '#050505',
    'drag-race': '#120505',
    'stealth-cruiser': '#070B10'
  };

  var WIDGET_STYLE_LABELS = {
    'analog': 'Kruhový budík',
    'half-gauge': 'Půlkruh',
    'digital': 'Velké číslo',
    'bar': 'LED lišta',
    'sparkline': 'Živý graf 15s'
  };

  function getE46() {
    return window.E46 || {};
  }

  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function computeContrastText(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '').trim());
    if (!m) return '#080808';
    var r = parseInt(m[1], 16) / 255;
    var g = parseInt(m[2], 16) / 255;
    var b = parseInt(m[3], 16) / 255;
    var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.52 ? '#080808' : '#FFFFFF';
  }

  function sanitizeHexColor(hex, fallback) {
    var s = String(hex || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
  }

  function sanitizePalette(raw, fallbackIdx) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
    var cleanId = raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanId) cleanId = 'pal_' + (fallbackIdx || 0);
    var cleanName = raw.name.trim().slice(0, 24) || 'Vlastní paleta';
    return {
      id: cleanId,
      name: cleanName,
      bgMain: sanitizeHexColor(raw.bgMain, '#080808'),
      bgPanel: sanitizeHexColor(raw.bgPanel, '#141414'),
      accentPrimary: sanitizeHexColor(raw.accentPrimary, '#FF7B00'),
      textMain: sanitizeHexColor(raw.textMain, '#F2F2F0'),
      alarmColor: sanitizeHexColor(raw.alarmColor, '#FF1E00')
    };
  }

  function loadCustomPalettes() {
    try {
      var raw = window.localStorage.getItem(CUSTOM_PALETTES_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      var out = [];
      var seen = Object.create(null);
      for (var i = 0; i < parsed.length; i++) {
        var pal = sanitizePalette(parsed[i], i);
        if (pal && !seen[pal.id]) {
          seen[pal.id] = true;
          out.push(pal);
        }
      }
      return out;
    } catch (_) {
      return [];
    }
  }

  function saveCustomPalettes(list) {
    try { window.localStorage.setItem(CUSTOM_PALETTES_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function loadSavedThemeSelection() {
    try {
      var saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (!saved) return 'oem-night';
      if (PRESET_THEMES.indexOf(saved) !== -1 || saved.indexOf('custom:') === 0) return saved;
    } catch (_) {}
    return 'oem-night';
  }

  function saveThemeSelection(val) {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, val); } catch (_) {}
  }

  function loadIslandMode() {
    try { return window.localStorage.getItem(ISLAND_MODE_KEY) === 'extra' ? 'extra' : 'auto'; } catch (_) { return 'auto'; }
  }

  function saveIslandMode(mode) {
    try { window.localStorage.setItem(ISLAND_MODE_KEY, mode === 'extra' ? 'extra' : 'auto'); } catch (_) {}
  }

  function loadAnalogCfg() {
    var fallback = { mode: 'modular', count: 6, slots: DEFAULT_ANALOG_SLOTS.slice() };
    try {
      var raw = window.localStorage.getItem(ANALOG_CFG_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
      var mode = parsed.mode === 'analog' ? 'analog' : 'modular';
      var cnt = Number(parsed.count);
      var count = (cnt === 3 || cnt === 4 || cnt === 6) ? cnt : 6;
      var Telemetry = getE46().Telemetry;
      var catalog = Telemetry && Telemetry.PID_CATALOG ? Telemetry.PID_CATALOG : null;
      var slots = [];
      for (var i = 0; i < 6; i++) {
        var cand = Array.isArray(parsed.slots) && typeof parsed.slots[i] === 'string' ? parsed.slots[i].trim() : '';
        slots.push((cand && (!catalog || catalog[cand])) ? cand : DEFAULT_ANALOG_SLOTS[i]);
      }
      return { mode: mode, count: count, slots: slots };
    } catch (_) {
      return fallback;
    }
  }

  function saveAnalogCfg(cfg) {
    try { window.localStorage.setItem(ANALOG_CFG_KEY, JSON.stringify(cfg)); } catch (_) {}
  }

  var state = {
    activeScreen: 'cockpit',
    rideSubTab: 'drag', // 'drag' | 'map'
    islandMode: loadIslandMode(),
    analogCfg: loadAnalogCfg(),
    analogSwapSlot: null,
    analogGridBuiltKey: '',
    customPalettes: loadCustomPalettes(),
    manualSelection: loadSavedThemeSelection(),
    appliedThemeKey: 'oem-night',
    themePopoverOpen: false,
    paletteEditId: null,
    paletteBackupSelection: null,
    palettePreviewActive: false,
    customPalettesUiSig: '',
    editMode: { cockpit: false, telemetry: false },
    modalTargetScreen: 'cockpit',
    modalEditId: null,
    modalDraft: { pid: 'boostBar', style: 'digital', size: '1x1', warnThreshold: 1.5, title: '' },
    peakHoldVisible: true,
    lastDtcCount: 0,
    demoControlMode: 'auto',
    tempTestMode: 'normal',
    boostLeakTestActive: false,
    prevShiftFlashing: false,
    lastShiftBeepMs: 0,
    lastEnriched: null,
    lastSafety: null,
    widgetSignature: { cockpit: '', telemetry: '' },
    activeTripId: null,
    activeTripData: null,
    tripTileStyle: 'dark',
    tripMetric: 'speed',
    countdown: { active: false, step: 0, timers: [] }
  };

  var dom = {};

  function cacheDom() {
    dom.html = document.documentElement;
    dom.metaThemeColor = document.querySelector('meta[name="theme-color"]');

    dom.btnHeaderGarage = document.getElementById('btn-header-garage');
    dom.headerCarName = document.getElementById('header-car-name');
    dom.headerCarSub = document.getElementById('header-car-sub');

    dom.topStatusBtn = document.getElementById('btn-top-status');
    dom.topStatusText = document.getElementById('top-status-text');
    dom.cornerThermalPill = document.getElementById('corner-thermal-pill');
    dom.cornerTempVal = document.getElementById('corner-temp-val');
    dom.cornerTempLabel = document.getElementById('corner-temp-label');

    dom.themePickerWrap = document.querySelector('.theme-picker-wrap');
    dom.themePickerBtn = document.getElementById('btn-theme-picker');
    dom.themeSwitchName = document.getElementById('theme-switch-name');
    dom.themePopover = document.getElementById('theme-popover');
    dom.themeOptions = Array.prototype.slice.call(document.querySelectorAll('[data-theme-option]'));
    dom.popoverCustomPalettes = document.getElementById('popover-custom-palettes');
    dom.btnPopoverNewPalette = document.getElementById('btn-popover-new-palette');

    dom.safetyBanner = document.getElementById('safety-banner');
    dom.safetyBannerBadge = document.getElementById('safety-banner-badge');
    dom.safetyBannerMsg = document.getElementById('safety-banner-msg');

    dom.navButtons = Array.prototype.slice.call(document.querySelectorAll('[data-nav]'));
    dom.navInlineTelemetry = document.getElementById('nav-inline-telemetry');
    dom.navBottomTelemetry = document.getElementById('nav-bottom-telemetry');
    dom.screens = {
      cockpit: document.getElementById('screen-cockpit'),
      alldata: document.getElementById('screen-alldata'),
      drag: document.getElementById('screen-drag'),
      telemetry: document.getElementById('screen-telemetry'),
      diagnostics: document.getElementById('screen-diagnostics')
    };

    // Cockpit
    dom.shiftPanel = document.getElementById('shift-light-panel');
    dom.shiftLimitVal = document.getElementById('cockpit-shift-limit');
    dom.shiftStrip = document.getElementById('shift-light-strip');
    dom.shiftSegs = Array.prototype.slice.call(document.querySelectorAll('#shift-light-strip .shift-seg'));
    dom.btnKokpitModular = document.getElementById('btn-kokpit-mode-modular');
    dom.btnKokpitAnalog = document.getElementById('btn-kokpit-mode-analog');
    dom.btnCockpitRec = document.getElementById('btn-cockpit-rec');
    dom.cockpitModularControls = document.getElementById('cockpit-modular-controls');
    dom.cockpitAnalogControls = document.getElementById('cockpit-analog-controls');
    dom.analogCountBtns = Array.prototype.slice.call(document.querySelectorAll('[data-analog-count]'));
    dom.cockpitAnalogGear = document.getElementById('cockpit-analog-gear');
    dom.cockpitAnalogGrid = document.getElementById('cockpit-analog-grid');
    dom.cockpitWidgetsGrid = document.getElementById('cockpit-widgets-grid');
    dom.cockpitEditHint = document.getElementById('cockpit-edit-hint');
    dom.btnEditCockpit = document.getElementById('btn-edit-cockpit');
    dom.btnResetCockpit = document.getElementById('btn-reset-cockpit');
    dom.btnAddCockpit = document.getElementById('btn-add-widget-cockpit');

    // All Data
    dom.alldataGrid = document.getElementById('alldata-master-grid');
    dom.alldataSubtitle = document.getElementById('alldata-subtitle');
    dom.btnAlldataPeakToggle = document.getElementById('btn-alldata-peak-toggle');
    dom.btnAlldataResetPeaks = document.getElementById('btn-alldata-reset-peaks');
    dom.adRpm = document.getElementById('ad-rpm');
    dom.adSpeed = document.getElementById('ad-speed');
    dom.adBoost = document.getElementById('ad-boost');
    dom.adTargetActual = document.getElementById('ad-target-actual');
    dom.adCoolant = document.getElementById('ad-coolant');
    dom.adMaf = document.getElementById('ad-maf');
    dom.adVoltage = document.getElementById('ad-voltage');
    dom.adPower = document.getElementById('ad-power');
    dom.adNm = document.getElementById('ad-nm');
    dom.adGear = document.getElementById('ad-gear');
    dom.adGearUnit = document.getElementById('ad-gear-unit');
    dom.adFuel = document.getElementById('ad-fuel');
    dom.adGforce = document.getElementById('ad-gforce');
    dom.adEcuUnit = document.getElementById('ad-ecu-unit');
    dom.adEngineStatus = document.getElementById('ad-engine-status');
    dom.adEngineDetail = document.getElementById('ad-engine-detail');
    dom.adPeakRpm = document.getElementById('ad-peak-rpm');
    dom.adPeakSpeed = document.getElementById('ad-peak-speed');
    dom.adPeakBoost = document.getElementById('ad-peak-boost');
    dom.adPeakTarget = document.getElementById('ad-peak-target');
    dom.adPeakCoolant = document.getElementById('ad-peak-coolant');
    dom.adPeakMaf = document.getElementById('ad-peak-maf');
    dom.adPeakVoltage = document.getElementById('ad-peak-voltage');
    dom.adPeakKw = document.getElementById('ad-peak-kw');
    dom.adPeakNm = document.getElementById('ad-peak-nm');
    dom.adPeakGear = document.getElementById('ad-peak-gear');
    dom.adPeakFuel = document.getElementById('ad-peak-fuel');
    dom.adPeakGforce = document.getElementById('ad-peak-gforce');

    // Jízda (Drag Race + Trasy & Mapa)
    dom.btnRideSubDrag = document.getElementById('btn-ride-sub-drag');
    dom.btnRideSubMap = document.getElementById('btn-ride-sub-map');
    dom.btnTripRec = document.getElementById('btn-trip-rec');
    dom.tripRecLive = document.getElementById('trip-rec-live');
    dom.btnDemoTouge = document.getElementById('btn-demo-touge');
    dom.rideSubviewDrag = document.getElementById('ride-subview-drag');
    dom.rideSubviewMap = document.getElementById('ride-subview-map');

    dom.semaLamps = Array.prototype.slice.call(document.querySelectorAll('#drag-semaphore .sema-lamp'));
    dom.dragStateBadge = document.getElementById('drag-state-badge');
    dom.dragLiveTimer = document.getElementById('drag-live-timer');
    dom.dragStageSubline = document.getElementById('drag-stage-subline');
    dom.dragLiveSpeed = document.getElementById('drag-live-speed');
    dom.dragLiveRpm = document.getElementById('drag-live-rpm');
    dom.btnDragCountdown = document.getElementById('btn-drag-countdown');
    dom.btnDragReset = document.getElementById('btn-drag-reset');
    dom.btnDragClearBests = document.getElementById('btn-drag-clear-bests');
    dom.splitCard50 = document.getElementById('split-card-50');
    dom.splitCard100 = document.getElementById('split-card-100');
    dom.splitCardQuarter = document.getElementById('split-card-quarter');
    dom.dragSplit50 = document.getElementById('drag-split-50');
    dom.dragSplit100 = document.getElementById('drag-split-100');
    dom.dragSplitQuarter = document.getElementById('drag-split-quarter');
    dom.best050 = document.getElementById('best-0-50');
    dom.best0100 = document.getElementById('best-0-100');
    dom.bestQuarter = document.getElementById('best-quarter');
    dom.bestTrap = document.getElementById('best-trap');

    // Trip Map Viewer & Logbook
    dom.tripMapTitle = document.getElementById('trip-map-title');
    dom.tripMapMeta = document.getElementById('trip-map-meta');
    dom.btnTripRefineAlt = document.getElementById('btn-trip-refine-alt');
    dom.btnTripGpx = document.getElementById('btn-trip-gpx');
    dom.btnTripCsv = document.getElementById('btn-trip-csv');
    dom.tripTileChips = document.getElementById('trip-tile-chips');
    dom.tripMetricChips = document.getElementById('trip-metric-chips');
    dom.btnTripMetricBoost = document.getElementById('btn-trip-metric-boost');
    dom.tripPoiRow = document.getElementById('trip-poi-row');
    dom.tripLeafletMap = document.getElementById('trip-leaflet-map');
    dom.tripElevationWrap = document.getElementById('trip-elevation-wrap');
    dom.tripLogbookList = document.getElementById('trip-logbook-list');

    // Turbo & Telemetry
    dom.cardBoostTelemetry = document.getElementById('card-boost-telemetry');
    dom.cardMafIntake = document.getElementById('card-maf-intake');
    dom.telIntakeTitle = document.getElementById('tel-intake-title');
    dom.telMafBlock = document.getElementById('tel-maf-block');
    dom.telBoostPeak = document.getElementById('tel-boost-peak');
    dom.telBoostVal = document.getElementById('tel-boost-val');
    dom.telTargetActual = document.getElementById('tel-target-actual');
    dom.telTurboLag = document.getElementById('tel-turbo-lag');
    dom.telBoostHalfgauge = document.getElementById('tel-boost-halfgauge');
    dom.telLagTag = document.getElementById('tel-lag-tag');
    dom.telPowerKw = document.getElementById('tel-power-kw');
    dom.telPowerHp = document.getElementById('tel-power-hp');
    dom.telTorqueNm = document.getElementById('tel-torque-nm');
    dom.telFuelL100 = document.getElementById('tel-fuel-l100');
    dom.telLoadVal = document.getElementById('tel-load-val');
    dom.telMafGs = document.getElementById('tel-maf-gs');
    dom.telCoolantC = document.getElementById('tel-coolant-c');
    dom.cardBoostLeak = document.getElementById('card-boost-leak');
    dom.leakStatusTag = document.getElementById('leak-status-tag');
    dom.leakMessage = document.getElementById('leak-message');
    dom.leakCompare = document.getElementById('leak-compare');
    dom.leakDeficit = document.getElementById('leak-deficit');
    dom.leakHints = document.getElementById('leak-hints');
    dom.bbSummaryLine = document.getElementById('bb-summary-line');
    dom.bbLegendSecond = document.getElementById('bb-legend-second');
    dom.blackboxDualSvg = document.getElementById('blackbox-dual-svg');
    dom.btnExportCsv = document.getElementById('btn-export-csv');
    dom.telemetryWidgetsGrid = document.getElementById('telemetry-widgets-grid');
    dom.telemetryEditHint = document.getElementById('telemetry-edit-hint');
    dom.btnEditTelemetry = document.getElementById('btn-edit-telemetry');
    dom.btnResetTelemetry = document.getElementById('btn-reset-telemetry');
    dom.btnAddTelemetry = document.getElementById('btn-add-widget-telemetry');

    // Garage & Diagnostics
    dom.cardGarage = document.getElementById('card-garage');
    dom.garageActiveBadge = document.getElementById('garage-active-badge');
    dom.garageVehicleSelect = document.getElementById('garage-vehicle-select');
    dom.btnGarageDelete = document.getElementById('btn-garage-delete');
    dom.garageVinInput = document.getElementById('garage-vin-input');
    dom.btnGarageDecodeVin = document.getElementById('btn-garage-decode-vin');
    dom.btnGarageObdVin = document.getElementById('btn-garage-obd-vin');
    dom.garageVinStatus = document.getElementById('garage-vin-status');
    dom.garageEditName = document.getElementById('garage-edit-name');
    dom.garageEditFuel = document.getElementById('garage-edit-fuel');
    dom.garageEditTurbo = document.getElementById('garage-edit-turbo');
    dom.garageEditDisp = document.getElementById('garage-edit-disp');
    dom.garageEditRpmMax = document.getElementById('garage-edit-rpmmax');
    dom.garageEditShiftRpm = document.getElementById('garage-edit-shiftrpm');
    dom.btnGarageSave = document.getElementById('btn-garage-save');
    dom.garagePidsBadges = document.getElementById('garage-pids-badges');

    dom.dtcCardTitle = document.getElementById('dtc-card-title');
    dom.diagConnDetail = document.getElementById('diag-conn-detail');
    dom.diagConnBadge = document.getElementById('diag-conn-badge');
    dom.btnBleConnect = document.getElementById('btn-ble-connect');
    dom.btnToggleDemo = document.getElementById('btn-toggle-demo');
    dom.btnToggleWakeLock = document.getElementById('btn-toggle-wakelock');
    dom.btnToggleAudio = document.getElementById('btn-toggle-audio');
    dom.btnToggleAutoBov = document.getElementById('btn-toggle-autobov');
    dom.btnToggleIsland = document.getElementById('btn-toggle-island');
    dom.btnGforcePerm = document.getElementById('btn-gforce-perm');
    dom.btnGforceReset = document.getElementById('btn-gforce-reset');
    dom.btnReadDtc = document.getElementById('btn-read-dtc');
    dom.btnClearDtc = document.getElementById('btn-clear-dtc');
    dom.dtcSummaryMeta = document.getElementById('dtc-summary-meta');
    dom.dtcList = document.getElementById('dtc-list');

    dom.btnOpenPaletteStudio = document.getElementById('btn-open-palette-studio');
    dom.diagCustomPalettesList = document.getElementById('diag-custom-palettes-list');

    dom.limitColdTemp = document.getElementById('limit-cold-temp');
    dom.limitColdRpm = document.getElementById('limit-cold-rpm');
    dom.limitOverheat = document.getElementById('limit-overheat');
    dom.limitShiftRpm = document.getElementById('limit-shift-rpm');
    dom.limitLeakDrop = document.getElementById('limit-leak-drop');
    dom.btnSaveLimits = document.getElementById('btn-save-limits');

    dom.cardSimulator = document.getElementById('card-simulator');
    dom.btnDemoCarE46 = document.getElementById('btn-demo-car-e46');
    dom.btnDemoCarJimny = document.getElementById('btn-demo-car-jimny');
    dom.btnSimTouge = document.getElementById('btn-sim-touge');
    dom.btnSimModeAuto = document.getElementById('btn-sim-mode-auto');
    dom.btnSimModeManual = document.getElementById('btn-sim-mode-manual');
    dom.btnSimLaunch = document.getElementById('btn-sim-launch');
    dom.simSlidersWrap = document.getElementById('sim-manual-sliders');
    dom.simRpm = document.getElementById('sim-rpm');
    dom.simSpeed = document.getElementById('sim-speed');
    dom.simBoost = document.getElementById('sim-boost');
    dom.simCoolant = document.getElementById('sim-coolant');
    dom.simMaf = document.getElementById('sim-maf');
    dom.simVoltage = document.getElementById('sim-voltage');
    dom.simValRpm = document.getElementById('sim-val-rpm');
    dom.simValSpeed = document.getElementById('sim-val-speed');
    dom.simValBoost = document.getElementById('sim-val-boost');
    dom.simValCoolant = document.getElementById('sim-val-coolant');
    dom.simValMaf = document.getElementById('sim-val-maf');
    dom.simValVoltage = document.getElementById('sim-val-voltage');

    dom.btnTestShift = document.getElementById('btn-test-shift');
    dom.btnTestBov = document.getElementById('btn-test-bov');
    dom.btnTestTemp = document.getElementById('btn-test-temp');
    dom.btnTestLeak = document.getElementById('btn-test-leak');
    dom.btnTestDtc = document.getElementById('btn-test-dtc');

    // Modals
    dom.modalAddWidget = document.getElementById('modal-add-widget');
    dom.modalAddTitle = document.getElementById('modal-add-title');
    dom.modalAddSubtitle = document.getElementById('modal-add-subtitle');
    dom.modalPidGrid = document.getElementById('modal-pid-grid');
    dom.modalStyleChips = document.getElementById('modal-style-chips');
    dom.modalSizeChips = document.getElementById('modal-size-chips');
    dom.modalWarnInput = document.getElementById('modal-warn-input');
    dom.modalTitleInput = document.getElementById('modal-title-input');
    dom.btnCloseAddModal = document.getElementById('btn-close-add-modal');
    dom.btnCancelAddWidget = document.getElementById('btn-cancel-add-widget');
    dom.btnSaveWidget = document.getElementById('btn-save-widget');

    dom.modalPaletteStudio = document.getElementById('modal-palette-studio');
    dom.modalPaletteTitle = document.getElementById('modal-palette-title');
    dom.paletteNameInput = document.getElementById('palette-name-input');
    dom.paletteColBg = document.getElementById('palette-col-bg');
    dom.paletteColPanel = document.getElementById('palette-col-panel');
    dom.paletteColAccent = document.getElementById('palette-col-accent');
    dom.paletteColText = document.getElementById('palette-col-text');
    dom.paletteColAlarm = document.getElementById('palette-col-alarm');
    dom.btnClosePaletteModal = document.getElementById('btn-close-palette-modal');
    dom.btnCancelPalette = document.getElementById('btn-cancel-palette');
    dom.btnDeletePalette = document.getElementById('btn-delete-palette');
    dom.btnSavePalette = document.getElementById('btn-save-palette');

    dom.modalConfirmClear = document.getElementById('modal-confirm-clear-dtc');
    dom.btnCloseClearModal = document.getElementById('btn-close-clear-modal');
    dom.btnCancelClearDtc = document.getElementById('btn-cancel-clear-dtc');
    dom.btnConfirmClearDtc = document.getElementById('btn-confirm-clear-dtc');

    dom.modalSwapAnalog = document.getElementById('modal-swap-analog-pid');
    dom.modalSwapAnalogGrid = document.getElementById('modal-swap-analog-grid');
    dom.btnCloseSwapAnalog = document.getElementById('btn-close-swap-analog');
    dom.btnCancelSwapAnalog = document.getElementById('btn-cancel-swap-analog');
  }

  // ---------------------------------------------------------------------------
  // GARAGE, MULTI-CAR PROFILE & DYNAMIC SENSOR CAPABILITIES (C + A + E)
  // ---------------------------------------------------------------------------
  function getCap() {
    var Garage = getE46().Garage;
    if (Garage && typeof Garage.getCapabilities === 'function') {
      return Garage.getCapabilities();
    }
    return {
      hasRpm: true, hasSpeed: true, hasCoolant: true, hasMap: true,
      hasMaf: true, hasVoltage: true, hasTurbo: true, hasPower: true,
      hasFuel: true, hasGear: true, fuelType: 'diesel',
      vehicle: { id: 'preset_bmw_e46', name: 'BMW E46 318d', subtitle: 'M47N · DDE 5.0', hasTurbo: true, fuelType: 'diesel', rpmMax: 5200, shiftRpm: 4450 }
    };
  }

  function isPidAvailable(pidId) {
    var Garage = getE46().Garage;
    if (Garage && typeof Garage.isPidAvailable === 'function') {
      return Garage.isPidAvailable(pidId);
    }
    return true;
  }

  function syncGarageAndCapabilitiesUI() {
    var E46 = getE46();
    var cap = getCap();
    var veh = cap.vehicle;

    if (E46.Telemetry && typeof E46.Telemetry.setVehicleProfile === 'function') {
      E46.Telemetry.setVehicleProfile(veh, cap);
    }

    // Header vehicle badge
    if (dom.headerCarName) dom.headerCarName.textContent = veh.name || 'Vozidlo';
    if (dom.headerCarSub) dom.headerCarSub.textContent = veh.subtitle || '';

    // Nav tab label: Turbo vs Telemetrie
    var telLabel = cap.hasTurbo ? 'Turbo' : 'Telemetrie';
    if (dom.navInlineTelemetry) dom.navInlineTelemetry.textContent = telLabel;
    if (dom.navBottomTelemetry) dom.navBottomTelemetry.textContent = telLabel;

    // All Data dynamic hiding
    if (dom.alldataGrid) {
      var toggleCard = function (master, show) {
        var el = dom.alldataGrid.querySelector('[data-master="' + master + '"]');
        if (el) el.classList.toggle('is-hidden', !show);
      };
      toggleCard('boostBar', cap.hasTurbo);
      toggleCard('targetVsActual', cap.hasTurbo);
      toggleCard('mafGs', cap.hasMaf);
      toggleCard('coolantC', cap.hasCoolant);
      toggleCard('speed', cap.hasSpeed);
      toggleCard('rpm', cap.hasRpm);
    }
    if (dom.adGearUnit) dom.adGearUnit.textContent = (veh.gearRatios ? veh.gearRatios.length : 5) + 'M';
    if (dom.adEcuUnit) dom.adEcuUnit.textContent = veh.id === 'preset_bmw_e46' ? 'DDE 5.0' : 'OBD-II';
    if (dom.alldataSubtitle) {
      dom.alldataSubtitle.textContent = veh.name + ' · ' + (cap.hasTurbo ? 'Turbo' : 'Atmosféra') + ' · ' + (cap.fuelType === 'gasoline' ? 'Benzín' : 'Diesel');
    }

    // Telemetry screen dynamic hiding
    if (dom.cardBoostTelemetry) dom.cardBoostTelemetry.classList.toggle('is-hidden', !cap.hasTurbo);
    if (dom.cardBoostLeak) dom.cardBoostLeak.classList.toggle('is-hidden', !cap.hasTurbo);
    if (dom.telMafBlock) dom.telMafBlock.classList.toggle('is-hidden', !cap.hasMaf);
    if (dom.telIntakeTitle) dom.telIntakeTitle.textContent = cap.hasMaf ? 'MAF & Teplota' : 'Chlazení motoru';
    if (dom.bbLegendSecond) {
      dom.bbLegendSecond.innerHTML = cap.hasTurbo
        ? '<i class="legend-dot legend-boost"></i>Boost BAR'
        : '<i class="legend-dot legend-boost"></i>Rychlost km/h';
    }

    // Diagnostics / Audio dynamic hiding
    if (dom.btnToggleAutoBov) dom.btnToggleAutoBov.classList.toggle('is-hidden', !cap.hasTurbo);
    if (dom.btnTestBov) dom.btnTestBov.classList.toggle('is-hidden', !cap.hasTurbo);
    if (dom.btnTestLeak) dom.btnTestLeak.classList.toggle('is-hidden', !cap.hasTurbo);
    if (dom.btnTripMetricBoost) dom.btnTripMetricBoost.classList.toggle('is-hidden', !cap.hasTurbo);
    if (dom.dtcCardTitle) dom.dtcCardTitle.textContent = veh.id === 'preset_bmw_e46' ? 'DTC Fault Codes (DDE 5.0)' : 'DTC Fault Codes (OBD-II)';

    // Demo simulator slider range & buttons
    if (dom.simRpm) dom.simRpm.max = String(veh.rpmMax || 7500);
    if (dom.btnDemoCarE46) dom.btnDemoCarE46.classList.toggle('is-on', veh.id === 'preset_bmw_e46');
    if (dom.btnDemoCarJimny) dom.btnDemoCarJimny.classList.toggle('is-on', veh.id === 'preset_suzuki_jimny');

    // Sync Diagnostics shiftRpm limit with vehicle preset if switching
    if (dom.shiftLimitVal && veh.shiftRpm) {
      dom.shiftLimitVal.textContent = String(veh.shiftRpm);
    }

    // Render Garage UI
    renderGaragePanel(veh, cap);

    // Rebuild widgets/analog dials cleanly to reflect hidden unsupported PIDs
    state.analogGridBuiltKey = '';
    syncWidgetsStructure('cockpit', true);
    syncWidgetsStructure('telemetry', true);
    if (state.analogCfg.mode === 'analog') {
      ensureAnalogGridBuilt();
      renderAnalogDials(state.lastEnriched, E46.Diagnostics ? E46.Diagnostics.getLimits() : null, state.lastSafety);
    }
  }

  function renderGaragePanel(veh, cap) {
    var Garage = getE46().Garage;
    if (!Garage || !dom.garageVehicleSelect) return;

    var list = Garage.getVehicles();
    dom.garageVehicleSelect.innerHTML = list.map(function (v) {
      return '<option value="' + escapeHtml(v.id) + '"' + (v.id === veh.id ? ' selected' : '') + '>' +
        escapeHtml(v.name + (v.vin ? ' (' + v.vin.slice(-6) + ')' : '')) +
      '</option>';
    }).join('');

    if (dom.btnGarageDelete) {
      dom.btnGarageDelete.classList.toggle('is-hidden', Boolean(veh.isPreset) || list.length <= 1);
    }
    if (dom.garageActiveBadge) {
      dom.garageActiveBadge.textContent = (cap.hasTurbo ? 'TURBO ' : 'ATMO ') + (cap.fuelType === 'gasoline' ? 'BENZÍN' : 'DIESEL');
      dom.garageActiveBadge.className = 'status-tag ' + (cap.hasTurbo ? 'tag-warn' : 'tag-ok');
    }
    if (dom.garageVinInput && veh.vin && document.activeElement !== dom.garageVinInput) {
      dom.garageVinInput.value = veh.vin;
    }

    if (dom.garageEditName) dom.garageEditName.value = veh.name || '';
    if (dom.garageEditFuel) dom.garageEditFuel.value = veh.fuelType || 'diesel';
    if (dom.garageEditTurbo) dom.garageEditTurbo.value = veh.hasTurbo ? '1' : '0';
    if (dom.garageEditDisp) dom.garageEditDisp.value = veh.displacementL || 2.0;
    if (dom.garageEditRpmMax) dom.garageEditRpmMax.value = veh.rpmMax || 5200;
    if (dom.garageEditShiftRpm) dom.garageEditShiftRpm.value = veh.shiftRpm || 4450;

    if (dom.garagePidsBadges) {
      var checks = [
        ['RPM (010C)', cap.hasRpm],
        ['SPEED (010D)', cap.hasSpeed],
        ['VODA (0105)', cap.hasCoolant],
        ['MAP (010B)', cap.hasMap],
        ['TURBO', cap.hasTurbo],
        ['MAF (0110)', cap.hasMaf],
        ['NAPĚTÍ', cap.hasVoltage],
        ['G-FORCE', true]
      ];
      dom.garagePidsBadges.innerHTML = checks.map(function (item) {
        return '<span class="pid-cap-badge ' + (item[1] ? 'is-ok' : 'is-off') + '">' + escapeHtml(item[0]) + '</span>';
      }).join('');
    }
  }

  // ---------------------------------------------------------------------------
  // THEMES & CUSTOM PALETTE STUDIO
  // ---------------------------------------------------------------------------
  function findCustomPaletteById(id) {
    for (var i = 0; i < state.customPalettes.length; i++) {
      if (state.customPalettes[i].id === id) return state.customPalettes[i];
    }
    return null;
  }

  function clearCustomPaletteVars() {
    var props = ['--bg-main', '--bg-panel', '--accent-primary', '--text-main', '--alarm-color', '--accent-secondary', '--accent-contrast', '--warn'];
    for (var i = 0; i < props.length; i++) dom.html.style.removeProperty(props[i]);
  }

  function applyPaletteVars(pal) {
    var bgMain = sanitizeHexColor(pal.bgMain, '#080808');
    var bgPanel = sanitizeHexColor(pal.bgPanel, '#141414');
    var accent = sanitizeHexColor(pal.accentPrimary, '#FF7B00');
    var textMain = sanitizeHexColor(pal.textMain, '#F2F2F0');
    var alarm = sanitizeHexColor(pal.alarmColor, '#FF1E00');

    dom.html.style.setProperty('--bg-main', bgMain);
    dom.html.style.setProperty('--bg-panel', bgPanel);
    dom.html.style.setProperty('--accent-primary', accent);
    dom.html.style.setProperty('--accent-secondary', accent);
    dom.html.style.setProperty('--text-main', textMain);
    dom.html.style.setProperty('--alarm-color', alarm);
    dom.html.style.setProperty('--warn', alarm);
    dom.html.style.setProperty('--accent-contrast', computeContrastText(accent));
  }

  function applyIslandMode() {
    var isExtra = state.islandMode === 'extra';
    dom.html.classList.toggle('island-safe-extra', isExtra);
    if (dom.btnToggleIsland) {
      dom.btnToggleIsland.textContent = 'Dynamic Island: ' + (isExtra ? 'EXTRA' : 'AUTO');
      dom.btnToggleIsland.classList.toggle('is-on', isExtra);
    }
  }

  function applyEffectiveTheme(dragState) {
    var prevThemeKey = state.appliedThemeKey;
    var isDragSub = state.activeScreen === 'drag' && state.rideSubTab === 'drag';
    var dragActive = isDragSub || state.countdown.active || dragState === 'armed' || dragState === 'running';

    if (dragActive) {
      clearCustomPaletteVars();
      dom.html.setAttribute('data-theme', 'drag-race');
      state.appliedThemeKey = 'drag-race';
      dom.themeSwitchName.textContent = THEME_LABELS['drag-race'];
      if (dom.metaThemeColor) dom.metaThemeColor.setAttribute('content', THEME_META_COLORS['drag-race']);
    } else if (state.palettePreviewActive) {
      return;
    } else if (state.manualSelection.indexOf('custom:') === 0) {
      var customId = state.manualSelection.slice(7);
      var pal = findCustomPaletteById(customId);
      if (pal) {
        dom.html.setAttribute('data-theme', 'custom');
        applyPaletteVars(pal);
        state.appliedThemeKey = state.manualSelection;
        dom.themeSwitchName.textContent = pal.name;
        if (dom.metaThemeColor) dom.metaThemeColor.setAttribute('content', pal.bgMain);
      } else {
        state.manualSelection = 'oem-night';
        saveThemeSelection('oem-night');
        clearCustomPaletteVars();
        dom.html.setAttribute('data-theme', 'oem-night');
        state.appliedThemeKey = 'oem-night';
        dom.themeSwitchName.textContent = THEME_LABELS['oem-night'];
        if (dom.metaThemeColor) dom.metaThemeColor.setAttribute('content', THEME_META_COLORS['oem-night']);
      }
    } else {
      var preset = PRESET_THEMES.indexOf(state.manualSelection) !== -1 ? state.manualSelection : 'oem-night';
      clearCustomPaletteVars();
      dom.html.setAttribute('data-theme', preset);
      state.appliedThemeKey = preset;
      dom.themeSwitchName.textContent = THEME_LABELS[preset];
      if (dom.metaThemeColor) dom.metaThemeColor.setAttribute('content', THEME_META_COLORS[preset] || '#080808');
    }

    if (prevThemeKey !== state.appliedThemeKey) {
      state.analogGridBuiltKey = '';
    }

    dom.themeOptions.forEach(function (opt) {
      opt.classList.toggle('is-selected', opt.getAttribute('data-theme-option') === state.manualSelection);
    });
    renderCustomPalettesUI();
  }

  function renderCustomPalettesUI() {
    var sig = state.manualSelection + '::' + state.customPalettes.map(function (p) {
      return [p.id, p.name, p.bgMain, p.bgPanel, p.accentPrimary, p.textMain, p.alarmColor].join('|');
    }).join(';;');
    if (state.customPalettesUiSig === sig) return;
    state.customPalettesUiSig = sig;

    if (dom.popoverCustomPalettes) {
      dom.popoverCustomPalettes.innerHTML = state.customPalettes.map(function (pal) {
        var sel = state.manualSelection === 'custom:' + pal.id ? ' is-selected' : '';
        return (
          '<button type="button" class="theme-option' + sel + '" data-custom-palette-id="' + escapeHtml(pal.id) + '" role="menuitem">' +
            '<span class="theme-option-swatch" style="background:' + escapeHtml(pal.accentPrimary) + ';border-color:' + escapeHtml(pal.bgMain) + ';"></span>' +
            '<span class="theme-option-info"><strong>' + escapeHtml(pal.name) + '</strong><small>Vlastní paleta</small></span>' +
          '</button>'
        );
      }).join('');
    }

    if (dom.diagCustomPalettesList) {
      if (state.customPalettes.length === 0) {
        dom.diagCustomPalettesList.innerHTML = '<div class="empty-state">Zatím nemáte žádnou vlastní paletu. Klepněte na „+ Vlastní paleta“.</div>';
      } else {
        dom.diagCustomPalettesList.innerHTML = state.customPalettes.map(function (pal) {
          var active = state.manualSelection === 'custom:' + pal.id;
          return (
            '<div class="custom-palette-row' + (active ? ' is-active' : '') + '" data-pal-id="' + escapeHtml(pal.id) + '">' +
              '<div><strong>' + escapeHtml(pal.name) + '</strong>' +
                '<div class="palette-swatches-mini">' +
                  '<span class="swatch-chip" style="background:' + escapeHtml(pal.bgMain) + '"></span>' +
                  '<span class="swatch-chip" style="background:' + escapeHtml(pal.bgPanel) + '"></span>' +
                  '<span class="swatch-chip" style="background:' + escapeHtml(pal.accentPrimary) + '"></span>' +
                  '<span class="swatch-chip" style="background:' + escapeHtml(pal.textMain) + '"></span>' +
                  '<span class="swatch-chip" style="background:' + escapeHtml(pal.alarmColor) + '"></span>' +
                '</div>' +
              '</div>' +
              '<div class="palette-row-actions">' +
                '<button type="button" class="btn btn-secondary" data-pal-action="select">' + (active ? 'Aktivní' : 'Použít') + '</button>' +
                '<button type="button" class="btn btn-ghost" data-pal-action="edit">✎</button>' +
                '<button type="button" class="btn btn-danger" data-pal-action="delete">✕</button>' +
              '</div>' +
            '</div>'
          );
        }).join('');
      }
    }
  }

  function setThemePopoverOpen(open) {
    state.themePopoverOpen = Boolean(open);
    dom.themePopover.classList.toggle('is-hidden', !state.themePopoverOpen);
    dom.themePickerBtn.setAttribute('aria-expanded', state.themePopoverOpen ? 'true' : 'false');
  }

  function selectThemeOrCustom(selectionKey) {
    state.manualSelection = selectionKey;
    saveThemeSelection(selectionKey);
    setThemePopoverOpen(false);
    if (state.activeScreen === 'drag' && state.rideSubTab === 'drag') {
      switchScreen('cockpit');
    } else {
      applyEffectiveTheme(state.lastEnriched && state.lastEnriched.drag && state.lastEnriched.drag.state);
    }
  }

  function openPaletteStudio(editId) {
    setThemePopoverOpen(false);
    state.paletteBackupSelection = state.manualSelection;
    state.paletteEditId = editId || null;
    state.palettePreviewActive = true;

    var existing = editId ? findCustomPaletteById(editId) : null;
    dom.modalPaletteTitle.textContent = existing ? 'Upravit vlastní paletu' : 'Nová vlastní paleta';
    dom.btnDeletePalette.classList.toggle('is-hidden', !existing);

    dom.paletteNameInput.value = existing ? existing.name : 'Moje paleta';
    dom.paletteColBg.value = existing ? existing.bgMain : '#080808';
    dom.paletteColPanel.value = existing ? existing.bgPanel : '#141414';
    dom.paletteColAccent.value = existing ? existing.accentPrimary : '#FF7B00';
    dom.paletteColText.value = existing ? existing.textMain : '#F2F2F0';
    dom.paletteColAlarm.value = existing ? existing.alarmColor : '#FF1E00';

    previewPaletteDraft();
    dom.modalPaletteStudio.classList.remove('is-hidden');
  }

  function previewPaletteDraft() {
    state.palettePreviewActive = true;
    dom.html.setAttribute('data-theme', 'custom');
    applyPaletteVars({
      bgMain: sanitizeHexColor(dom.paletteColBg.value, '#080808'),
      bgPanel: sanitizeHexColor(dom.paletteColPanel.value, '#141414'),
      accentPrimary: sanitizeHexColor(dom.paletteColAccent.value, '#FF7B00'),
      textMain: sanitizeHexColor(dom.paletteColText.value, '#F2F2F0'),
      alarmColor: sanitizeHexColor(dom.paletteColAlarm.value, '#FF1E00')
    });
  }

  function closePaletteStudio(restoreBackup) {
    dom.modalPaletteStudio.classList.add('is-hidden');
    state.palettePreviewActive = false;
    if (restoreBackup && state.paletteBackupSelection) state.manualSelection = state.paletteBackupSelection;
    state.paletteEditId = null;
    state.paletteBackupSelection = null;
    applyEffectiveTheme(state.lastEnriched && state.lastEnriched.drag && state.lastEnriched.drag.state);
  }

  function savePaletteFromStudio() {
    var name = dom.paletteNameInput.value.trim() || 'Vlastní paleta';
    var entry = {
      id: state.paletteEditId || ('pal_' + Date.now().toString(36)),
      name: name.slice(0, 24),
      bgMain: sanitizeHexColor(dom.paletteColBg.value, '#080808'),
      bgPanel: sanitizeHexColor(dom.paletteColPanel.value, '#141414'),
      accentPrimary: sanitizeHexColor(dom.paletteColAccent.value, '#FF7B00'),
      textMain: sanitizeHexColor(dom.paletteColText.value, '#F2F2F0'),
      alarmColor: sanitizeHexColor(dom.paletteColAlarm.value, '#FF1E00')
    };

    var updated = false;
    for (var i = 0; i < state.customPalettes.length; i++) {
      if (state.customPalettes[i].id === entry.id) {
        state.customPalettes[i] = entry;
        updated = true;
        break;
      }
    }
    if (!updated) state.customPalettes.push(entry);
    saveCustomPalettes(state.customPalettes);
    state.manualSelection = 'custom:' + entry.id;
    saveThemeSelection(state.manualSelection);
    closePaletteStudio(false);
  }

  function deletePaletteById(id) {
    state.customPalettes = state.customPalettes.filter(function (p) { return p.id !== id; });
    saveCustomPalettes(state.customPalettes);
    if (state.manualSelection === 'custom:' + id || state.paletteBackupSelection === 'custom:' + id) {
      state.manualSelection = 'oem-night';
      state.paletteBackupSelection = 'oem-night';
      saveThemeSelection('oem-night');
    }
    if (!dom.modalPaletteStudio.classList.contains('is-hidden')) closePaletteStudio(false);
    else applyEffectiveTheme(state.lastEnriched && state.lastEnriched.drag && state.lastEnriched.drag.state);
  }

  // ---------------------------------------------------------------------------
  // NAVIGATION, RIDE SUB-TABS & ANALOG DIALS (ZERO-THRASH)
  // ---------------------------------------------------------------------------
  function syncCockpitActivePids() {
    var E46 = getE46();
    if (!E46.Core || typeof E46.Core.setActivePids !== 'function' || !E46.Telemetry) return;
    if (state.analogCfg.mode === 'analog') {
      var activeAnalog = ['gear'].concat(getVisibleAnalogSlots());
      E46.Core.setActivePids(activeAnalog);
      return;
    }
    var widgets = (E46.Telemetry.getWidgets('cockpit') || []).filter(function (w) { return isPidAvailable(w.pid); });
    E46.Core.setActivePids(widgets.map(function (w) { return w.pid; }));
  }

  function getVisibleAnalogSlots() {
    var fallbackPool = ['rpm', 'speed', 'coolantC', 'kw', 'nm', 'voltageV', 'fuelL100', 'gear'];
    var slots = state.analogCfg.slots.slice(0, state.analogCfg.count).map(function (pid) {
      if (isPidAvailable(pid)) return pid;
      for (var i = 0; i < fallbackPool.length; i++) {
        if (isPidAvailable(fallbackPool[i])) return fallbackPool[i];
      }
      return 'rpm';
    });
    return slots;
  }

  function syncKokpitModeUI() {
    var isAnalog = state.analogCfg.mode === 'analog';
    if (dom.btnKokpitModular) {
      dom.btnKokpitModular.classList.toggle('is-active', !isAnalog);
      dom.btnKokpitModular.setAttribute('aria-selected', isAnalog ? 'false' : 'true');
    }
    if (dom.btnKokpitAnalog) {
      dom.btnKokpitAnalog.classList.toggle('is-active', isAnalog);
      dom.btnKokpitAnalog.setAttribute('aria-selected', isAnalog ? 'true' : 'false');
    }
    if (dom.cockpitModularControls) dom.cockpitModularControls.classList.toggle('is-hidden', isAnalog);
    if (dom.cockpitAnalogControls) dom.cockpitAnalogControls.classList.toggle('is-hidden', !isAnalog);
    if (dom.cockpitWidgetsGrid) dom.cockpitWidgetsGrid.classList.toggle('is-hidden', isAnalog);
    if (dom.cockpitAnalogGrid) {
      dom.cockpitAnalogGrid.classList.toggle('is-hidden', !isAnalog);
      dom.cockpitAnalogGrid.setAttribute('data-count', String(state.analogCfg.count));
    }

    dom.analogCountBtns.forEach(function (btn) {
      btn.classList.toggle('is-active', Number(btn.getAttribute('data-analog-count')) === state.analogCfg.count);
    });

    if (isAnalog) {
      dom.cockpitEditHint.textContent = 'Klepnutím na budík změníš veličinu';
      ensureAnalogGridBuilt();
      renderAnalogDials(state.lastEnriched, getE46().Diagnostics ? getE46().Diagnostics.getLimits() : null, state.lastSafety);
    } else {
      syncWidgetsStructure('cockpit', true);
    }
    syncCockpitActivePids();
  }

  function ensureAnalogGridBuilt() {
    if (!dom.cockpitAnalogGrid) return;
    var count = state.analogCfg.count;
    var slots = getVisibleAnalogSlots();
    var cap = getCap();
    var buildKey = count + ':' + slots.join(',') + ':' + (cap.vehicle ? cap.vehicle.rpmMax : 5200);
    if (state.analogGridBuiltKey === buildKey && dom.cockpitAnalogGrid.children.length === count) return;
    state.analogGridBuiltKey = buildKey;

    var html = '';
    for (var i = 0; i < count; i++) {
      html += '<button type="button" class="analog-dial-card" data-analog-slot="' + i + '" data-pid="' + escapeHtml(slots[i]) + '" aria-label="Změnit veličinu budíku ' + (i + 1) + '"></button>';
    }
    dom.cockpitAnalogGrid.innerHTML = html;
  }

  function getAnalogDialWarnConfig(pid, val, limits) {
    var Telemetry = getE46().Telemetry;
    var meta = Telemetry && Telemetry.PID_CATALOG ? Telemetry.PID_CATALOG[pid] : null;
    if (!meta || val === null || val === undefined || !Number.isFinite(Number(val))) {
      return { warnThreshold: meta ? meta.defaultWarn : undefined, isWarn: false, warnText: '' };
    }
    var num = Number(val);
    var thr = meta.defaultWarn;
    var warnText = meta.warnDirection === 'low' ? 'NÍZKÁ HODNOTA' : 'LIMIT PŘEKROČEN';

    if (pid === 'rpm' && limits && Number.isFinite(Number(limits.shiftRpm))) {
      thr = Number(limits.shiftRpm);
      warnText = 'ŘAĎTE';
    } else if (pid === 'coolantC' && limits && Number.isFinite(Number(limits.overheatTemp))) {
      thr = Number(limits.overheatTemp);
      warnText = 'PŘEHŘÁTÍ';
    } else if (pid === 'boostBar') {
      warnText = 'VYSOKÝ TLAK';
    }

    var isWarn = meta.warnDirection === 'low' ? num <= thr : num >= thr;
    return { warnThreshold: thr, isWarn: isWarn, warnText: warnText };
  }

  function renderAnalogDials(enriched, limits, safety) {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry || !dom.cockpitAnalogGrid) return;
    ensureAnalogGridBuilt();

    var count = state.analogCfg.count;
    var slots = getVisibleAnalogSlots();
    var thermalAura = safety ? safety.thermalAura : '';
    var justWarmed = Boolean(safety && safety.justReachedReady);

    for (var i = 0; i < count; i++) {
      var pid = slots[i];
      var cardEl = dom.cockpitAnalogGrid.querySelector('[data-analog-slot="' + i + '"]');
      if (!cardEl) continue;

      var val = getWidgetValue(enriched, pid);
      var warnCfg = pid === 'gear'
        ? { warnThreshold: 7, isWarn: false, warnText: '' }
        : getAnalogDialWarnConfig(pid, val, limits);

      cardEl.classList.toggle('is-warn', warnCfg.isWarn);
      if (pid === 'coolantC' && thermalAura) {
        cardEl.setAttribute('data-thermal', thermalAura);
        if (justWarmed) {
          cardEl.classList.remove('just-warmed');
          void cardEl.offsetWidth;
          cardEl.classList.add('just-warmed');
        }
      } else {
        cardEl.removeAttribute('data-thermal');
      }

      if (typeof Telemetry.patchAnalogDialDOM === 'function') {
        Telemetry.patchAnalogDialDOM(cardEl, pid, val, warnCfg.isWarn, {
          compact: count >= 6,
          warnThreshold: warnCfg.warnThreshold,
          warnText: warnCfg.warnText,
          thermalAura: pid === 'coolantC' ? thermalAura : ''
        });
      }
    }
  }

  function openSwapAnalogPidModal(slotIdx) {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry || !Telemetry.PID_CATALOG || !dom.modalSwapAnalog) return;
    state.analogSwapSlot = slotIdx;
    var currentPid = state.analogCfg.slots[slotIdx] || DEFAULT_ANALOG_SLOTS[slotIdx];
    var keys = Object.keys(Telemetry.PID_CATALOG).filter(isPidAvailable);
    dom.modalSwapAnalogGrid.innerHTML = keys.map(function (key) {
      var meta = Telemetry.PID_CATALOG[key];
      var selected = key === currentPid ? ' is-selected' : '';
      return (
        '<button type="button" class="pid-card-btn' + selected + '" data-swap-pid="' + escapeHtml(key) + '">' +
          '<span class="pid-card-name">' + escapeHtml(meta.label) + '</span>' +
          '<span class="pid-card-unit tabular">' + escapeHtml(meta.shortLabel + (meta.unit ? ' (' + meta.unit + ')' : '')) + '</span>' +
        '</button>'
      );
    }).join('');
    dom.modalSwapAnalog.classList.remove('is-hidden');
  }

  function closeSwapAnalogPidModal() {
    state.analogSwapSlot = null;
    if (dom.modalSwapAnalog) dom.modalSwapAnalog.classList.add('is-hidden');
  }

  function switchRideSubTab(subTab) {
    state.rideSubTab = subTab === 'map' ? 'map' : 'drag';
    if (state.rideSubTab === 'map') cancelDragCountdown(true);

    if (dom.btnRideSubDrag) {
      dom.btnRideSubDrag.classList.toggle('is-active', state.rideSubTab === 'drag');
      dom.btnRideSubDrag.setAttribute('aria-selected', state.rideSubTab === 'drag' ? 'true' : 'false');
    }
    if (dom.btnRideSubMap) {
      dom.btnRideSubMap.classList.toggle('is-active', state.rideSubTab === 'map');
      dom.btnRideSubMap.setAttribute('aria-selected', state.rideSubTab === 'map' ? 'true' : 'false');
    }
    if (dom.rideSubviewDrag) dom.rideSubviewDrag.classList.toggle('is-hidden', state.rideSubTab !== 'drag');
    if (dom.rideSubviewMap) dom.rideSubviewMap.classList.toggle('is-hidden', state.rideSubTab !== 'map');

    var dragState = state.lastEnriched && state.lastEnriched.drag ? state.lastEnriched.drag.state : 'idle';
    applyEffectiveTheme(dragState);

    if (state.rideSubTab === 'map') {
      refreshTripLogbook();
    }
  }

  function switchScreen(target) {
    if (!dom.screens[target]) return;
    if (state.activeScreen === 'drag' && target !== 'drag') {
      cancelDragCountdown(true);
    }
    state.activeScreen = target;
    setThemePopoverOpen(false);

    Object.keys(dom.screens).forEach(function (key) {
      dom.screens[key].classList.toggle('is-active', key === target);
    });
    dom.navButtons.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-nav') === target);
    });

    var Core = getE46().Core;
    if (Core && typeof Core.setActiveTab === 'function') Core.setActiveTab(target);

    if (target === 'cockpit') {
      syncKokpitModeUI();
    } else if (target === 'telemetry') {
      syncWidgetsStructure('telemetry', true);
    } else if (target === 'drag' && state.rideSubTab === 'map') {
      refreshTripLogbook();
    }

    var dragState = state.lastEnriched && state.lastEnriched.drag ? state.lastEnriched.drag.state : 'idle';
    applyEffectiveTheme(dragState);

    if (state.lastEnriched && state.lastSafety) {
      renderTelemetryFrame(state.lastEnriched, state.lastSafety);
    } else if (target === 'drag') {
      renderDragBestsOnly();
    }
  }

  // ---------------------------------------------------------------------------
  // MODULAR WIDGETS (ZERO-THRASH + DYNAMIC SENSOR FILTERING)
  // ---------------------------------------------------------------------------
  function getWidgetValue(enriched, pid) {
    if (!enriched) return null;
    if (pid === 'kw') return enriched.power ? enriched.power.kw : 0;
    if (pid === 'nm') return enriched.power ? enriched.power.nm : 0;
    if (pid === 'fuelL100') return enriched.power ? enriched.power.fuelL100 : 0;
    if (pid === 'gForce') return enriched.gForce !== undefined ? enriched.gForce : 0;
    return enriched[pid];
  }

  function computeWidgetWarn(widget, value) {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry || !Telemetry.PID_CATALOG) return false;
    var meta = Telemetry.PID_CATALOG[widget.pid];
    if (!meta || value === null || value === undefined) return false;
    var numVal = widget.pid === 'gear' ? (value === 'N' ? 0 : Number(value)) : Number(value);
    if (!Number.isFinite(numVal)) return false;
    var thr = (widget.warnThreshold !== null && widget.warnThreshold !== undefined && widget.warnThreshold !== '' && Number.isFinite(Number(widget.warnThreshold)))
      ? Number(widget.warnThreshold)
      : meta.defaultWarn;
    return meta.warnDirection === 'low' ? numVal <= thr : numVal >= thr;
  }

  function findWidgetTile(grid, id) {
    var children = grid.children;
    for (var i = 0; i < children.length; i++) {
      if (children[i].getAttribute('data-widget-id') === id) return children[i];
    }
    return null;
  }

  function syncWidgetsStructure(screen, forceRebuild) {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry) return;

    var grid = screen === 'telemetry' ? dom.telemetryWidgetsGrid : dom.cockpitWidgetsGrid;
    if (!grid) return;

    var allWidgets = Telemetry.getWidgets(screen) || [];
    var widgets = allWidgets.filter(function (w) { return isPidAvailable(w.pid); });
    var sig = widgets.map(function (w) {
      return [w.id, w.pid, w.style, w.size, w.warnThreshold, w.title].join('|');
    }).join(';;');

    var editing = Boolean(state.editMode[screen]);
    grid.classList.toggle('is-editing', editing);

    if (screen === 'cockpit') {
      dom.btnEditCockpit.textContent = editing ? 'Hotovo' : 'Upravit';
      dom.btnEditCockpit.classList.toggle('is-on', editing);
      dom.btnResetCockpit.classList.toggle('is-hidden', !editing);
      if (state.analogCfg.mode === 'modular') {
        dom.cockpitEditHint.textContent = editing ? 'Upravte budík (✎), velikost (1x1/2x1/2x2), pořadí nebo ho smažte.' : '';
      }
    } else {
      dom.btnEditTelemetry.textContent = editing ? 'Hotovo' : 'Upravit';
      dom.btnEditTelemetry.classList.toggle('is-on', editing);
      dom.btnResetTelemetry.classList.toggle('is-hidden', !editing);
      dom.telemetryEditHint.textContent = editing ? 'Upravte budík (✎), velikost, pořadí nebo ho smažte.' : '';
    }

    if (!forceRebuild && state.widgetSignature[screen] === sig) return;
    state.widgetSignature[screen] = sig;

    if (screen === 'cockpit') syncCockpitActivePids();

    if (widgets.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1;">Žádné dostupné budíky pro toto vozidlo. Klepněte na „+ Přidat budík“.</div>';
      return;
    }

    var nextSizeMap = { '1x1': '2x1', '2x1': '2x2', '2x2': '1x1' };
    var html = widgets.map(function (w, idx) {
      var size = (w.size === '2x1' || w.size === '2x2') ? w.size : '1x1';
      var nextSize = nextSizeMap[size] || '2x1';
      return (
        '<article class="widget-tile size-' + size + '" data-widget-id="' + escapeHtml(w.id) + '" data-pid="' + escapeHtml(w.pid) + '" data-style="' + escapeHtml(w.style) + '">' +
          '<div class="widget-head">' +
            '<span class="widget-title">' + escapeHtml(w.title || w.pid) + '</span>' +
            '<span class="widget-size-tag tabular">' + escapeHtml(size) + '</span>' +
          '</div>' +
          '<div class="widget-body"></div>' +
          '<div class="widget-edit-bar">' +
            '<button type="button" class="widget-edit-btn btn-edit" data-w-action="edit" title="Upravit budík">✎</button>' +
            '<button type="button" class="widget-edit-btn" data-w-action="size" title="Změnit velikost">' + nextSize + '</button>' +
            '<button type="button" class="widget-edit-btn" data-w-action="left" title="Posunout vlevo"' + (idx === 0 ? ' disabled' : '') + '>◀</button>' +
            '<button type="button" class="widget-edit-btn" data-w-action="right" title="Posunout vpravo"' + (idx === widgets.length - 1 ? ' disabled' : '') + '>▶</button>' +
            '<button type="button" class="widget-edit-btn btn-del" data-w-action="delete" title="Smazat budík">✕</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    grid.innerHTML = html;
    updateWidgetsLiveValues(screen, state.lastEnriched, state.lastSafety);
  }

  function updateWidgetsLiveValues(screen, enriched, safety) {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry) return;
    var grid = screen === 'telemetry' ? dom.telemetryWidgetsGrid : dom.cockpitWidgetsGrid;
    if (!grid) return;

    var widgets = (Telemetry.getWidgets(screen) || []).filter(function (w) { return isPidAvailable(w.pid); });
    var peaks = typeof Telemetry.getPeaks === 'function' ? Telemetry.getPeaks() : {};
    var thermalAura = safety ? safety.thermalAura : '';
    var justWarmed = Boolean(safety && safety.justReachedReady);

    for (var i = 0; i < widgets.length; i++) {
      var w = widgets[i];
      var tile = findWidgetTile(grid, w.id);
      if (!tile) continue;
      var body = tile.querySelector('.widget-body');
      if (!body) continue;

      var val = getWidgetValue(enriched, w.pid);
      var hist = w.style === 'sparkline' ? Telemetry.getSparklineData(w.pid, 15) : null;
      var isWarn = computeWidgetWarn(w, val);

      tile.classList.toggle('is-warn', isWarn);
      if (w.pid === 'coolantC' && thermalAura) {
        tile.setAttribute('data-thermal', thermalAura);
        if (justWarmed) {
          tile.classList.remove('just-warmed');
          void tile.offsetWidth;
          tile.classList.add('just-warmed');
        }
      } else {
        tile.removeAttribute('data-thermal');
      }

      if (typeof Telemetry.patchWidgetBodyDOM === 'function') {
        Telemetry.patchWidgetBodyDOM(body, w, val, hist, isWarn, {
          peak: peaks[w.pid],
          thermalAura: w.pid === 'coolantC' ? thermalAura : ''
        });
      }
    }
  }

  function toggleEditMode(screen) {
    state.editMode[screen] = !state.editMode[screen];
    syncWidgetsStructure(screen, false);
  }

  function handleWidgetGridClick(screen, ev) {
    var btn = ev.target.closest('[data-w-action]');
    if (!btn) return;
    var tile = btn.closest('[data-widget-id]');
    if (!tile) return;
    var Telemetry = getE46().Telemetry;
    if (!Telemetry) return;

    var id = tile.getAttribute('data-widget-id');
    var action = btn.getAttribute('data-w-action');
    if (action === 'edit') { openEditWidgetModal(screen, id); return; }
    if (action === 'size') Telemetry.toggleWidgetSize(screen, id);
    else if (action === 'left') Telemetry.moveWidget(screen, id, -1);
    else if (action === 'right') Telemetry.moveWidget(screen, id, 1);
    else if (action === 'delete') Telemetry.removeWidget(screen, id);
    syncWidgetsStructure(screen, true);
  }

  function openAddWidgetModal(screen) {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry || !Telemetry.PID_CATALOG) return;
    state.modalTargetScreen = screen;
    state.modalEditId = null;
    var firstPid = isPidAvailable('gForce') ? 'gForce' : 'rpm';
    var meta = Telemetry.PID_CATALOG[firstPid] || Telemetry.PID_CATALOG.rpm;

    state.modalDraft = { pid: meta.id, style: 'digital', size: '1x1', warnThreshold: meta.defaultWarn, title: '' };
    dom.modalAddTitle.textContent = 'Přidat vlastní budík';
    dom.modalAddSubtitle.textContent = '1. Vyberte parametr · 2. Uložte budík';
    dom.btnSaveWidget.textContent = '2. Uložit budík';

    renderAddWidgetModalContents();
    dom.modalAddWidget.classList.remove('is-hidden');
  }

  function openEditWidgetModal(screen, id) {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry || !Telemetry.PID_CATALOG) return;
    var widgets = Telemetry.getWidgets(screen) || [];
    var existing = null;
    for (var i = 0; i < widgets.length; i++) {
      if (widgets[i].id === id) { existing = widgets[i]; break; }
    }
    if (!existing) return;

    var meta = Telemetry.PID_CATALOG[existing.pid] || Telemetry.PID_CATALOG.rpm;
    state.modalTargetScreen = screen;
    state.modalEditId = existing.id;
    var hasThresh = existing.warnThreshold !== null && existing.warnThreshold !== undefined && existing.warnThreshold !== '' && Number.isFinite(Number(existing.warnThreshold));
    state.modalDraft = {
      pid: meta.id,
      style: existing.style || 'digital',
      size: (existing.size === '2x1' || existing.size === '2x2') ? existing.size : '1x1',
      warnThreshold: hasThresh ? Number(existing.warnThreshold) : meta.defaultWarn,
      title: existing.title || ''
    };
    dom.modalAddTitle.textContent = 'Upravit budík';
    dom.modalAddSubtitle.textContent = 'Změňte parametr, vzhled, velikost nebo limit';
    dom.btnSaveWidget.textContent = 'Uložit změny';

    renderAddWidgetModalContents();
    dom.modalAddWidget.classList.remove('is-hidden');
  }

  function closeAddWidgetModal() {
    state.modalEditId = null;
    dom.modalAddWidget.classList.add('is-hidden');
  }

  function renderAddWidgetModalContents() {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry) return;

    var pidKeys = Object.keys(Telemetry.PID_CATALOG || {}).filter(isPidAvailable);
    dom.modalPidGrid.innerHTML = pidKeys.map(function (key) {
      var meta = Telemetry.PID_CATALOG[key];
      var selected = state.modalDraft.pid === key ? ' is-selected' : '';
      return (
        '<button type="button" class="pid-card-btn' + selected + '" data-pid="' + escapeHtml(key) + '">' +
          '<span class="pid-card-name">' + escapeHtml(meta.label) + '</span>' +
          '<span class="pid-card-unit tabular">' + escapeHtml(meta.shortLabel + (meta.unit ? ' (' + meta.unit + ')' : '')) + '</span>' +
        '</button>'
      );
    }).join('');

    var styles = Telemetry.WIDGET_STYLES || ['analog', 'half-gauge', 'digital', 'bar', 'sparkline'];
    dom.modalStyleChips.innerHTML = styles.map(function (st) {
      var selected = state.modalDraft.style === st ? ' is-selected' : '';
      return '<button type="button" class="chip-btn' + selected + '" data-style="' + escapeHtml(st) + '">' + escapeHtml(WIDGET_STYLE_LABELS[st] || st) + '</button>';
    }).join('');

    Array.prototype.slice.call(dom.modalSizeChips.querySelectorAll('[data-size]')).forEach(function (btn) {
      btn.classList.toggle('is-selected', btn.getAttribute('data-size') === state.modalDraft.size);
    });

    var curMeta = Telemetry.PID_CATALOG[state.modalDraft.pid];
    dom.modalWarnInput.value = state.modalDraft.warnThreshold;
    dom.modalTitleInput.value = state.modalDraft.title;
    dom.modalTitleInput.placeholder = curMeta ? curMeta.label : 'Název budíku';
  }

  function saveModalWidget() {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry) return;
    var meta = Telemetry.PID_CATALOG[state.modalDraft.pid];
    var rawWarn = dom.modalWarnInput.value.trim();
    var warnNum = rawWarn !== '' ? Number(rawWarn) : NaN;
    var titleText = dom.modalTitleInput.value.trim();

    var payload = {
      pid: state.modalDraft.pid,
      style: state.modalDraft.style,
      size: state.modalDraft.size,
      warnThreshold: Number.isFinite(warnNum) ? warnNum : (meta ? meta.defaultWarn : 0),
      title: titleText || (meta ? meta.label : state.modalDraft.pid)
    };

    if (state.modalEditId && typeof Telemetry.updateWidget === 'function') {
      Telemetry.updateWidget(state.modalTargetScreen, state.modalEditId, payload);
    } else {
      Telemetry.addWidget(state.modalTargetScreen, payload);
    }
    closeAddWidgetModal();
    syncWidgetsStructure(state.modalTargetScreen, true);
  }

  // ---------------------------------------------------------------------------
  // DRAG RACE SEMAPHORE COUNTDOWN
  // ---------------------------------------------------------------------------
  function clearCountdownTimers() {
    for (var i = 0; i < state.countdown.timers.length; i++) clearTimeout(state.countdown.timers[i]);
    state.countdown.timers = [];
  }

  function updateSemaphoreVisuals(step, dragState) {
    for (var i = 0; i < dom.semaLamps.length; i++) dom.semaLamps[i].classList.remove('is-on');
    dom.dragStateBadge.classList.remove('is-go', 'is-countdown');

    if (step === 3) {
      dom.semaLamps[0].classList.add('is-on'); dom.semaLamps[1].classList.add('is-on');
      dom.dragStateBadge.classList.add('is-countdown'); dom.dragStateBadge.textContent = '3 · PŘIPRAVIT';
    } else if (step === 2) {
      dom.semaLamps[0].classList.add('is-on'); dom.semaLamps[1].classList.add('is-on'); dom.semaLamps[2].classList.add('is-on');
      dom.dragStateBadge.classList.add('is-countdown'); dom.dragStateBadge.textContent = '2 · POZOR';
    } else if (step === 1) {
      dom.semaLamps[0].classList.add('is-on'); dom.semaLamps[1].classList.add('is-on'); dom.semaLamps[2].classList.add('is-on'); dom.semaLamps[3].classList.add('is-on');
      dom.dragStateBadge.classList.add('is-countdown'); dom.dragStateBadge.textContent = '1 · START';
    } else if (step === 4 || dragState === 'running') {
      dom.semaLamps[4].classList.add('is-on');
      dom.dragStateBadge.classList.add('is-go'); dom.dragStateBadge.textContent = 'GO!';
    } else if (dragState === 'armed') {
      dom.semaLamps[2].classList.add('is-on'); dom.semaLamps[3].classList.add('is-on');
      dom.dragStateBadge.textContent = 'READY / STAGE';
    } else if (dragState === 'finished') {
      dom.semaLamps[4].classList.add('is-on');
      dom.dragStateBadge.textContent = 'CÍL · HOTOVO';
    } else {
      dom.dragStateBadge.textContent = 'READY / STAGE';
    }
  }

  function cancelDragCountdown(resetDragState) {
    clearCountdownTimers();
    state.countdown.active = false;
    state.countdown.step = 0;

    var E46 = getE46();
    if (resetDragState && E46.Core && typeof E46.Core.stopDemoLaunch === 'function') E46.Core.stopDemoLaunch();
    if (resetDragState && E46.Telemetry) {
      var snap = E46.Telemetry.resetDragRace();
      if (state.lastEnriched) state.lastEnriched.drag = snap;
    }
    var dState = state.lastEnriched && state.lastEnriched.drag ? state.lastEnriched.drag.state : 'idle';
    updateSemaphoreVisuals(0, dState);
    if (dom.btnDragCountdown) {
      dom.btnDragCountdown.disabled = false;
      dom.btnDragCountdown.classList.remove('is-armed', 'is-running');
      dom.btnDragCountdown.textContent = 'START ODPOČTU (3-2-1-GO)';
    }
  }

  function startDragCountdown() {
    var E46 = getE46();
    if (!E46.Telemetry || state.countdown.active) return;
    if (E46.Audio && typeof E46.Audio.unlock === 'function') E46.Audio.unlock();

    clearCountdownTimers();
    var resetSnap = E46.Telemetry.resetDragRace();
    if (state.lastEnriched) state.lastEnriched.drag = resetSnap;

    state.countdown.active = true;
    state.countdown.step = 3;
    applyEffectiveTheme('armed');
    updateSemaphoreVisuals(3, 'idle');

    dom.btnDragCountdown.disabled = true;
    dom.btnDragCountdown.classList.add('is-armed');
    dom.btnDragCountdown.textContent = 'ODPOČET: 3...';
    if (E46.Audio) E46.Audio.playCountdownBeep(false);

    state.countdown.timers.push(setTimeout(function () {
      if (!state.countdown.active) return;
      state.countdown.step = 2;
      updateSemaphoreVisuals(2, 'idle');
      dom.btnDragCountdown.textContent = 'ODPOČET: 2...';
      if (E46.Audio) E46.Audio.playCountdownBeep(false);
    }, 1000));

    state.countdown.timers.push(setTimeout(function () {
      if (!state.countdown.active) return;
      state.countdown.step = 1;
      updateSemaphoreVisuals(1, 'idle');
      dom.btnDragCountdown.textContent = 'ODPOČET: 1...';
      if (E46.Audio) E46.Audio.playCountdownBeep(false);
    }, 2000));

    state.countdown.timers.push(setTimeout(function () {
      if (!state.countdown.active) return;
      state.countdown.active = false;
      state.countdown.step = 4;
      if (E46.Audio) E46.Audio.playCountdownBeep(true);
      var armedSnap = E46.Telemetry.armDragRace();
      if (E46.Core && E46.Core.isDemoMode && E46.Core.isDemoMode() && state.demoControlMode === 'auto') {
        E46.Core.startDemoLaunch();
      }
      if (state.lastEnriched) {
        state.lastEnriched.drag = armedSnap;
        renderTelemetryFrame(state.lastEnriched, state.lastSafety);
      } else {
        updateSemaphoreVisuals(4, 'armed');
      }
    }, 3000));
  }

  // ---------------------------------------------------------------------------
  // TRIP RECORDER, LEAFLET HEATMAP & TOUGE LOGBOOK (B + F)
  // ---------------------------------------------------------------------------
  function renderRecordingStatus(snap) {
    var active = Boolean(snap && snap.active);
    var label = active ? '■ Ukončit záznam' : '● Spustit záznam jízdy';
    if (dom.btnTripRec) {
      dom.btnTripRec.classList.toggle('is-recording', active);
      dom.btnTripRec.textContent = label;
    }
    if (dom.btnCockpitRec) {
      dom.btnCockpitRec.classList.toggle('is-recording', active);
      dom.btnCockpitRec.textContent = active ? ('■ REC ' + snap.distanceKm.toFixed(1) + ' km') : '● Záznam trasy';
    }
    if (dom.tripRecLive) {
      dom.tripRecLive.classList.toggle('is-hidden', !active);
      if (active) {
        var mins = String(Math.floor(snap.elapsedSec / 60)).padStart(2, '0');
        var secs = String(snap.elapsedSec % 60).padStart(2, '0');
        dom.tripRecLive.textContent = snap.distanceKm.toFixed(2) + ' km · ' + mins + ':' + secs + ' · ' + snap.pointsCount + ' bodů';
      }
    }
  }

  async function toggleTripRecording() {
    var Trips = getE46().Trips;
    if (!Trips) return;
    if (Trips.isRecording()) {
      var res = await Trips.stopRecording();
      if (res && res.saved && res.trip) {
        state.activeTripId = res.trip.id;
        switchScreen('drag');
        switchRideSubTab('map');
        await openTripInViewer(res.trip.id);
      } else if (res && res.reason) {
        dom.tripMapMeta.textContent = res.reason;
      }
    } else {
      try {
        Trips.startRecording();
      } catch (err) {
        dom.tripMapMeta.textContent = err && err.message ? err.message : 'GPS není dostupné.';
      }
    }
  }

  async function refreshTripLogbook() {
    var Trips = getE46().Trips;
    if (!Trips || !dom.tripLogbookList) return;
    var trips = await Trips.listTrips();

    if (trips.length === 0) {
      dom.tripLogbookList.innerHTML = '<div class="empty-state">Zatím žádné uložené jízdy. Klikněte na „Spustit záznam jízdy“ nebo v demu na „Ukázková Touge jízda“.</div>';
      return;
    }

    if (!state.activeTripId) {
      state.activeTripId = trips[0].id;
    }

    dom.tripLogbookList.innerHTML = trips.map(function (t) {
      var sel = t.id === state.activeTripId ? ' is-selected' : '';
      var mins = Math.max(1, Math.round((t.durationSec || 0) / 60));
      var boostPart = t.hasTurbo ? (' · Max ' + Number(t.maxBoost || 0).toFixed(2) + ' bar') : '';
      return (
        '<div class="trip-log-row' + sel + '" data-trip-id="' + escapeHtml(t.id) + '">' +
          '<div class="trip-log-info">' +
            '<strong>' + escapeHtml(t.title) + '</strong>' +
            '<span class="trip-log-stats">' +
              escapeHtml(t.vehicleName || '') + ' · ' + Number(t.distanceKm || 0).toFixed(2) + ' km · ' +
              mins + ' min · Max ' + Math.round(t.maxSpeed || 0) + ' km/h' + boostPart +
              ' · Max ' + Number(t.maxG || 0).toFixed(2) + ' G · +' + (t.elevGainM || 0) + ' m' +
            '</span>' +
          '</div>' +
          '<div class="trip-log-actions">' +
            '<button type="button" class="btn btn-secondary" data-trip-action="open">Mapa</button>' +
            '<button type="button" class="btn btn-danger" data-trip-action="delete">✕</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    if (state.activeTripId && (!state.activeTripData || state.activeTripData.trip.id !== state.activeTripId)) {
      openTripInViewer(state.activeTripId);
    }
  }

  async function openTripInViewer(tripId) {
    var Trips = getE46().Trips;
    if (!Trips) return;
    var data = await Trips.loadTrip(tripId);
    if (!data) return;

    state.activeTripId = tripId;
    state.activeTripData = data;
    var t = data.trip;

    if (dom.tripMapTitle) dom.tripMapTitle.textContent = t.title;
    if (dom.tripMapMeta) {
      var mins = Math.max(1, Math.round((t.durationSec || 0) / 60));
      dom.tripMapMeta.textContent =
        Number(t.distanceKm || 0).toFixed(2) + ' km · ' + mins + ' min · Ø ' + t.avgSpeed + ' km/h · ' +
        'Ø ' + Number(t.avgFuel || 0).toFixed(1) + ' l/100 · +' + (t.elevGainM || 0) + ' m';
    }

    if (dom.btnTripRefineAlt) dom.btnTripRefineAlt.disabled = false;
    if (dom.btnTripGpx) dom.btnTripGpx.disabled = false;
    if (dom.btnTripCsv) dom.btnTripCsv.disabled = false;

    if (dom.btnTripMetricBoost) {
      dom.btnTripMetricBoost.classList.toggle('is-hidden', !t.hasTurbo);
      if (!t.hasTurbo && state.tripMetric === 'boost') {
        state.tripMetric = 'speed';
        syncTripChipsUI();
      }
    }

    if (dom.tripPoiRow) {
      var pois = (t.pois || []).filter(function (p) { return p.type !== 'start' && p.type !== 'end'; });
      dom.tripPoiRow.innerHTML = pois.map(function (p) {
        return '<span class="trip-poi-pill"><span>' + escapeHtml(p.label) + ':</span> <strong>' + escapeHtml(p.value) + '</strong></span>';
      }).join('');
    }

    try {
      await Trips.renderTripMap(dom.tripLeafletMap, t, data.points, {
        tileStyle: state.tripTileStyle,
        metric: state.tripMetric
      });
    } catch (err) {
      dom.tripLeafletMap.innerHTML = '<div class="empty-state">' + escapeHtml(err && err.message ? err.message : 'Mapu nelze zobrazit.') + '</div>';
    }

    Trips.renderElevationProfileSVG(dom.tripElevationWrap, t, data.points);
    refreshTripLogbook();
  }

  function syncTripChipsUI() {
    if (dom.tripTileChips) {
      Array.prototype.slice.call(dom.tripTileChips.querySelectorAll('[data-tile]')).forEach(function (b) {
        b.classList.toggle('is-selected', b.getAttribute('data-tile') === state.tripTileStyle);
      });
    }
    if (dom.tripMetricChips) {
      Array.prototype.slice.call(dom.tripMetricChips.querySelectorAll('[data-metric]')).forEach(function (b) {
        b.classList.toggle('is-selected', b.getAttribute('data-metric') === state.tripMetric);
      });
    }
  }

  // ---------------------------------------------------------------------------
  // DUAL-TRACE 60s BLACKBOX CHART
  // ---------------------------------------------------------------------------
  function renderBlackBoxDualTrace() {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry || !dom.blackboxDualSvg) return;

    var hist = typeof Telemetry.getBlackBoxHistory === 'function' ? Telemetry.getBlackBoxHistory() : [];
    var cap = getCap();
    var rpmMax = (cap.vehicle && cap.vehicle.rpmMax) ? cap.vehicle.rpmMax : 5200;
    var w = 600, h = 150, padX = 8, padY = 12;
    var plotW = w - padX * 2, plotH = h - padY * 2;

    var gridHtml =
      '<line x1="' + padX + '" y1="' + (padY + plotH * 0.25) + '" x2="' + (w - padX) + '" y2="' + (padY + plotH * 0.25) + '" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="3 3" />' +
      '<line x1="' + padX + '" y1="' + (padY + plotH * 0.5) + '" x2="' + (w - padX) + '" y2="' + (padY + plotH * 0.5) + '" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="3 3" />' +
      '<line x1="' + padX + '" y1="' + (padY + plotH * 0.75) + '" x2="' + (w - padX) + '" y2="' + (padY + plotH * 0.75) + '" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="3 3" />';

    if (!Array.isArray(hist) || hist.length < 2) {
      dom.blackboxDualSvg.innerHTML = gridHtml +
        '<text x="300" y="79" text-anchor="middle" fill="var(--text-muted)" font-size="12" font-family="Plus Jakarta Sans, sans-serif">Sbírám vzorky do 60s Blackboxu...</text>';
      return;
    }

    var rpmPts = [], secondPts = [];
    var count = hist.length;
    for (var i = 0; i < count; i++) {
      var x = padX + (i / (count - 1)) * plotW;
      var rpmVal = Number.isFinite(Number(hist[i].rpm)) ? Number(hist[i].rpm) : 0;
      var rpmNorm = Math.max(0, Math.min(1, rpmVal / rpmMax));
      var secondNorm = cap.hasTurbo
        ? Math.max(0, Math.min(1, ((Number(hist[i].boostBar) || 0) + 0.2) / 2.0))
        : Math.max(0, Math.min(1, (Number(hist[i].speed) || 0) / 200));

      rpmPts.push(x.toFixed(1) + ',' + ((padY + plotH) - rpmNorm * plotH).toFixed(1));
      secondPts.push(x.toFixed(1) + ',' + ((padY + plotH) - secondNorm * plotH).toFixed(1));
    }

    var topLabel = cap.hasTurbo ? (rpmMax + ' RPM / 1.8 BAR') : (rpmMax + ' RPM / 200 KM/H');
    dom.blackboxDualSvg.innerHTML =
      gridHtml +
      '<polyline points="' + rpmPts.join(' ') + '" fill="none" stroke="var(--accent-primary)" stroke-width="2.2" stroke-linejoin="round" />' +
      '<polyline points="' + secondPts.join(' ') + '" fill="none" stroke="var(--ok)" stroke-width="2.0" stroke-linejoin="round" />' +
      '<text x="' + (padX + 4) + '" y="14" fill="var(--text-muted)" font-size="10" font-family="JetBrains Mono, monospace">' + topLabel + '</text>' +
      '<text x="' + (w - padX - 4) + '" y="144" text-anchor="end" fill="var(--text-muted)" font-size="10" font-family="JetBrains Mono, monospace">POSLEDNÍCH 60 s</text>';
  }

  // ---------------------------------------------------------------------------
  // RENDERING ALL SCREENS
  // ---------------------------------------------------------------------------
  function renderDragBestsOnly() {
    var Telemetry = getE46().Telemetry;
    if (!Telemetry) return;
    var b = Telemetry.getDragBests ? Telemetry.getDragBests() : {};
    dom.best050.textContent = b && b.t0_50 !== null && b.t0_50 !== undefined ? Number(b.t0_50).toFixed(2) + ' s' : '--.-- s';
    dom.best0100.innerHTML = (b && b.t0_100 !== null && b.t0_100 !== undefined ? Number(b.t0_100).toFixed(2) : '--.--') + ' <small>s</small>';
    dom.bestQuarter.textContent = b && b.tQuarter !== null && b.tQuarter !== undefined ? Number(b.tQuarter).toFixed(2) + ' s' : '--.-- s';
    dom.bestTrap.textContent = b && b.trapSpeedKmh !== null && b.trapSpeedKmh !== undefined ? Number(b.trapSpeedKmh).toFixed(1) + ' km/h' : '-- km/h';
  }

  function fmtPeak(peakObj, decimals) {
    if (!peakObj || peakObj.min === null || peakObj.max === null) return 'MIN -- · MAX --';
    return 'MIN ' + Number(peakObj.min).toFixed(decimals) + ' · MAX ' + Number(peakObj.max).toFixed(decimals);
  }

  function renderTelemetryFrame(enriched, safety) {
    if (!enriched) return;
    var E46 = getE46();
    var cap = getCap();
    var limits = E46.Diagnostics ? E46.Diagnostics.getLimits() : { shiftRpm: 4450 };

    // Corner Thermal Pill (75°C Blue Cold -> Green Ready -> Red Overheat)
    var coolantRounded = Math.round(Number(enriched.coolantC || 0));
    dom.cornerTempVal.textContent = coolantRounded + ' °C';

    var thermalClass = 'thermal-pill ';
    var shortThermal = 'OPT';
    var thermalAura = safety ? safety.thermalAura : 'ready';
    if (safety) {
      if (safety.thermalState === 'OVERHEAT_CRIT') {
        thermalClass += 'thermal-overheat'; shortThermal = 'HORKÉ';
      } else if (safety.thermalState === 'COLD_REV_WARN') {
        thermalClass += 'thermal-cold-warn'; shortThermal = 'STUDENÉ';
      } else if (safety.thermalState === 'COLD_OK') {
        thermalClass += 'thermal-cold-ok'; shortThermal = '<' + limits.coldTempMax + '°';
      } else {
        thermalClass += 'thermal-optimal'; shortThermal = 'OK';
      }
    }
    dom.cornerThermalPill.className = thermalClass;
    dom.cornerThermalPill.setAttribute('data-thermal', thermalAura);
    dom.cornerTempLabel.textContent = shortThermal;
    if (safety && safety.justReachedReady) {
      dom.cornerThermalPill.classList.remove('just-warmed');
      void dom.cornerThermalPill.offsetWidth;
      dom.cornerThermalPill.classList.add('just-warmed');
    }

    var showBanner = Boolean(
      safety && !safety.silentCornerOnly &&
      (safety.thermalState === 'OVERHEAT_CRIT' || safety.thermalState === 'COLD_REV_WARN')
    );
    dom.safetyBanner.classList.toggle('is-hidden', !showBanner);
    if (showBanner) {
      dom.safetyBanner.classList.toggle('is-crit', safety.thermalState === 'OVERHEAT_CRIT');
      dom.safetyBannerBadge.textContent = safety.thermalLabel;
      dom.safetyBannerMsg.textContent = safety.thermalMessage;
    }

    var dragState = enriched.drag ? enriched.drag.state : 'idle';
    applyEffectiveTheme(dragState);

    // SCREEN 1: KOKPIT
    if (state.activeScreen === 'cockpit') {
      dom.shiftLimitVal.textContent = String(limits.shiftRpm || 4450);

      var sl = enriched.shiftLight || { segments: [], isFlashing: false };
      dom.shiftStrip.classList.toggle('is-flashing', Boolean(sl.isFlashing));
      dom.shiftPanel.classList.toggle('is-flash-blink', Boolean(sl.isFlashing));

      var activeCount = 0;
      for (var i = 0; i < dom.shiftSegs.length; i++) {
        var seg = sl.segments && sl.segments[i];
        var el = dom.shiftSegs[i];
        el.classList.remove('is-green', 'is-amber', 'is-red');
        if (seg && seg.active) {
          activeCount++;
          if (seg.state === 'green') el.classList.add('is-green');
          else if (seg.state === 'amber') el.classList.add('is-amber');
          else if (seg.state === 'red') el.classList.add('is-red');
        }
      }
      dom.shiftStrip.setAttribute('aria-valuenow', String(activeCount));

      if (state.analogCfg.mode === 'analog') {
        if (dom.cockpitAnalogGear) dom.cockpitAnalogGear.textContent = enriched.gear || 'N';
        renderAnalogDials(enriched, limits, safety);
      } else {
        syncWidgetsStructure('cockpit', false);
        updateWidgetsLiveValues('cockpit', enriched, safety);
      }
    }

    // SCREEN 2: ALL DATA
    if (state.activeScreen === 'alldata') {
      var peaks = E46.Telemetry && E46.Telemetry.getPeaks ? E46.Telemetry.getPeaks() : {};
      var p = enriched.power || { kw: 0, hp: 0, nm: 0, fuelL100: 0 };
      var bl = safety && safety.boostLeak ? safety.boostLeak : { expectedBar: 0, actualBar: enriched.boostBar || 0, deficitBar: 0, state: 'OK' };

      dom.adRpm.textContent = String(Math.round(enriched.rpm || 0));
      dom.adSpeed.textContent = String(Math.round(enriched.speed || 0));
      dom.adBoost.textContent = Number(enriched.boostBar || 0).toFixed(2);
      dom.adTargetActual.textContent = Number(bl.expectedBar || 0).toFixed(2) + ' / ' + Number(enriched.boostBar || 0).toFixed(2);
      dom.adCoolant.textContent = String(coolantRounded);
      dom.adMaf.textContent = Number(enriched.mafGs || 0).toFixed(1);
      dom.adVoltage.textContent = Number(enriched.voltageV || 0).toFixed(1);
      dom.adPower.textContent = Math.round(p.kw || 0) + ' kW / ' + Math.round(p.hp || 0) + ' HP';
      dom.adNm.textContent = String(Math.round(p.nm || 0));
      dom.adGear.textContent = enriched.gear || 'N';
      dom.adFuel.textContent = Number(p.fuelL100 || 0).toFixed(1);
      if (dom.adGforce) dom.adGforce.textContent = Number(enriched.gForce || 0).toFixed(2);

      var dtcSuffix = state.lastDtcCount > 0 ? (state.lastDtcCount + ' DTC') : '0 DTC';
      var engineLabel = safety ? safety.thermalLabel : 'OK';
      if (cap.hasTurbo && bl.state === 'LEAK') engineLabel = 'ÚNIK TURBA';
      dom.adEngineStatus.textContent = engineLabel + ' · ' + dtcSuffix;
      dom.adEngineDetail.textContent = (cap.hasTurbo && bl.state === 'LEAK') ? bl.message : (safety ? safety.thermalMessage : '');

      var coolantCard = dom.alldataGrid.querySelector('[data-master="coolantC"]');
      var leakCard = dom.alldataGrid.querySelector('[data-master="targetVsActual"]');
      var statusCard = dom.alldataGrid.querySelector('[data-master="engineStatus"]');
      if (coolantCard && safety) {
        coolantCard.setAttribute('data-thermal', safety.thermalAura);
        coolantCard.classList.toggle('is-warn', safety.thermalState === 'OVERHEAT_CRIT' || safety.thermalState === 'COLD_REV_WARN');
      }
      if (leakCard) leakCard.classList.toggle('is-warn', cap.hasTurbo && bl.state === 'LEAK');
      if (statusCard && safety) {
        statusCard.classList.toggle('is-warn', safety.thermalState === 'OVERHEAT_CRIT' || (cap.hasTurbo && bl.state === 'LEAK') || state.lastDtcCount > 0);
      }

      dom.adPeakRpm.textContent = fmtPeak(peaks.rpm, 0);
      dom.adPeakSpeed.textContent = fmtPeak(peaks.speed, 0);
      dom.adPeakBoost.textContent = fmtPeak(peaks.boostBar, 2);
      dom.adPeakTarget.textContent = 'DEFICIT ' + Number(bl.deficitBar || 0).toFixed(2) + ' bar';
      dom.adPeakCoolant.textContent = fmtPeak(peaks.coolantC, 0);
      dom.adPeakMaf.textContent = fmtPeak(peaks.mafGs, 1);
      dom.adPeakVoltage.textContent = fmtPeak(peaks.voltageV, 1);
      dom.adPeakKw.textContent = fmtPeak(peaks.kw, 0);
      dom.adPeakNm.textContent = fmtPeak(peaks.nm, 0);
      var gearPeakLabel = (peaks.gear && peaks.gear.max !== null && peaks.gear.max !== undefined)
        ? (Number(peaks.gear.max) === 0 ? 'N' : String(Math.round(Number(peaks.gear.max))))
        : '--';
      dom.adPeakGear.textContent = 'MAX STUPEŇ ' + gearPeakLabel;
      dom.adPeakFuel.textContent = fmtPeak(peaks.fuelL100, 1);
      if (dom.adPeakGforce) dom.adPeakGforce.textContent = fmtPeak(peaks.gForce, 2);
    }

    // SCREEN 3: JÍZDA (DRAG SUBVIEW)
    if (state.activeScreen === 'drag' && state.rideSubTab === 'drag') {
      var d = enriched.drag || { state: 'idle', elapsedMs: 0, distanceM: 0, bests: {} };
      var st = d.state || 'idle';

      if (!state.countdown.active) {
        var stepVisual = st === 'running' ? 4 : (state.countdown.step === 4 && st === 'armed' ? 4 : 0);
        updateSemaphoreVisuals(stepVisual, st);

        dom.btnDragCountdown.classList.remove('is-armed', 'is-running');
        if (st === 'armed') {
          dom.btnDragCountdown.classList.add('is-armed'); dom.btnDragCountdown.disabled = false;
          dom.btnDragCountdown.textContent = 'PŘIPRAVENO — ČEKÁM NA ROZJEZD';
        } else if (st === 'running') {
          dom.btnDragCountdown.classList.add('is-running'); dom.btnDragCountdown.disabled = true;
          dom.btnDragCountdown.textContent = 'MĚŘENÍ PROBÍHÁ...';
        } else if (st === 'finished') {
          dom.btnDragCountdown.disabled = false;
          dom.btnDragCountdown.textContent = 'NOVÝ START (3-2-1-GO)';
        } else {
          dom.btnDragCountdown.disabled = false;
          dom.btnDragCountdown.textContent = 'START ODPOČTU (3-2-1-GO)';
        }
      }

      var secVal = (Number(d.elapsedMs || 0) / 1000).toFixed(2).padStart(5, '0');
      dom.dragLiveTimer.innerHTML = secVal + '<span class="drag-timer-unit">s</span>';
      dom.dragStageSubline.textContent = (st === 'running' ? 'GO! JÍZDA' : 'STAGE / READY') +
        ' (' + Math.round(enriched.speed || 0) + ' km/h) · ' + Number(d.distanceM || 0).toFixed(1) + ' m';
      dom.dragLiveSpeed.innerHTML = Math.round(enriched.speed || 0) + ' <small>km/h</small>';
      dom.dragLiveRpm.textContent = String(Math.round(enriched.rpm || 0));

      dom.splitCard50.classList.toggle('is-captured', d.t0_50 !== null && d.t0_50 !== undefined);
      dom.splitCard100.classList.toggle('is-captured', d.t0_100 !== null && d.t0_100 !== undefined);
      dom.splitCardQuarter.classList.toggle('is-captured', d.tQuarter !== null && d.tQuarter !== undefined);

      dom.dragSplit50.innerHTML = (d.t0_50 !== null && d.t0_50 !== undefined ? Number(d.t0_50).toFixed(2) : '--.--') + ' <small>s</small>';
      dom.dragSplit100.innerHTML = (d.t0_100 !== null && d.t0_100 !== undefined ? Number(d.t0_100).toFixed(2) : '--.--') + ' <small>s</small>';
      dom.dragSplitQuarter.innerHTML = (d.tQuarter !== null && d.tQuarter !== undefined ? Number(d.tQuarter).toFixed(2) : '--.--') + ' <small>s</small>';
      renderDragBestsOnly();
    }

    // SCREEN 4: TURBO & TELEMETRIE
    if (state.activeScreen === 'telemetry') {
      var peaksTel = E46.Telemetry && E46.Telemetry.getPeaks ? E46.Telemetry.getPeaks() : {};
      var pTel = enriched.power || { kw: 0, hp: 0, nm: 0, fuelL100: 0 };
      var lag = enriched.turboLag || { lastMs: null, avgMs: null, spooling: false };
      var blTel = safety && safety.boostLeak ? safety.boostLeak : { expectedBar: 0, actualBar: enriched.boostBar || 0, deficitBar: 0, state: 'OK', message: '', hints: [] };

      if (cap.hasTurbo) {
        var boostStr = Number(enriched.boostBar || 0).toFixed(2);
        var boostPeakMax = peaksTel.boostBar && peaksTel.boostBar.max !== null ? Number(peaksTel.boostBar.max).toFixed(2) : boostStr;
        dom.telBoostPeak.textContent = boostPeakMax + ' bar';
        dom.telBoostVal.innerHTML = boostStr + ' <small>BAR</small>';
        dom.telTargetActual.textContent = Number(blTel.expectedBar || 0).toFixed(2) + ' / ' + boostStr + ' bar';
        dom.telTurboLag.textContent = (lag.lastMs !== null ? lag.lastMs : '--') + ' ms (ø ' + (lag.avgMs !== null ? lag.avgMs : '--') + ' ms)';

        if (E46.Telemetry && typeof E46.Telemetry.patchHalfGaugeDOM === 'function') {
          E46.Telemetry.patchHalfGaugeDOM(dom.telBoostHalfgauge, 'boostBar', enriched.boostBar, blTel.state === 'LEAK', { showValue: false });
        }

        dom.cardBoostLeak.classList.remove('is-leak-crit', 'is-leak-warn');
        dom.leakStatusTag.className = 'status-tag';
        if (blTel.state === 'LEAK') {
          dom.cardBoostLeak.classList.add('is-leak-crit'); dom.leakStatusTag.classList.add('tag-crit'); dom.leakStatusTag.textContent = 'LEAK';
        } else if (blTel.state === 'SUSPECT') {
          dom.cardBoostLeak.classList.add('is-leak-warn'); dom.leakStatusTag.classList.add('tag-warn'); dom.leakStatusTag.textContent = 'SUSPECT';
        } else {
          dom.leakStatusTag.classList.add('tag-ok'); dom.leakStatusTag.textContent = 'OK';
        }
        dom.leakMessage.textContent = blTel.message || '';
        dom.leakCompare.textContent = Number(blTel.expectedBar || 0).toFixed(2) + ' / ' + Number(blTel.actualBar || 0).toFixed(2) + ' bar';
        dom.leakDeficit.textContent = Number(blTel.deficitBar || 0).toFixed(2) + ' bar';

        if (Array.isArray(blTel.hints) && blTel.hints.length > 0 && blTel.state !== 'OK') {
          dom.leakHints.classList.remove('is-hidden');
          dom.leakHints.innerHTML = blTel.hints.map(function (h) { return '<li>' + escapeHtml(h) + '</li>'; }).join('');
        } else {
          dom.leakHints.classList.add('is-hidden');
          dom.leakHints.innerHTML = '';
        }
      }

      dom.telLagTag.textContent = cap.hasTurbo ? (lag.spooling ? 'SPOOLING' : 'READY') : (cap.fuelType === 'gasoline' ? 'BENZÍN' : 'DIESEL');
      dom.telLagTag.className = 'status-tag ' + (cap.hasTurbo && lag.spooling ? 'tag-warn' : 'tag-ok');
      dom.telPowerKw.innerHTML = Math.round(pTel.kw || 0) + ' <small>kW</small>';
      dom.telPowerHp.textContent = Math.round(pTel.hp || 0) + ' HP';
      dom.telTorqueNm.innerHTML = Math.round(pTel.nm || 0) + ' <small>Nm</small>';
      dom.telFuelL100.textContent = Number(pTel.fuelL100 || 0).toFixed(1) + ' l/100';

      var loadValTel = enriched.loadEst !== null && enriched.loadEst !== undefined ? Math.round(Number(enriched.loadEst)) : 0;
      dom.telLoadVal.textContent = 'Zátěž ' + loadValTel + ' %';
      dom.telMafGs.innerHTML = Number(enriched.mafGs || 0).toFixed(1) + ' <small>g/s</small>';
      dom.telCoolantC.innerHTML = coolantRounded + ' <small>°C</small>';

      if (E46.Telemetry && E46.Telemetry.getBlackBoxStats) {
        var bb = E46.Telemetry.getBlackBoxStats();
        dom.bbSummaryLine.textContent = cap.hasTurbo
          ? (bb.seconds + ' s · ' + bb.samples + ' vzorků · Max ' + bb.maxRpm + ' RPM · Max ' + Number(bb.maxBoost || 0).toFixed(2) + ' bar · Max ' + bb.maxKw + ' kW')
          : (bb.seconds + ' s · ' + bb.samples + ' vzorků · Max ' + bb.maxRpm + ' RPM · Max ' + bb.maxSpeed + ' km/h · Max ' + bb.maxKw + ' kW');
      }
      renderBlackBoxDualTrace();

      syncWidgetsStructure('telemetry', false);
      updateWidgetsLiveValues('telemetry', enriched, safety);
    }
  }

  // ---------------------------------------------------------------------------
  // CONNECTION STATUS & DIAGNOSTICS
  // ---------------------------------------------------------------------------
  function renderConnectionStatus(conn) {
    if (!conn) return;
    var E46 = getE46();
    var Core = E46.Core;
    var Audio = E46.Audio;
    var hasSim = Boolean(E46.DemoSim);

    dom.topStatusBtn.classList.remove('status-demo', 'status-connecting', 'status-connected', 'status-error');
    dom.btnBleConnect.disabled = conn.status === 'connecting';
    if (conn.status === 'connected') {
      dom.topStatusBtn.classList.add('status-connected'); dom.topStatusText.textContent = 'BLE OK';
      dom.diagConnBadge.className = 'status-tag tag-ok'; dom.diagConnBadge.textContent = 'BLE OK';
      dom.btnBleConnect.textContent = 'Odpojit OBD-II BLE';
    } else if (conn.status === 'connecting') {
      dom.topStatusBtn.classList.add('status-connecting'); dom.topStatusText.textContent = 'PŘIPOJOVÁNÍ';
      dom.diagConnBadge.className = 'status-tag tag-warn'; dom.diagConnBadge.textContent = 'PŘIPOJOVÁNÍ';
      dom.btnBleConnect.textContent = 'Připojování...';
    } else if (conn.status === 'demo') {
      dom.topStatusBtn.classList.add('status-demo'); dom.topStatusText.textContent = 'DEMO';
      dom.diagConnBadge.className = 'status-tag'; dom.diagConnBadge.textContent = 'DEMO';
      dom.btnBleConnect.textContent = 'Připojit OBD-II BLE';
    } else {
      dom.topStatusBtn.classList.add('status-error'); dom.topStatusText.textContent = 'OFFLINE';
      dom.diagConnBadge.className = 'status-tag tag-crit'; dom.diagConnBadge.textContent = 'ODPOJENO';
      dom.btnBleConnect.textContent = 'Připojit OBD-II BLE';
    }

    dom.diagConnDetail.textContent = (conn.deviceName ? conn.deviceName + ' · ' : '') + (conn.message || '');

    var isDemo = Core && Core.isDemoMode ? Core.isDemoMode() : false;
    if (dom.btnToggleDemo) {
      dom.btnToggleDemo.classList.toggle('is-hidden', !hasSim);
      dom.btnToggleDemo.textContent = 'Demo: ' + (isDemo ? 'ZAP' : 'VYP');
      dom.btnToggleDemo.classList.toggle('is-on', Boolean(isDemo));
    }
    if (dom.cardSimulator) dom.cardSimulator.classList.toggle('is-hidden', !hasSim);
    if (dom.btnDemoTouge) dom.btnDemoTouge.classList.toggle('is-hidden', !hasSim);

    var wakeOn = Boolean(conn.wakeLockActive);
    dom.btnToggleWakeLock.textContent = 'Wake Lock: ' + (wakeOn ? 'ZAP' : 'VYP');
    dom.btnToggleWakeLock.classList.toggle('is-on', wakeOn);

    if (Audio) {
      var audioOn = Audio.isMuted ? !Audio.isMuted() : true;
      dom.btnToggleAudio.textContent = 'Zvuky: ' + (audioOn ? 'ZAP' : 'VYP');
      dom.btnToggleAudio.classList.toggle('is-on', audioOn);

      var bovOn = Audio.isAutoBovEnabled ? Audio.isAutoBovEnabled() : false;
      dom.btnToggleAutoBov.textContent = 'Auto-BOV: ' + (bovOn ? 'ZAP' : 'VYP');
      dom.btnToggleAutoBov.classList.toggle('is-on', bovOn);
    }
  }

  function renderDtcList(dtcs, metaText) {
    if (metaText) dom.dtcSummaryMeta.textContent = metaText;
    state.lastDtcCount = Array.isArray(dtcs) ? dtcs.length : 0;
    if (!Array.isArray(dtcs) || dtcs.length === 0) {
      dom.dtcList.innerHTML = '<div class="empty-state">Žádné uložené chybové kódy DTC.</div>';
      return;
    }

    dom.dtcList.innerHTML = dtcs.map(function (item) {
      var sev = item.severity === 'high' ? 'sev-high' : 'sev-medium';
      var sevBadge = item.severity === 'high' ? 'tag-crit' : 'tag-warn';
      var sevText = item.severity === 'high' ? 'Vysoká' : (item.severity === 'low' ? 'Nízká' : 'Střední');
      return (
        '<article class="dtc-item ' + sev + '">' +
          '<div class="dtc-head"><span class="dtc-code tabular">' + escapeHtml(item.code) + '</span><span class="status-tag ' + sevBadge + '">' + sevText + '</span></div>' +
          '<div class="dtc-title">' + escapeHtml(item.title) + '</div>' +
          '<div class="dtc-desc">' + escapeHtml(item.description) + '</div>' +
          '<div class="dtc-hint"><strong>Tip:</strong> ' + escapeHtml(item.m47nHint) + '</div>' +
        '</article>'
      );
    }).join('');
  }

  async function handleReadDtcs() {
    var E46 = getE46();
    if (!E46.Diagnostics || !E46.Core) return;
    dom.btnReadDtc.disabled = true;
    dom.dtcSummaryMeta.textContent = 'Čtu paměť závad (Mode 03)...';
    try {
      var list = await E46.Diagnostics.readDTCs(E46.Core);
      renderDtcList(list, 'Načteno závad: ' + list.length + ' (' + (E46.Core.isDemoMode() ? 'Demo' : 'OBD-II Mode 03') + ')');
    } catch (err) {
      dom.dtcSummaryMeta.textContent = 'Chyba čtení DTC';
      dom.dtcList.innerHTML = '<div class="empty-state">' + escapeHtml(err && err.message ? err.message : 'Nepodařilo se načíst kódy DTC.') + '</div>';
    } finally {
      dom.btnReadDtc.disabled = false;
    }
  }

  async function handleConfirmClearDtcs() {
    var E46 = getE46();
    dom.modalConfirmClear.classList.add('is-hidden');
    if (!E46.Diagnostics || !E46.Core) return;
    dom.btnClearDtc.disabled = true;
    try {
      var res = await E46.Diagnostics.clearDTCs(E46.Core);
      if (res && res.ok) renderDtcList([], res.message || 'Paměť závad vymazána.');
      else dom.dtcSummaryMeta.textContent = (res && res.message) || 'Vymazání nepotvrzeno.';
    } catch (err) {
      dom.dtcSummaryMeta.textContent = err && err.message ? err.message : 'Chyba při mazání DTC.';
    } finally {
      dom.btnClearDtc.disabled = false;
    }
  }

  function populateLimitsForm() {
    var Diagnostics = getE46().Diagnostics;
    if (!Diagnostics) return;
    var lim = Diagnostics.getLimits();
    dom.limitColdTemp.value = lim.coldTempMax;
    dom.limitColdRpm.value = lim.coldRpmMax;
    dom.limitOverheat.value = lim.overheatTemp;
    dom.limitShiftRpm.value = lim.shiftRpm;
    dom.limitLeakDrop.value = lim.boostLeakDropBar;
  }

  function handleSaveLimits() {
    var Diagnostics = getE46().Diagnostics;
    if (!Diagnostics) return;
    var patch = {};
    var fields = [
      ['coldTempMax', dom.limitColdTemp],
      ['coldRpmMax', dom.limitColdRpm],
      ['overheatTemp', dom.limitOverheat],
      ['shiftRpm', dom.limitShiftRpm],
      ['boostLeakDropBar', dom.limitLeakDrop]
    ];
    for (var i = 0; i < fields.length; i++) {
      var raw = fields[i][1].value.trim();
      if (raw !== '') {
        var parsed = Number(raw);
        if (Number.isFinite(parsed)) patch[fields[i][0]] = parsed;
      }
    }
    var saved = Diagnostics.saveLimits(patch);
    populateLimitsForm();
    dom.shiftLimitVal.textContent = String(saved.shiftRpm);
    state.analogGridBuiltKey = '';
    if (state.lastEnriched && state.lastSafety) renderTelemetryFrame(state.lastEnriched, state.lastSafety);
    dom.btnSaveLimits.textContent = 'Uloženo';
    setTimeout(function () { dom.btnSaveLimits.textContent = 'Uložit limity'; }, 1200);
  }

  function setSimControlMode(mode) {
    var Core = getE46().Core;
    state.demoControlMode = mode === 'manual' ? 'manual' : 'auto';
    dom.btnSimModeAuto.classList.toggle('is-active', state.demoControlMode === 'auto');
    dom.btnSimModeManual.classList.toggle('is-active', state.demoControlMode === 'manual');
    dom.simSlidersWrap.classList.toggle('is-disabled', state.demoControlMode === 'auto');
    if (Core) {
      Core.setDemoControlMode(state.demoControlMode);
      if (state.demoControlMode === 'manual') pushManualSlidersToCore();
    }
  }

  function pushManualSlidersToCore() {
    var Core = getE46().Core;
    var vals = {
      rpm: Number(dom.simRpm.value),
      speed: Number(dom.simSpeed.value),
      boostBar: Number(dom.simBoost.value),
      coolantC: Number(dom.simCoolant.value),
      mafGs: Number(dom.simMaf.value),
      voltageV: Number(dom.simVoltage.value)
    };
    dom.simValRpm.textContent = String(vals.rpm);
    dom.simValSpeed.textContent = String(vals.speed);
    dom.simValBoost.textContent = vals.boostBar.toFixed(2);
    dom.simValCoolant.textContent = String(vals.coolantC);
    dom.simValMaf.textContent = String(vals.mafGs);
    dom.simValVoltage.textContent = vals.voltageV.toFixed(1);
    if (Core) Core.setDemoManualValues(vals);
  }

  async function runDemoTougePreview() {
    var E46 = getE46();
    if (!E46.DemoSim || typeof E46.DemoSim.createSampleTougeTrip !== 'function') return;
    try {
      var res = await E46.DemoSim.createSampleTougeTrip();
      if (res && res.trip) {
        state.activeTripId = res.trip.id;
        switchScreen('drag');
        switchRideSubTab('map');
        await openTripInViewer(res.trip.id);
      }
    } catch (err) {
      if (dom.tripMapMeta) dom.tripMapMeta.textContent = err && err.message ? err.message : 'Nepodařilo se vytvořit ukázkovou jízdu.';
    }
  }

  // ---------------------------------------------------------------------------
  // EVENT WIRING & BOOTSTRAP
  // ---------------------------------------------------------------------------
  function bindEvents() {
    var unlockAudioOnce = function () {
      var Audio = getE46().Audio;
      if (Audio && typeof Audio.unlock === 'function' && Audio.unlock()) {
        window.removeEventListener('touchstart', unlockAudioOnce);
        window.removeEventListener('touchend', unlockAudioOnce);
        window.removeEventListener('click', unlockAudioOnce);
        window.removeEventListener('keydown', unlockAudioOnce);
      }
    };
    window.addEventListener('touchstart', unlockAudioOnce, { passive: true });
    window.addEventListener('touchend', unlockAudioOnce, { passive: true });
    window.addEventListener('click', unlockAudioOnce, { passive: true });
    window.addEventListener('keydown', unlockAudioOnce, { passive: true });

    dom.navButtons.forEach(function (btn) {
      btn.addEventListener('click', function () { switchScreen(btn.getAttribute('data-nav')); });
    });
    if (dom.btnHeaderGarage) {
      dom.btnHeaderGarage.addEventListener('click', function () { switchScreen('diagnostics'); });
    }
    dom.topStatusBtn.addEventListener('click', function () { switchScreen('diagnostics'); });

    // Theme Picker & Custom Palette Studio
    dom.themePickerBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      setThemePopoverOpen(!state.themePopoverOpen);
    });
    dom.themePopover.addEventListener('click', function (ev) {
      var opt = ev.target.closest('[data-theme-option]');
      if (opt) { selectThemeOrCustom(opt.getAttribute('data-theme-option')); return; }
      var customOpt = ev.target.closest('[data-custom-palette-id]');
      if (customOpt) selectThemeOrCustom('custom:' + customOpt.getAttribute('data-custom-palette-id'));
    });
    dom.btnPopoverNewPalette.addEventListener('click', function () { openPaletteStudio(null); });
    dom.btnOpenPaletteStudio.addEventListener('click', function () { openPaletteStudio(null); });
    dom.diagCustomPalettesList.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-pal-action]');
      if (!btn) return;
      var row = btn.closest('[data-pal-id]');
      if (!row) return;
      var id = row.getAttribute('data-pal-id');
      var action = btn.getAttribute('data-pal-action');
      if (action === 'select') selectThemeOrCustom('custom:' + id);
      else if (action === 'edit') openPaletteStudio(id);
      else if (action === 'delete') deletePaletteById(id);
    });
    [dom.paletteColBg, dom.paletteColPanel, dom.paletteColAccent, dom.paletteColText, dom.paletteColAlarm].forEach(function (inp) {
      inp.addEventListener('input', previewPaletteDraft);
    });
    dom.btnClosePaletteModal.addEventListener('click', function () { closePaletteStudio(true); });
    dom.btnCancelPalette.addEventListener('click', function () { closePaletteStudio(true); });
    dom.btnSavePalette.addEventListener('click', savePaletteFromStudio);
    dom.btnDeletePalette.addEventListener('click', function () { if (state.paletteEditId) deletePaletteById(state.paletteEditId); });
    dom.modalPaletteStudio.addEventListener('click', function (ev) { if (ev.target === dom.modalPaletteStudio) closePaletteStudio(true); });

    document.addEventListener('click', function (ev) {
      if (state.themePopoverOpen && dom.themePickerWrap && !dom.themePickerWrap.contains(ev.target)) {
        setThemePopoverOpen(false);
      }
    });

    // Cockpit Modular / Analog & REC
    if (dom.btnKokpitModular) dom.btnKokpitModular.addEventListener('click', function () {
      state.analogCfg.mode = 'modular'; saveAnalogCfg(state.analogCfg); syncKokpitModeUI();
    });
    if (dom.btnKokpitAnalog) dom.btnKokpitAnalog.addEventListener('click', function () {
      state.analogCfg.mode = 'analog'; saveAnalogCfg(state.analogCfg); syncKokpitModeUI();
    });
    if (dom.btnCockpitRec) dom.btnCockpitRec.addEventListener('click', toggleTripRecording);
    if (dom.btnTripRec) dom.btnTripRec.addEventListener('click', toggleTripRecording);

    dom.analogCountBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var count = Number(btn.getAttribute('data-analog-count'));
        if (count === 3 || count === 4 || count === 6) {
          state.analogCfg.count = count;
          saveAnalogCfg(state.analogCfg);
          syncKokpitModeUI();
        }
      });
    });
    if (dom.cockpitAnalogGrid) {
      dom.cockpitAnalogGrid.addEventListener('click', function (ev) {
        var card = ev.target.closest('[data-analog-slot]');
        if (!card) return;
        var slotIdx = Number(card.getAttribute('data-analog-slot'));
        if (Number.isInteger(slotIdx) && slotIdx >= 0 && slotIdx < 6) openSwapAnalogPidModal(slotIdx);
      });
    }
    if (dom.modalSwapAnalogGrid) {
      dom.modalSwapAnalogGrid.addEventListener('click', function (ev) {
        var btn = ev.target.closest('[data-swap-pid]');
        if (!btn || state.analogSwapSlot === null) return;
        var pid = btn.getAttribute('data-swap-pid');
        var Telemetry = getE46().Telemetry;
        if (Telemetry && Telemetry.PID_CATALOG && Telemetry.PID_CATALOG[pid]) {
          state.analogCfg.slots[state.analogSwapSlot] = pid;
          saveAnalogCfg(state.analogCfg);
          closeSwapAnalogPidModal();
          syncKokpitModeUI();
        }
      });
    }
    if (dom.btnCloseSwapAnalog) dom.btnCloseSwapAnalog.addEventListener('click', closeSwapAnalogPidModal);
    if (dom.btnCancelSwapAnalog) dom.btnCancelSwapAnalog.addEventListener('click', closeSwapAnalogPidModal);
    if (dom.modalSwapAnalog) dom.modalSwapAnalog.addEventListener('click', function (ev) { if (ev.target === dom.modalSwapAnalog) closeSwapAnalogPidModal(); });

    dom.btnEditCockpit.addEventListener('click', function () { toggleEditMode('cockpit'); });
    dom.btnEditTelemetry.addEventListener('click', function () { toggleEditMode('telemetry'); });
    dom.btnResetCockpit.addEventListener('click', function () {
      var Telemetry = getE46().Telemetry;
      if (Telemetry) { Telemetry.resetWidgets('cockpit'); syncWidgetsStructure('cockpit', true); }
    });
    dom.btnResetTelemetry.addEventListener('click', function () {
      var Telemetry = getE46().Telemetry;
      if (Telemetry) { Telemetry.resetWidgets('telemetry'); syncWidgetsStructure('telemetry', true); }
    });
    dom.btnAddCockpit.addEventListener('click', function () { openAddWidgetModal('cockpit'); });
    dom.btnAddTelemetry.addEventListener('click', function () { openAddWidgetModal('telemetry'); });
    dom.cockpitWidgetsGrid.addEventListener('click', function (ev) { handleWidgetGridClick('cockpit', ev); });
    dom.telemetryWidgetsGrid.addEventListener('click', function (ev) { handleWidgetGridClick('telemetry', ev); });

    // All Data Peak Hold
    dom.btnAlldataPeakToggle.addEventListener('click', function () {
      state.peakHoldVisible = !state.peakHoldVisible;
      dom.btnAlldataPeakToggle.classList.toggle('is-on', state.peakHoldVisible);
      dom.btnAlldataPeakToggle.textContent = 'Peak Hold (Min/Max): ' + (state.peakHoldVisible ? 'ZAP' : 'VYP');
      dom.alldataGrid.classList.toggle('peaks-hidden', !state.peakHoldVisible);
    });
    dom.btnAlldataResetPeaks.addEventListener('click', function () {
      var Telemetry = getE46().Telemetry;
      if (Telemetry && typeof Telemetry.resetPeaks === 'function') {
        Telemetry.resetPeaks();
        if (state.lastEnriched && state.lastSafety) renderTelemetryFrame(state.lastEnriched, state.lastSafety);
      }
    });

    // Add / Edit Widget Modal
    dom.modalPidGrid.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-pid]');
      if (!btn) return;
      var Telemetry = getE46().Telemetry;
      var pid = btn.getAttribute('data-pid');
      var meta = Telemetry && Telemetry.PID_CATALOG ? Telemetry.PID_CATALOG[pid] : null;
      state.modalDraft.pid = pid;
      if (meta) state.modalDraft.warnThreshold = meta.defaultWarn;
      renderAddWidgetModalContents();
    });
    dom.modalStyleChips.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-style]');
      if (!btn) return;
      state.modalDraft.style = btn.getAttribute('data-style');
      renderAddWidgetModalContents();
    });
    dom.modalSizeChips.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-size]');
      if (!btn) return;
      state.modalDraft.size = btn.getAttribute('data-size');
      renderAddWidgetModalContents();
    });
    dom.modalWarnInput.addEventListener('input', function () {
      var raw = dom.modalWarnInput.value.trim();
      var Telemetry = getE46().Telemetry;
      var meta = Telemetry && Telemetry.PID_CATALOG ? Telemetry.PID_CATALOG[state.modalDraft.pid] : null;
      var parsed = raw !== '' ? Number(raw) : NaN;
      state.modalDraft.warnThreshold = Number.isFinite(parsed) ? parsed : (meta ? meta.defaultWarn : 0);
    });
    dom.modalTitleInput.addEventListener('input', function () { state.modalDraft.title = dom.modalTitleInput.value; });
    dom.btnCloseAddModal.addEventListener('click', closeAddWidgetModal);
    dom.btnCancelAddWidget.addEventListener('click', closeAddWidgetModal);
    dom.btnSaveWidget.addEventListener('click', saveModalWidget);
    dom.modalAddWidget.addEventListener('click', function (ev) { if (ev.target === dom.modalAddWidget) closeAddWidgetModal(); });

    // Jízda Subviews + Drag + Trip Map
    if (dom.btnRideSubDrag) dom.btnRideSubDrag.addEventListener('click', function () { switchRideSubTab('drag'); });
    if (dom.btnRideSubMap) dom.btnRideSubMap.addEventListener('click', function () { switchRideSubTab('map'); });
    if (dom.btnDemoTouge) dom.btnDemoTouge.addEventListener('click', runDemoTougePreview);
    if (dom.btnSimTouge) dom.btnSimTouge.addEventListener('click', runDemoTougePreview);

    dom.btnDragCountdown.addEventListener('click', startDragCountdown);
    dom.btnDragReset.addEventListener('click', function () {
      cancelDragCountdown(true);
      if (state.lastEnriched) renderTelemetryFrame(state.lastEnriched, state.lastSafety);
    });
    dom.btnDragClearBests.addEventListener('click', function () {
      var Telemetry = getE46().Telemetry;
      if (!Telemetry) return;
      Telemetry.clearDragBests();
      renderDragBestsOnly();
    });

    if (dom.tripTileChips) {
      dom.tripTileChips.addEventListener('click', function (ev) {
        var btn = ev.target.closest('[data-tile]');
        if (!btn) return;
        state.tripTileStyle = btn.getAttribute('data-tile');
        syncTripChipsUI();
        if (state.activeTripData) {
          getE46().Trips.renderTripMap(dom.tripLeafletMap, state.activeTripData.trip, state.activeTripData.points, {
            tileStyle: state.tripTileStyle,
            metric: state.tripMetric
          });
        }
      });
    }
    if (dom.tripMetricChips) {
      dom.tripMetricChips.addEventListener('click', function (ev) {
        var btn = ev.target.closest('[data-metric]');
        if (!btn) return;
        state.tripMetric = btn.getAttribute('data-metric');
        syncTripChipsUI();
        if (state.activeTripData) {
          getE46().Trips.renderTripMap(dom.tripLeafletMap, state.activeTripData.trip, state.activeTripData.points, {
            tileStyle: state.tripTileStyle,
            metric: state.tripMetric
          });
        }
      });
    }
    if (dom.btnTripRefineAlt) {
      dom.btnTripRefineAlt.addEventListener('click', async function () {
        if (!state.activeTripId) return;
        dom.btnTripRefineAlt.disabled = true;
        dom.btnTripRefineAlt.textContent = 'Načítám výšku...';
        try {
          await getE46().Trips.refineTripElevation(state.activeTripId);
          await openTripInViewer(state.activeTripId);
        } catch (err) {
          dom.tripMapMeta.textContent = err && err.message ? err.message : 'Open-Meteo výška selhala.';
        } finally {
          dom.btnTripRefineAlt.disabled = false;
          dom.btnTripRefineAlt.textContent = 'Zpřesnit výšku';
        }
      });
    }
    if (dom.btnTripGpx) {
      dom.btnTripGpx.addEventListener('click', function () {
        if (state.activeTripData) getE46().Trips.exportTripGPX(state.activeTripData.trip, state.activeTripData.points);
      });
    }
    if (dom.btnTripCsv) {
      dom.btnTripCsv.addEventListener('click', function () {
        if (state.activeTripData) getE46().Trips.exportTripCSV(state.activeTripData.trip, state.activeTripData.points);
      });
    }
    if (dom.tripLogbookList) {
      dom.tripLogbookList.addEventListener('click', async function (ev) {
        var btn = ev.target.closest('[data-trip-action]');
        if (!btn) return;
        var row = btn.closest('[data-trip-id]');
        if (!row) return;
        var tripId = row.getAttribute('data-trip-id');
        var action = btn.getAttribute('data-trip-action');
        if (action === 'open') {
          await openTripInViewer(tripId);
        } else if (action === 'delete') {
          await getE46().Trips.removeTrip(tripId);
          if (state.activeTripId === tripId) {
            state.activeTripId = null;
            state.activeTripData = null;
          }
          await refreshTripLogbook();
        }
      });
    }

    // Black Box CSV Export
    dom.btnExportCsv.addEventListener('click', function () {
      var Telemetry = getE46().Telemetry;
      if (Telemetry && Telemetry.exportBlackBoxCSV) Telemetry.exportBlackBoxCSV();
    });

    // Garage & VIN Decoder
    if (dom.garageVehicleSelect) {
      dom.garageVehicleSelect.addEventListener('change', function () {
        var Garage = getE46().Garage;
        if (!Garage) return;
        var veh = Garage.setActiveVehicle(dom.garageVehicleSelect.value);
        if (getE46().Diagnostics && veh && veh.shiftRpm) {
          getE46().Diagnostics.saveLimits({ shiftRpm: veh.shiftRpm });
          populateLimitsForm();
        }
      });
    }
    if (dom.btnGarageDelete) {
      dom.btnGarageDelete.addEventListener('click', async function () {
        var Garage = getE46().Garage;
        if (!Garage) return;
        var cur = Garage.getActiveVehicle();
        await Garage.removeVehicle(cur.id);
      });
    }
    if (dom.btnGarageDecodeVin) {
      dom.btnGarageDecodeVin.addEventListener('click', async function () {
        var Garage = getE46().Garage;
        if (!Garage) return;
        var vin = dom.garageVinInput.value.trim();
        dom.btnGarageDecodeVin.disabled = true;
        dom.garageVinStatus.textContent = 'Dekóduji VIN...';
        try {
          var res = await Garage.decodeVinHybrid(vin, { activate: true });
          dom.garageVinStatus.textContent = res.note;
        } catch (err) {
          dom.garageVinStatus.textContent = err && err.message ? err.message : 'Chyba dekódování VIN.';
        } finally {
          dom.btnGarageDecodeVin.disabled = false;
        }
      });
    }
    if (dom.btnGarageObdVin) {
      dom.btnGarageObdVin.addEventListener('click', async function () {
        var E46 = getE46();
        if (!E46.Core || !E46.Garage) return;
        if (E46.Core.isDemoMode && E46.Core.isDemoMode()) {
          var cur = E46.Garage.getActiveVehicle();
          dom.garageVinInput.value = cur.vin || 'WBAEU71070FM62471';
          var resDemo = await E46.Garage.decodeVinHybrid(dom.garageVinInput.value, { activate: true });
          dom.garageVinStatus.textContent = 'Demo OBD VIN: ' + resDemo.note;
          return;
        }
        dom.btnGarageObdVin.disabled = true;
        dom.garageVinStatus.textContent = 'Čtu VIN z OBD (Mode 09 02)...';
        try {
          var vin = await E46.Core.readObdVinManual();
          dom.garageVinInput.value = vin;
          var res = await E46.Garage.decodeVinHybrid(vin, { activate: true });
          dom.garageVinStatus.textContent = res.note;
        } catch (err) {
          dom.garageVinStatus.textContent = err && err.message ? err.message : 'Nelze vyčíst VIN z OBD.';
        } finally {
          dom.btnGarageObdVin.disabled = false;
        }
      });
    }
    if (dom.btnGarageSave) {
      dom.btnGarageSave.addEventListener('click', async function () {
        var Garage = getE46().Garage;
        if (!Garage) return;
        var patch = {
          name: dom.garageEditName.value.trim(),
          fuelType: dom.garageEditFuel.value,
          hasTurbo: dom.garageEditTurbo.value === '1',
          displacementL: Number(dom.garageEditDisp.value),
          rpmMax: Number(dom.garageEditRpmMax.value),
          shiftRpm: Number(dom.garageEditShiftRpm.value)
        };
        patch.subtitle = (patch.displacementL.toFixed(1) + 'L · ') +
          (patch.hasTurbo ? 'Turbo ' : 'Atmosféra ') +
          (patch.fuelType === 'diesel' ? 'Diesel' : 'Benzín');
        await Garage.updateActiveVehicle(patch);
        if (getE46().Diagnostics && Number.isFinite(patch.shiftRpm)) {
          getE46().Diagnostics.saveLimits({ shiftRpm: patch.shiftRpm });
          populateLimitsForm();
        }
        dom.garageVinStatus.textContent = 'Parametry vozu uloženy do offline garáže.';
      });
    }

    // Diagnostics, BLE & G-Force
    dom.btnBleConnect.addEventListener('click', async function () {
      var Core = getE46().Core;
      if (!Core) return;
      if (Core.isConnected()) Core.disconnectBLE();
      else {
        try { await Core.connectBLE(); }
        catch (err) { dom.diagConnDetail.textContent = err && err.message ? err.message : 'Chyba BLE připojení'; }
      }
    });
    dom.btnToggleDemo.addEventListener('click', function () {
      var Core = getE46().Core;
      if (!Core) return;
      Core.setDemoMode(!Core.isDemoMode());
      renderConnectionStatus(Core.getConnectionState());
    });
    dom.btnToggleWakeLock.addEventListener('click', async function () {
      var Core = getE46().Core;
      if (!Core) return;
      var cur = Core.getConnectionState().wakeLockActive;
      await Core.setWakeLock(!cur);
      renderConnectionStatus(Core.getConnectionState());
    });
    dom.btnToggleAudio.addEventListener('click', function () {
      var Audio = getE46().Audio;
      var Core = getE46().Core;
      if (!Audio) return;
      Audio.unlock();
      Audio.setMuted(!Audio.isMuted());
      if (Core) renderConnectionStatus(Core.getConnectionState());
    });
    dom.btnToggleAutoBov.addEventListener('click', function () {
      var Audio = getE46().Audio;
      var Core = getE46().Core;
      if (!Audio) return;
      Audio.unlock();
      Audio.setAutoBov(!Audio.isAutoBovEnabled());
      if (Core) renderConnectionStatus(Core.getConnectionState());
    });
    if (dom.btnToggleIsland) {
      dom.btnToggleIsland.addEventListener('click', function () {
        state.islandMode = state.islandMode === 'extra' ? 'auto' : 'extra';
        saveIslandMode(state.islandMode);
        applyIslandMode();
      });
    }
    if (dom.btnGforcePerm) {
      dom.btnGforcePerm.addEventListener('click', async function () {
        var GF = getE46().GForce;
        if (!GF) return;
        var res = await GF.requestPermission();
        dom.btnGforcePerm.textContent = res === 'granted' ? 'G-Force kalibrován ✓' : 'G-Force: ' + res;
        setTimeout(function () { dom.btnGforcePerm.textContent = 'Kalibrovat / Povolit G-Force'; }, 1600);
      });
    }
    if (dom.btnGforceReset) {
      dom.btnGforceReset.addEventListener('click', function () {
        if (getE46().GForce) getE46().GForce.resetPeaks();
      });
    }

    dom.btnReadDtc.addEventListener('click', handleReadDtcs);
    dom.btnClearDtc.addEventListener('click', function () { dom.modalConfirmClear.classList.remove('is-hidden'); });
    dom.btnCloseClearModal.addEventListener('click', function () { dom.modalConfirmClear.classList.add('is-hidden'); });
    dom.btnCancelClearDtc.addEventListener('click', function () { dom.modalConfirmClear.classList.add('is-hidden'); });
    dom.modalConfirmClear.addEventListener('click', function (ev) { if (ev.target === dom.modalConfirmClear) dom.modalConfirmClear.classList.add('is-hidden'); });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        if (state.themePopoverOpen) setThemePopoverOpen(false);
        if (!dom.modalAddWidget.classList.contains('is-hidden')) closeAddWidgetModal();
        if (dom.modalSwapAnalog && !dom.modalSwapAnalog.classList.contains('is-hidden')) closeSwapAnalogPidModal();
        if (!dom.modalPaletteStudio.classList.contains('is-hidden')) closePaletteStudio(true);
        if (!dom.modalConfirmClear.classList.contains('is-hidden')) dom.modalConfirmClear.classList.add('is-hidden');
      }
    });
    dom.btnConfirmClearDtc.addEventListener('click', handleConfirmClearDtcs);
    dom.btnSaveLimits.addEventListener('click', handleSaveLimits);

    // Demo Simulator & Presets
    if (dom.btnDemoCarE46) {
      dom.btnDemoCarE46.addEventListener('click', function () {
        var Garage = getE46().Garage;
        if (!Garage) return;
        var v = Garage.setActiveVehicle('preset_bmw_e46');
        if (getE46().Diagnostics) {
          getE46().Diagnostics.saveLimits({ shiftRpm: v.shiftRpm });
          populateLimitsForm();
        }
      });
    }
    if (dom.btnDemoCarJimny) {
      dom.btnDemoCarJimny.addEventListener('click', function () {
        var Garage = getE46().Garage;
        if (!Garage) return;
        var v = Garage.setActiveVehicle('preset_suzuki_jimny');
        if (getE46().Diagnostics) {
          getE46().Diagnostics.saveLimits({ shiftRpm: v.shiftRpm });
          populateLimitsForm();
        }
      });
    }

    dom.btnSimModeAuto.addEventListener('click', function () { setSimControlMode('auto'); });
    dom.btnSimModeManual.addEventListener('click', function () { setSimControlMode('manual'); });
    dom.btnSimLaunch.addEventListener('click', function () {
      var E46 = getE46();
      if (!E46.Core || !E46.Telemetry) return;
      if (!E46.Core.isDemoMode()) E46.Core.setDemoMode(true);
      setSimControlMode('auto');
      switchScreen('drag');
      switchRideSubTab('drag');
      E46.Telemetry.armDragRace();
      E46.Core.startDemoLaunch();
    });

    [dom.simRpm, dom.simSpeed, dom.simBoost, dom.simCoolant, dom.simMaf, dom.simVoltage].forEach(function (slider) {
      slider.addEventListener('input', function () {
        if (state.tempTestMode !== 'normal') {
          state.tempTestMode = 'normal';
          dom.btnTestTemp.textContent = 'Test: Studený / Přehřátí';
          dom.btnTestTemp.classList.remove('is-on');
        }
        if (state.demoControlMode !== 'manual') setSimControlMode('manual');
        else pushManualSlidersToCore();
      });
    });

    dom.btnTestShift.addEventListener('click', function () {
      var Core = getE46().Core;
      if (!Core) return;
      if (!Core.isDemoMode()) Core.setDemoMode(true);
      Core.triggerShiftLightTest();
    });
    dom.btnTestBov.addEventListener('click', function () {
      var Core = getE46().Core;
      if (!Core) return;
      if (!Core.isDemoMode()) Core.setDemoMode(true);
      Core.triggerBlowOffTest();
    });
    dom.btnTestTemp.addEventListener('click', function () {
      var Core = getE46().Core;
      if (!Core) return;
      if (!Core.isDemoMode()) Core.setDemoMode(true);
      var cycle = { normal: 'cold', cold: 'overheat', overheat: 'normal' };
      state.tempTestMode = cycle[state.tempTestMode] || 'cold';
      Core.triggerTempTest(state.tempTestMode);
      var labels = { cold: 'Test: Studený (52 °C)', overheat: 'Test: Přehřátí (102 °C)', normal: 'Test: Studený / Přehřátí' };
      dom.btnTestTemp.textContent = labels[state.tempTestMode];
      dom.btnTestTemp.classList.toggle('is-on', state.tempTestMode !== 'normal');
    });
    dom.btnTestLeak.addEventListener('click', function () {
      var Core = getE46().Core;
      if (!Core) return;
      if (!Core.isDemoMode()) Core.setDemoMode(true);
      state.boostLeakTestActive = !state.boostLeakTestActive;
      Core.triggerBoostLeakTest(state.boostLeakTestActive);
      dom.btnTestLeak.classList.toggle('is-on', state.boostLeakTestActive);
      dom.btnTestLeak.textContent = state.boostLeakTestActive ? 'Test: Únik turba (AKTIVNÍ)' : 'Test: Únik tlaku turba';
    });
    dom.btnTestDtc.addEventListener('click', function () {
      var Core = getE46().Core;
      if (!Core) return;
      if (!Core.isDemoMode()) Core.setDemoMode(true);
      Core.triggerDtcSimulation();
      handleReadDtcs();
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  async function init() {
    cacheDom();
    applyIslandMode();
    applyEffectiveTheme('idle');
    populateLimitsForm();
    setSimControlMode('auto');
    bindEvents();
    registerServiceWorker();

    var E46 = getE46();
    if (E46.Garage && typeof E46.Garage.init === 'function') {
      await E46.Garage.init();
      E46.Garage.onVehicleChange(function () {
        syncGarageAndCapabilitiesUI();
        if (state.lastEnriched && state.lastSafety) {
          renderTelemetryFrame(state.lastEnriched, state.lastSafety);
        }
      });
    }

    syncGarageAndCapabilitiesUI();
    syncKokpitModeUI();
    syncWidgetsStructure('telemetry', true);
    renderDragBestsOnly();

    if (E46.Trips && typeof E46.Trips.onRecordingChange === 'function') {
      E46.Trips.onRecordingChange(renderRecordingStatus);
    }

    if (!E46.Core || !E46.Telemetry || !E46.Diagnostics) return;

    if (typeof E46.Core.setActiveTab === 'function') E46.Core.setActiveTab(state.activeScreen);
    syncCockpitActivePids();

    renderConnectionStatus(E46.Core.getConnectionState());
    E46.Core.onStatus(renderConnectionStatus);

    E46.Core.onTelemetry(function (frame) {
      var limits = E46.Diagnostics.getLimits();
      var cap = getCap();
      var enriched = E46.Telemetry.processFrame(frame, limits);
      if (E46.Trips && typeof E46.Trips.feedTelemetryFrame === 'function') {
        E46.Trips.feedTelemetryFrame(enriched);
      }

      var isShiftFlashing = Boolean(enriched.shiftLight && enriched.shiftLight.isFlashing);
      var isDragMode = Boolean(
        (state.activeScreen === 'drag' && state.rideSubTab === 'drag') ||
        state.countdown.active ||
        (enriched.drag && (enriched.drag.state === 'armed' || enriched.drag.state === 'running'))
      );

      var safety = E46.Diagnostics.evaluateSafety(enriched, {
        activeScreen: state.activeScreen,
        rideSubTab: state.rideSubTab,
        isDragMode: isDragMode,
        isShiftFlashing: isShiftFlashing,
        hasTurbo: cap.hasTurbo
      });

      if (E46.Audio) {
        if (isShiftFlashing && !state.prevShiftFlashing && state.appliedThemeKey !== 'stealth-cruiser') {
          var now = Date.now();
          if (now - state.lastShiftBeepMs > 900) {
            state.lastShiftBeepMs = now;
            E46.Audio.playShiftBeep();
          }
        }
        if (safety.shouldPlayAudio) {
          E46.Audio.playWarningChime(safety.thermalState === 'OVERHEAT_CRIT' ? 'crit' : 'warn');
        }
      }
      state.prevShiftFlashing = isShiftFlashing;

      state.lastEnriched = enriched;
      state.lastSafety = safety;
      renderTelemetryFrame(enriched, safety);
    });

    E46.Core.start();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window, document);
