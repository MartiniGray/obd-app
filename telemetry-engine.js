/**
 * Multi-Car Telemetry, Zero-Thrash SVG Gauges, G-Force Widget & Performance Engine
 * Exports: window.E46.Telemetry
 */
(function (global) {
  'use strict';

  var E46 = (global.E46 = global.E46 || {});

  var STORAGE_KEYS = {
    DRAG_BESTS: 'e46_m47n_drag_bests_v1',
    WIDGETS: 'e46_m47n_widgets_v2'
  };

  var WIDGET_STYLES = ['analog', 'half-gauge', 'digital', 'bar', 'sparkline'];
  var WIDGET_SIZES = ['1x1', '2x1', '2x2'];

  var PID_CATALOG = {
    rpm: {
      id: 'rpm',
      label: 'Otáčky motoru',
      shortLabel: 'RPM',
      unit: 'RPM',
      min: 0,
      max: 5200,
      decimals: 0,
      defaultWarn: 4450,
      warnDirection: 'high'
    },
    speed: {
      id: 'speed',
      label: 'Rychlost jízdy',
      shortLabel: 'SPEED',
      unit: 'km/h',
      min: 0,
      max: 230,
      decimals: 0,
      defaultWarn: 190,
      warnDirection: 'high'
    },
    boostBar: {
      id: 'boostBar',
      label: 'Plnicí tlak turba',
      shortLabel: 'BOOST',
      unit: 'bar',
      min: -0.2,
      max: 1.8,
      decimals: 2,
      defaultWarn: 1.50,
      warnDirection: 'high'
    },
    coolantC: {
      id: 'coolantC',
      label: 'Teplota chladiva',
      shortLabel: 'COOLANT',
      unit: '°C',
      min: 20,
      max: 120,
      decimals: 0,
      defaultWarn: 98,
      warnDirection: 'high'
    },
    mafGs: {
      id: 'mafGs',
      label: 'Průtok vzduchu MAF',
      shortLabel: 'MAF',
      unit: 'g/s',
      min: 0,
      max: 140,
      decimals: 1,
      defaultWarn: 125,
      warnDirection: 'high'
    },
    voltageV: {
      id: 'voltageV',
      label: 'Napětí palubní sítě',
      shortLabel: 'VOLT',
      unit: 'V',
      min: 10,
      max: 16,
      decimals: 1,
      defaultWarn: 11.8,
      warnDirection: 'low'
    },
    kw: {
      id: 'kw',
      label: 'Odhadovaný výkon',
      shortLabel: 'POWER',
      unit: 'kW',
      min: 0,
      max: 150,
      decimals: 0,
      defaultWarn: 130,
      warnDirection: 'high'
    },
    nm: {
      id: 'nm',
      label: 'Krouťák',
      shortLabel: 'TORQUE',
      unit: 'Nm',
      min: 0,
      max: 380,
      decimals: 0,
      defaultWarn: 340,
      warnDirection: 'high'
    },
    gear: {
      id: 'gear',
      label: 'Zařazený stupeň',
      shortLabel: 'GEAR',
      unit: '',
      min: 0,
      max: 5,
      decimals: 0,
      defaultWarn: 7,
      warnDirection: 'high'
    },
    fuelL100: {
      id: 'fuelL100',
      label: 'Okamžitá spotřeba',
      shortLabel: 'FUEL',
      unit: 'L/100',
      min: 0,
      max: 25,
      decimals: 1,
      defaultWarn: 18,
      warnDirection: 'high'
    },
    gForce: {
      id: 'gForce',
      label: 'Přetížení G-Force',
      shortLabel: 'G-FORCE',
      unit: 'G',
      min: 0,
      max: 1.5,
      decimals: 2,
      defaultWarn: 1.05,
      warnDirection: 'high'
    }
  };

  var DEFAULT_WIDGETS = {
    cockpit: [
      { id: 'w_cockpit_rpm', pid: 'rpm', style: 'half-gauge', size: '1x1', warnThreshold: 4450, title: 'OTÁČKY' },
      { id: 'w_cockpit_gear', pid: 'gear', style: 'digital', size: '2x2', warnThreshold: 7, title: 'STUPEŇ' },
      { id: 'w_cockpit_coolant', pid: 'coolantC', style: 'sparkline', size: '1x1', warnThreshold: 98, title: 'VODA · 75°C' },
      { id: 'w_cockpit_boost', pid: 'boostBar', style: 'bar', size: '1x1', warnThreshold: 1.50, title: 'TLAK TURBA' },
      { id: 'w_cockpit_voltage', pid: 'voltageV', style: 'digital', size: '1x1', warnThreshold: 11.8, title: 'BATERIE' }
    ],
    telemetry: [
      { id: 'w_tele_boost', pid: 'boostBar', style: 'sparkline', size: '2x1', warnThreshold: 1.50, title: 'Plnicí tlak 15s' },
      { id: 'w_tele_maf', pid: 'mafGs', style: 'bar', size: '1x1', warnThreshold: 125, title: 'Průtok MAF' },
      { id: 'w_tele_nm', pid: 'nm', style: 'digital', size: '1x1', warnThreshold: 340, title: 'Krouťák' },
      { id: 'w_tele_kw', pid: 'kw', style: 'analog', size: '1x1', warnThreshold: 130, title: 'Výkon' }
    ]
  };

  var BLACKBOX_WINDOW_MS = 60000;
  var SPARKLINE_WINDOW_MS = 15000;
  var QUARTER_MILE_M = 402.336;

  // Active Vehicle Profile
  var activeProfile = {
    id: 'preset_bmw_e46',
    fuelType: 'diesel',
    hasTurbo: true,
    displacementL: 2.0,
    rpmMax: 5200,
    redlineRpm: 4600,
    shiftRpm: 4450,
    gearProfile: [
      { gear: '1', ratio: 109.4 },
      { gear: '2', ratio: 60.2 },
      { gear: '3', ratio: 37.8 },
      { gear: '4', ratio: 26.9 },
      { gear: '5', ratio: 21.5 }
    ],
    isDefaultE46: true
  };

  var E46_ALT_GEAR_PROFILE = [
    { gear: '1', ratio: 109.0 },
    { gear: '2', ratio: 65.0 },
    { gear: '3', ratio: 42.8 },
    { gear: '4', ratio: 31.4 },
    { gear: '5', ratio: 25.8 }
  ];

  var gearState = {
    current: 'N',
    candidate: 'N',
    candidateCount: 0,
    smoothedRatio: null,
    outOfGearSince: null,
    useAltE46: false,
    highSpeedLowRatioCount: 0
  };

  var turboLagState = {
    lastMs: null,
    avgMs: null,
    spooling: false,
    startTs: null,
    prevRpm: 0,
    prevTs: null,
    history: []
  };

  var dragState = {
    state: 'idle',
    wasStandstill: false,
    launchStartTs: null,
    prevTs: null,
    prevSpeedKmh: 0,
    elapsedMs: 0,
    t0_50: null,
    t0_100: null,
    tQuarter: null,
    trapSpeedKmh: null,
    distanceM: 0,
    stoppedSinceTs: null
  };

  var blackBox = [];
  var sparklines = {};
  Object.keys(PID_CATALOG).forEach(function (pid) {
    sparklines[pid] = [];
  });

  function createEmptyPeaks() {
    var map = {};
    Object.keys(PID_CATALOG).forEach(function (pid) {
      map[pid] = { min: null, max: null };
    });
    map.targetBoostBar = { min: null, max: null };
    return map;
  }

  var peaks = createEmptyPeaks();

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function toNum(val, fallback) {
    var n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function cloneObj(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function storageGet(key, fallback) {
    try {
      if (typeof global.localStorage === 'undefined') return cloneObj(fallback);
      var raw = global.localStorage.getItem(key);
      if (!raw) return cloneObj(fallback);
      var parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' ? parsed : cloneObj(fallback);
    } catch (_e) {
      return cloneObj(fallback);
    }
  }

  function storageSet(key, value) {
    try {
      if (typeof global.localStorage === 'undefined') return false;
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_e) {
      return false;
    }
  }

  function storageRemove(key) {
    try {
      if (typeof global.localStorage === 'undefined') return;
      global.localStorage.removeItem(key);
    } catch (_e) {}
  }

  // --- Vehicle Profile Synchronization ---
  function setVehicleProfile(vehicle) {
    if (!vehicle || typeof vehicle !== 'object') return;
    var fuel = vehicle.fuelType === 'gasoline' ? 'gasoline' : 'diesel';
    var rpmMax = Number.isFinite(Number(vehicle.rpmMax)) ? clamp(Math.round(Number(vehicle.rpmMax)), 4500, 9500) : (fuel === 'gasoline' ? 7500 : 5200);
    var redline = Number.isFinite(Number(vehicle.redlineRpm)) ? clamp(Math.round(Number(vehicle.redlineRpm)), 3200, rpmMax - 200) : (fuel === 'gasoline' ? 6500 : 4600);
    var shift = Number.isFinite(Number(vehicle.shiftRpm)) ? clamp(Math.round(Number(vehicle.shiftRpm)), 2800, rpmMax - 100) : (fuel === 'gasoline' ? 6100 : 4450);

    var ratios = Array.isArray(vehicle.gearRatios) && vehicle.gearRatios.length >= 4 ? vehicle.gearRatios : [5.09, 2.80, 1.76, 1.25, 1.00];
    var fd = Number(vehicle.finalDrive) || 2.56;
    var circ = Number(vehicle.tireCircM) || 1.985;
    var computedGears = ratios.map(function (gr, idx) {
      var rpmPerKmh = (gr * fd) / (circ * 0.06);
      return { gear: String(idx + 1), ratio: Number(rpmPerKmh.toFixed(1)) };
    });

    activeProfile = {
      id: vehicle.id || 'custom',
      fuelType: fuel,
      hasTurbo: Boolean(vehicle.hasTurbo),
      displacementL: Number(vehicle.displacementL) || (fuel === 'gasoline' ? 1.6 : 2.0),
      rpmMax: rpmMax,
      redlineRpm: redline,
      shiftRpm: shift,
      gearProfile: computedGears,
      isDefaultE46: vehicle.id === 'preset_bmw_e46'
    };

    // Update dynamic RPM & Gear scales
    PID_CATALOG.rpm.max = rpmMax;
    PID_CATALOG.rpm.defaultWarn = shift;
    PID_CATALOG.gear.max = computedGears.length;

    var majorTicks = [];
    for (var t = 0; t <= rpmMax; t += 1000) {
      majorTicks.push(t);
    }
    DIAL_SPECS.rpm.max = rpmMax;
    DIAL_SPECS.rpm.majorTicks = majorTicks;
    DIAL_SPECS.rpm.minorStep = rpmMax > 6500 ? 250 : 200;
    DIAL_SPECS.rpm.orangeZoneStart = Math.max(2500, redline - 500);
    DIAL_SPECS.rpm.redline = shift;
    DIAL_SPECS.gear.max = computedGears.length;
  }

  // --- Drag Bests Persistence ---
  var EMPTY_BESTS = {
    t0_50: null,
    t0_100: null,
    tQuarter: null,
    trapSpeedKmh: null,
    updatedAt: null
  };

  function normalizeBests(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    return {
      t0_50: Number.isFinite(Number(src.t0_50)) && Number(src.t0_50) > 0 ? Number(src.t0_50) : null,
      t0_100: Number.isFinite(Number(src.t0_100)) && Number(src.t0_100) > 0 ? Number(src.t0_100) : null,
      tQuarter: Number.isFinite(Number(src.tQuarter)) && Number(src.tQuarter) > 0 ? Number(src.tQuarter) : null,
      trapSpeedKmh: Number.isFinite(Number(src.trapSpeedKmh)) && Number(src.trapSpeedKmh) > 0 ? Number(src.trapSpeedKmh) : null,
      updatedAt: Number.isFinite(Number(src.updatedAt)) ? Number(src.updatedAt) : null
    };
  }

  var dragBests = normalizeBests(storageGet(STORAGE_KEYS.DRAG_BESTS, EMPTY_BESTS));

  function persistDragBests() { storageSet(STORAGE_KEYS.DRAG_BESTS, dragBests); }
  function getDragBests() { return cloneObj(dragBests); }
  function clearDragBests() {
    dragBests = cloneObj(EMPTY_BESTS);
    storageRemove(STORAGE_KEYS.DRAG_BESTS);
    return getDragBests();
  }

  // --- Gear Calculation with Hysteresis ---
  function computeGear(rpm, speed, timestamp) {
    if (speed < 4 || rpm < 480) {
      gearState.current = 'N';
      gearState.candidate = 'N';
      gearState.candidateCount = 0;
      gearState.smoothedRatio = null;
      gearState.outOfGearSince = null;
      return 'N';
    }

    var rawRatio = rpm / speed;
    if (rawRatio > 190 || rawRatio < 12) {
      if (gearState.outOfGearSince === null) gearState.outOfGearSince = timestamp;
      if (timestamp - gearState.outOfGearSince >= 350) {
        gearState.current = 'N';
        gearState.candidate = 'N';
        gearState.candidateCount = 0;
        gearState.smoothedRatio = null;
      }
      return gearState.current;
    }
    gearState.outOfGearSince = null;

    if (gearState.smoothedRatio === null || Math.abs(rawRatio - gearState.smoothedRatio) / gearState.smoothedRatio > 0.25) {
      gearState.smoothedRatio = rawRatio;
    } else {
      gearState.smoothedRatio = gearState.smoothedRatio * 0.55 + rawRatio * 0.45;
    }

    if (activeProfile.isDefaultE46) {
      if (speed > 105 && gearState.smoothedRatio >= 24.3 && gearState.smoothedRatio <= 27.5 && rpm >= 2600 && rpm <= 3300) {
        gearState.highSpeedLowRatioCount += 1;
        if (gearState.highSpeedLowRatioCount >= 8) gearState.useAltE46 = true;
      } else if (speed > 95 && gearState.smoothedRatio < 23.2) {
        gearState.highSpeedLowRatioCount = 0;
        gearState.useAltE46 = false;
      }
    } else {
      gearState.useAltE46 = false;
    }

    var profile = (activeProfile.isDefaultE46 && gearState.useAltE46)
      ? E46_ALT_GEAR_PROFILE
      : activeProfile.gearProfile;

    var bestGear = 'N';
    var bestRelErr = Infinity;
    for (var i = 0; i < profile.length; i++) {
      var relErr = Math.abs(gearState.smoothedRatio - profile[i].ratio) / profile[i].ratio;
      if (relErr < bestRelErr) {
        bestRelErr = relErr;
        bestGear = profile[i].gear;
      }
    }

    if (bestRelErr > 0.26) return gearState.current;

    if (gearState.current !== 'N' && bestGear !== gearState.current) {
      var currentEntry = null;
      for (var j = 0; j < profile.length; j++) {
        if (profile[j].gear === gearState.current) {
          currentEntry = profile[j];
          break;
        }
      }
      if (currentEntry) {
        var curRelErr = Math.abs(gearState.smoothedRatio - currentEntry.ratio) / currentEntry.ratio;
        if (curRelErr <= 0.14) {
          gearState.candidate = gearState.current;
          gearState.candidateCount = 0;
          return gearState.current;
        }
      }
    }

    if (gearState.current === 'N') {
      gearState.current = bestGear;
      gearState.candidate = bestGear;
      gearState.candidateCount = 0;
      return gearState.current;
    }

    if (bestGear === gearState.current) {
      gearState.candidate = bestGear;
      gearState.candidateCount = 0;
      return gearState.current;
    }

    if (bestGear === gearState.candidate) {
      gearState.candidateCount += 1;
    } else {
      gearState.candidate = bestGear;
      gearState.candidateCount = 1;
    }

    if (gearState.candidateCount >= 2 || bestRelErr < 0.06) {
      gearState.current = bestGear;
      gearState.candidateCount = 0;
    }
    return gearState.current;
  }

  // --- Shift Light ---
  function computeShiftLight(rpm, shiftRpm) {
    var target = clamp(toNum(shiftRpm, activeProfile.shiftRpm || 4450), 2500, 9000);
    var startRpm = Math.max(1800, target - 2000);
    var span = Math.max(400, target - startRpm);
    var level = clamp((rpm - startRpm) / span, 0, 1);
    var isFlashing = rpm >= target;
    var litCount = rpm < startRpm ? 0 : Math.min(10, Math.ceil(level * 10));
    if (isFlashing) litCount = 10;

    var segments = [];
    for (var i = 0; i < 10; i++) {
      var active = i < litCount;
      var segState = 'off';
      if (active) {
        if (isFlashing) segState = 'red';
        else if (i < 4) segState = 'green';
        else if (i < 7) segState = 'amber';
        else segState = 'red';
      }
      segments.push({ index: i, active: active, state: segState });
    }

    return { segments: segments, level: Number(level.toFixed(3)), isFlashing: isFlashing };
  }

  // --- Multi-Car Power & Fuel Math (Diesel / Gasoline + Speed-Density fallback) ---
  function computePowerAndFuel(rpm, speed, boostBar, mapKpa, mafGs, loadEst) {
    if (rpm < 250) {
      return { kw: 0, hp: 0, nm: 0, fuelL100: 0, effectiveMafGs: 0 };
    }

    var effectiveMaf = mafGs;
    if (effectiveMaf <= 0.2 && mapKpa > 10) {
      // Speed-Density airflow calculation when car has MAP but no MAF (e.g. Suzuki Jimny)
      var ve = 0.84;
      var airDensity = 1.18 * (mapKpa / 101.325);
      effectiveMaf = clamp((rpm / 120) * activeProfile.displacementL * ve * airDensity, 1.5, 220);
    }

    var isGasoline = activeProfile.fuelType === 'gasoline';
    var loadNorm = (loadEst !== null && loadEst !== undefined && Number.isFinite(Number(loadEst)))
      ? clamp(Number(loadEst) > 1 ? Number(loadEst) / 100 : Number(loadEst), 0, 1)
      : null;

    var effLoad;
    if (isGasoline) {
      var mapLoad = clamp((mapKpa - 24) / 76, 0, 1);
      effLoad = loadNorm !== null ? clamp(0.55 * loadNorm + 0.45 * mapLoad, 0, 1) : mapLoad;
    } else {
      var idleMaf = Math.max(4, (rpm / 780) * 10.5);
      var maxMafAtRpm = Math.max(20, (rpm / 4000) * 112 * (0.65 + 0.35 * clamp(Math.max(0, boostBar) / 1.2, 0, 1.5)));
      var mafLoad = clamp((effectiveMaf - idleMaf * 0.6) / Math.max(15, maxMafAtRpm - idleMaf * 0.6), 0, 1);
      var boostLoad = clamp((boostBar + 0.05) / 1.25, 0, 1);
      effLoad = loadNorm !== null
        ? clamp(0.45 * loadNorm + 0.35 * mafLoad + 0.20 * boostLoad, 0, 1)
        : clamp(0.65 * mafLoad + 0.35 * boostLoad, 0, 1);
    }

    // Overrun fuel cut
    if (rpm > 1400 && effLoad < 0.08 && (!activeProfile.hasTurbo || boostBar <= 0.05)) {
      return { kw: 0, hp: 0, nm: 0, fuelL100: 0, effectiveMafGs: Number(effectiveMaf.toFixed(1)) };
    }

    var afr, densityKgL, lhvMjKg, thermalEff, frictionKw;
    if (isGasoline) {
      afr = effLoad > 0.78 ? 12.8 : 14.7;
      densityKgL = 0.745;
      lhvMjKg = 44.0;
      thermalEff = 0.335 - 0.03 * Math.pow(clamp((rpm - 3600) / 3000, -1, 1), 2);
      frictionKw = 1.6 + (rpm / 6500) * 8.5;
    } else {
      afr = 62 - 42.5 * Math.pow(effLoad, 0.72);
      densityKgL = 0.835;
      lhvMjKg = 42.8;
      thermalEff = 0.415 - 0.045 * Math.pow(clamp((rpm - 1800) / 2600, -1, 1), 2);
      frictionKw = 2.2 + (rpm / 4500) * 9.3;
    }

    var fuelGs = Math.max(0.12, effectiveMaf / afr);
    var fuelLph = (fuelGs * 3.6) / densityKgL;
    var fuelL100 = speed >= 4 ? clamp((fuelLph / speed) * 100, 0, 30) : 0;

    var grossKw = fuelGs * lhvMjKg * thermalEff;
    var kw = clamp(Math.round(grossKw - frictionKw), 0, 260);
    var hp = Math.round(kw * 1.35962);
    var nm = rpm > 300 ? clamp(Math.round((kw * 9549) / rpm), 0, 550) : 0;

    return {
      kw: kw,
      hp: hp,
      nm: nm,
      fuelL100: Number(fuelL100.toFixed(1)),
      effectiveMafGs: Number(effectiveMaf.toFixed(1))
    };
  }

  // --- Turbo Lag Measurement ---
  function updateTurboLag(timestamp, rpm, boostBar, mafGs, loadEst) {
    if (!activeProfile.hasTurbo) {
      turboLagState.spooling = false;
      turboLagState.startTs = null;
      return { lastMs: null, avgMs: null, spooling: false };
    }
    var dtMs = turboLagState.prevTs !== null ? Math.max(1, timestamp - turboLagState.prevTs) : 100;
    var rpmRate = turboLagState.prevTs !== null ? ((rpm - turboLagState.prevRpm) / dtMs) * 1000 : 0;
    var loadNorm = loadEst !== null && loadEst !== undefined && Number.isFinite(Number(loadEst))
      ? (Number(loadEst) > 1 ? Number(loadEst) : Number(loadEst) * 100)
      : null;

    var highDemand = (loadNorm !== null ? loadNorm >= 45 : mafGs >= 30) || (rpm >= 1500 && rpmRate >= 450);

    if (!turboLagState.spooling) {
      if (boostBar < 0.25 && rpm >= 1350 && highDemand) {
        turboLagState.spooling = true;
        turboLagState.startTs = timestamp;
      }
    } else {
      if (boostBar >= 0.45) {
        var measured = Math.round(clamp(timestamp - turboLagState.startTs, 60, 4500));
        turboLagState.lastMs = measured;
        turboLagState.history.push(measured);
        if (turboLagState.history.length > 10) turboLagState.history.shift();
        var sum = 0;
        for (var i = 0; i < turboLagState.history.length; i++) sum += turboLagState.history[i];
        turboLagState.avgMs = Math.round(sum / turboLagState.history.length);
        turboLagState.spooling = false;
        turboLagState.startTs = null;
      } else if (rpm < 1150 || (!highDemand && boostBar < 0.20) || (timestamp - turboLagState.startTs > 4500)) {
        turboLagState.spooling = false;
        turboLagState.startTs = null;
      }
    }

    turboLagState.prevRpm = rpm;
    turboLagState.prevTs = timestamp;
    return {
      lastMs: turboLagState.lastMs,
      avgMs: turboLagState.avgMs,
      spooling: turboLagState.spooling
    };
  }

  // --- Drag Race State Machine ---
  function maybeUpdateDragBest(field, val, lowerIsBetter) {
    if (val === null || !Number.isFinite(val) || val <= 0) return false;
    var cur = dragBests[field];
    var isBetter = cur === null || (lowerIsBetter ? val < cur : val > cur);
    if (isBetter) {
      dragBests[field] = val;
      dragBests.updatedAt = Date.now();
      return true;
    }
    return false;
  }

  function updateDragRace(timestamp, speedKmh) {
    if (dragState.state === 'idle' || dragState.state === 'finished') {
      dragState.prevTs = timestamp;
      dragState.prevSpeedKmh = speedKmh;
      return getDragSnapshot();
    }

    if (dragState.state === 'armed') {
      if (speedKmh <= 1.5) dragState.wasStandstill = true;
      if (dragState.wasStandstill && speedKmh > 1.5) {
        var prevSpd = Math.min(dragState.prevSpeedKmh, 1.5);
        var dtArmed = dragState.prevTs !== null ? clamp(timestamp - dragState.prevTs, 1, 250) : 50;
        var frac = speedKmh > prevSpd ? clamp((1.5 - prevSpd) / (speedKmh - prevSpd), 0, 1) : 0.5;
        dragState.launchStartTs = timestamp - dtArmed * (1 - frac);
        dragState.state = 'running';
        dragState.elapsedMs = Math.max(0, Math.round(timestamp - dragState.launchStartTs));
        var avgMs = ((prevSpd + speedKmh) / 2) / 3.6;
        dragState.distanceM = avgMs * (dtArmed * (1 - frac) / 1000);
        dragState.stoppedSinceTs = null;
      }
      dragState.prevTs = timestamp;
      dragState.prevSpeedKmh = speedKmh;
      return getDragSnapshot();
    }

    var dtMs = dragState.prevTs !== null ? clamp(timestamp - dragState.prevTs, 0, 1000) : 0;
    var dtSec = dtMs / 1000;
    var prevDist = dragState.distanceM;
    var avgSpeedMs = ((dragState.prevSpeedKmh + speedKmh) / 2) / 3.6;
    dragState.distanceM += avgSpeedMs * dtSec;

    var prevElapsedMs = dragState.elapsedMs;
    dragState.elapsedMs = Math.max(0, Math.round(timestamp - dragState.launchStartTs));
    var bestsUpdated = false;

    if (dragState.t0_50 === null && speedKmh >= 50) {
      var frac50 = speedKmh > dragState.prevSpeedKmh ? clamp((50 - dragState.prevSpeedKmh) / (speedKmh - dragState.prevSpeedKmh), 0, 1) : 1;
      dragState.t0_50 = Number(((prevElapsedMs + dtMs * frac50) / 1000).toFixed(2));
      if (maybeUpdateDragBest('t0_50', dragState.t0_50, true)) bestsUpdated = true;
    }

    if (dragState.t0_100 === null && speedKmh >= 100) {
      var frac100 = speedKmh > dragState.prevSpeedKmh ? clamp((100 - dragState.prevSpeedKmh) / (speedKmh - dragState.prevSpeedKmh), 0, 1) : 1;
      dragState.t0_100 = Number(((prevElapsedMs + dtMs * frac100) / 1000).toFixed(2));
      if (maybeUpdateDragBest('t0_100', dragState.t0_100, true)) bestsUpdated = true;
    }

    if (dragState.tQuarter === null && dragState.distanceM >= QUARTER_MILE_M) {
      var deltaDist = dragState.distanceM - prevDist;
      var fracQ = deltaDist > 0 ? clamp((QUARTER_MILE_M - prevDist) / deltaDist, 0, 1) : 1;
      var msQ = prevElapsedMs + dtMs * fracQ;
      var trap = dragState.prevSpeedKmh + (speedKmh - dragState.prevSpeedKmh) * fracQ;
      dragState.tQuarter = Number((msQ / 1000).toFixed(2));
      dragState.trapSpeedKmh = Number(trap.toFixed(1));
      dragState.state = 'finished';
      if (maybeUpdateDragBest('tQuarter', dragState.tQuarter, true)) bestsUpdated = true;
      if (maybeUpdateDragBest('trapSpeedKmh', dragState.trapSpeedKmh, false)) bestsUpdated = true;
    } else if (dragState.elapsedMs > 3500 && dragState.t0_50 !== null && speedKmh <= 1.2) {
      if (dragState.stoppedSinceTs === null) dragState.stoppedSinceTs = timestamp;
      else if (timestamp - dragState.stoppedSinceTs >= 2000) dragState.state = 'finished';
    } else {
      dragState.stoppedSinceTs = null;
    }

    if (bestsUpdated) persistDragBests();
    dragState.prevTs = timestamp;
    dragState.prevSpeedKmh = speedKmh;
    return getDragSnapshot();
  }

  function getDragSnapshot() {
    return {
      state: dragState.state,
      elapsedMs: dragState.elapsedMs,
      t0_50: dragState.t0_50,
      t0_100: dragState.t0_100,
      tQuarter: dragState.tQuarter,
      trapSpeedKmh: dragState.trapSpeedKmh,
      distanceM: Number(dragState.distanceM.toFixed(1)),
      bests: getDragBests()
    };
  }

  function armDragRace() {
    dragState.state = 'armed';
    dragState.wasStandstill = dragState.prevSpeedKmh <= 1.5;
    dragState.launchStartTs = null;
    dragState.prevTs = null;
    dragState.elapsedMs = 0;
    dragState.t0_50 = null;
    dragState.t0_100 = null;
    dragState.tQuarter = null;
    dragState.trapSpeedKmh = null;
    dragState.distanceM = 0;
    dragState.stoppedSinceTs = null;
    return getDragSnapshot();
  }

  function resetDragRace() {
    dragState.state = 'idle';
    dragState.wasStandstill = false;
    dragState.launchStartTs = null;
    dragState.prevTs = null;
    dragState.elapsedMs = 0;
    dragState.t0_50 = null;
    dragState.t0_100 = null;
    dragState.tQuarter = null;
    dragState.trapSpeedKmh = null;
    dragState.distanceM = 0;
    dragState.stoppedSinceTs = null;
    return getDragSnapshot();
  }

  // --- Black Box & Sparkline Buffers ---
  function recordBuffers(timestamp, values) {
    blackBox.push({
      timestamp: timestamp,
      rpm: values.rpm,
      speed: values.speed,
      boostBar: values.boostBar,
      coolantC: values.coolantC,
      mafGs: values.mafGs,
      voltageV: values.voltageV,
      kw: values.kw,
      nm: values.nm,
      gear: values.gear,
      gForce: values.gForce
    });

    while (blackBox.length > 0 && (timestamp - blackBox[0].timestamp > BLACKBOX_WINDOW_MS || blackBox.length > 2400)) {
      blackBox.shift();
    }

    var pidKeys = Object.keys(PID_CATALOG);
    for (var i = 0; i < pidKeys.length; i++) {
      var pid = pidKeys[i];
      var buf = sparklines[pid];
      var rawVal = values[pid];
      var numVal = pid === 'gear' ? (rawVal === 'N' ? 0 : toNum(rawVal, 0)) : toNum(rawVal, 0);
      buf.push({ t: timestamp, v: numVal });
      while (buf.length > 0 && (timestamp - buf[0].t > SPARKLINE_WINDOW_MS || buf.length > 600)) {
        buf.shift();
      }
    }
  }

  function getBlackBoxStats() {
    var samples = blackBox.length;
    if (samples === 0) {
      return { seconds: 0, samples: 0, maxRpm: 0, maxBoost: 0, maxSpeed: 0, maxKw: 0 };
    }
    var maxRpm = 0;
    var maxBoost = -Infinity;
    var maxSpeed = 0;
    var maxKw = 0;
    for (var i = 0; i < samples; i++) {
      var s = blackBox[i];
      if (s.rpm > maxRpm) maxRpm = s.rpm;
      if (s.boostBar > maxBoost) maxBoost = s.boostBar;
      if (s.speed > maxSpeed) maxSpeed = s.speed;
      if (s.kw > maxKw) maxKw = s.kw;
    }
    var spanSec = samples >= 2
      ? Math.min(60, Math.max(1, Math.round((blackBox[samples - 1].timestamp - blackBox[0].timestamp) / 1000)))
      : 1;

    return {
      seconds: spanSec,
      samples: samples,
      maxRpm: Math.round(maxRpm),
      maxBoost: Number((maxBoost === -Infinity ? 0 : maxBoost).toFixed(2)),
      maxSpeed: Math.round(maxSpeed),
      maxKw: Math.round(maxKw)
    };
  }

  function getSparklineData(pid, seconds) {
    var winSec = Number.isFinite(Number(seconds)) && Number(seconds) > 0 ? Number(seconds) : 15;
    var buf = sparklines[pid];
    if (!buf || buf.length === 0) return [];
    var latestTs = buf[buf.length - 1].t;
    var cutoff = latestTs - winSec * 1000;
    var out = [];
    for (var i = 0; i < buf.length; i++) {
      if (buf[i].t >= cutoff) out.push(buf[i].v);
    }
    return out;
  }

  function getBlackBoxHistory() {
    var total = blackBox.length;
    if (total === 0) return [];
    var maxPoints = 120;
    var out = [];
    if (total <= maxPoints) {
      for (var i = 0; i < total; i++) {
        out.push({
          t: blackBox[i].timestamp,
          rpm: Math.round(blackBox[i].rpm),
          speed: Math.round(blackBox[i].speed),
          boostBar: Number(blackBox[i].boostBar.toFixed(2))
        });
      }
      return out;
    }
    var step = (total - 1) / (maxPoints - 1);
    for (var k = 0; k < maxPoints; k++) {
      var idx = k === maxPoints - 1 ? total - 1 : Math.round(k * step);
      var s = blackBox[idx];
      out.push({
        t: s.timestamp,
        rpm: Math.round(s.rpm),
        speed: Math.round(s.speed),
        boostBar: Number(s.boostBar.toFixed(2))
      });
    }
    return out;
  }

  function computeExpectedBoostBar(rpm, mafGs, loadEst) {
    if (!activeProfile.hasTurbo || rpm < 700) return 0;
    var loadNorm = loadEst !== null && loadEst !== undefined && Number.isFinite(Number(loadEst))
      ? clamp(Number(loadEst) > 1 ? Number(loadEst) / 100 : Number(loadEst), 0, 1)
      : clamp((mafGs - 10) / 95, 0, 1);
    var rpmFrac = clamp((rpm - 1100) / 2200, 0, 1);
    var expected = 0.04 + loadNorm * (0.28 + 1.03 * rpmFrac);
    return Number(clamp(expected, 0, 1.45).toFixed(2));
  }

  function recordPeakValue(key, numVal, decimals) {
    if (!peaks[key]) peaks[key] = { min: null, max: null };
    if (!Number.isFinite(numVal)) return;
    var rounded = decimals > 0 ? Number(numVal.toFixed(decimals)) : Math.round(numVal);
    if (peaks[key].min === null || rounded < peaks[key].min) peaks[key].min = rounded;
    if (peaks[key].max === null || rounded > peaks[key].max) peaks[key].max = rounded;
  }

  function updatePeaks(values) {
    Object.keys(PID_CATALOG).forEach(function (pid) {
      var meta = PID_CATALOG[pid];
      var raw = values[pid];
      var num = pid === 'gear' ? (raw === 'N' ? 0 : toNum(raw, 0)) : Number(raw);
      recordPeakValue(pid, num, meta.decimals);
    });
    if (Number.isFinite(Number(values.targetBoostBar))) {
      recordPeakValue('targetBoostBar', Number(values.targetBoostBar), 2);
    }
  }

  function getPeaks() { return cloneObj(peaks); }
  function resetPeaks() { peaks = createEmptyPeaks(); return getPeaks(); }

  function exportBlackBoxCSV() {
    var header = 'timestamp,rpm,speed_kmh,boost_bar,coolant_c,maf_gs,voltage_v,power_kw,torque_nm,gear,g_force\n';
    var rows = [];
    for (var i = 0; i < blackBox.length; i++) {
      var s = blackBox[i];
      rows.push([
        new Date(s.timestamp).toISOString(),
        Math.round(s.rpm),
        Math.round(s.speed),
        Number(s.boostBar).toFixed(2),
        Number(s.coolantC).toFixed(1),
        Number(s.mafGs).toFixed(1),
        Number(s.voltageV).toFixed(2),
        Math.round(s.kw),
        Math.round(s.nm),
        s.gear,
        Number(s.gForce || 0).toFixed(2)
      ].join(','));
    }
    var csv = header + rows.join('\n') + (rows.length ? '\n' : '');

    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      var stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
      a.href = url;
      a.download = 'obd2-blackbox-' + stamp + '.csv';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
    }
    return csv;
  }

  // --- Main Frame Processor ---
  function processFrame(frame, limits) {
    var src = frame && typeof frame === 'object' ? frame : {};
    var lim = limits && typeof limits === 'object' ? limits : {};

    var timestamp = toNum(src.timestamp, Date.now());
    var rpm = clamp(toNum(src.rpm, 0), 0, 9500);
    var speed = clamp(toNum(src.speed, 0), 0, 280);
    var mapKpa = src.mapKpa !== undefined && src.mapKpa !== null && Number.isFinite(Number(src.mapKpa))
      ? Number(src.mapKpa)
      : null;
    var boostBar = src.boostBar !== undefined && src.boostBar !== null && Number.isFinite(Number(src.boostBar))
      ? clamp(Number(src.boostBar), -0.9, 2.5)
      : (mapKpa !== null ? clamp((mapKpa - 101.325) / 100, -0.9, 2.5) : 0);
    if (mapKpa === null) {
      mapKpa = Number((101.325 + boostBar * 100).toFixed(1));
    }
    var coolantC = clamp(toNum(src.coolantC, 20), -40, 150);
    var mafGs = clamp(toNum(src.mafGs, 0), 0, 300);
    var voltageV = clamp(toNum(src.voltageV, 12.6), 0, 20);
    var loadEst = src.loadEst !== undefined && src.loadEst !== null && Number.isFinite(Number(src.loadEst))
      ? Number(src.loadEst)
      : null;

    var gfSnap = E46.GForce && typeof E46.GForce.getSnapshot === 'function'
      ? E46.GForce.getSnapshot()
      : { latG: 0, lonG: 0, totalG: 0 };

    var gear = computeGear(rpm, speed, timestamp);
    var shiftLight = computeShiftLight(rpm, lim.shiftRpm);
    var power = computePowerAndFuel(rpm, speed, boostBar, mapKpa, mafGs, loadEst);
    var turboLag = updateTurboLag(timestamp, rpm, boostBar, mafGs, loadEst);
    var drag = updateDragRace(timestamp, speed);
    var targetBoostBar = Number.isFinite(Number(src.targetBoostBar))
      ? Number(src.targetBoostBar)
      : (Number.isFinite(Number(src.expectedBoostBar)) ? Number(src.expectedBoostBar) : computeExpectedBoostBar(rpm, mafGs, loadEst));

    var bufferValues = {
      rpm: rpm,
      speed: speed,
      boostBar: boostBar,
      coolantC: coolantC,
      mafGs: mafGs,
      voltageV: voltageV,
      kw: power.kw,
      nm: power.nm,
      gear: gear,
      fuelL100: power.fuelL100,
      gForce: gfSnap.totalG,
      targetBoostBar: targetBoostBar
    };
    recordBuffers(timestamp, bufferValues);
    updatePeaks(bufferValues);

    var out = {};
    var keys = Object.keys(src);
    for (var i = 0; i < keys.length; i++) out[keys[i]] = src[keys[i]];
    out.timestamp = timestamp;
    out.rpm = Math.round(rpm);
    out.speed = Math.round(speed);
    out.boostBar = Number(boostBar.toFixed(2));
    out.targetBoostBar = Number(targetBoostBar.toFixed(2));
    out.mapKpa = mapKpa;
    out.coolantC = Number(coolantC.toFixed(1));
    out.mafGs = Number(mafGs.toFixed(1));
    out.voltageV = Number(voltageV.toFixed(2));
    out.gear = gear;
    out.kw = power.kw;
    out.nm = power.nm;
    out.fuelL100 = power.fuelL100;
    out.gForce = gfSnap.totalG;
    out.gForceLat = gfSnap.latG;
    out.gForceLon = gfSnap.lonG;
    out.shiftLight = shiftLight;
    out.power = power;
    out.turboLag = turboLag;
    out.drag = drag;
    return out;
  }

  // --- Custom Widgets CRUD ---
  function validScreen(screen) { return screen === 'telemetry' ? 'telemetry' : 'cockpit'; }
  function hasFiniteThreshold(val) { return val !== null && val !== undefined && val !== '' && Number.isFinite(Number(val)); }
  function normalizeStyle(rawStyle) {
    if (rawStyle === 'arc') return 'analog';
    return WIDGET_STYLES.indexOf(rawStyle) !== -1 ? rawStyle : 'digital';
  }
  function normalizeSize(rawSize) { return WIDGET_SIZES.indexOf(rawSize) !== -1 ? rawSize : '1x1'; }

  function sanitizeWidget(raw, fallbackIndex, usedIds) {
    if (!raw || typeof raw !== 'object') return null;
    var pid = PID_CATALOG[raw.pid] ? raw.pid : 'rpm';
    var meta = PID_CATALOG[pid];
    var style = normalizeStyle(raw.style);
    var size = normalizeSize(raw.size);
    var warn = hasFiniteThreshold(raw.warnThreshold) ? Number(raw.warnThreshold) : meta.defaultWarn;
    var title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 32) : meta.shortLabel;
    var rawId = typeof raw.id === 'string' ? raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    var id = rawId || ('w_' + pid + '_' + (fallbackIndex || 0));
    if (usedIds && usedIds[id]) id = id + '_' + (fallbackIndex || 0);
    if (usedIds) usedIds[id] = true;
    return { id: id, pid: pid, style: style, size: size, warnThreshold: warn, title: title };
  }

  function loadWidgetStore() {
    var stored = storageGet(STORAGE_KEYS.WIDGETS, DEFAULT_WIDGETS);
    var result = { cockpit: [], telemetry: [] };
    ['cockpit', 'telemetry'].forEach(function (scr) {
      if (Array.isArray(stored[scr])) {
        var list = [];
        var usedIds = Object.create(null);
        for (var i = 0; i < stored[scr].length; i++) {
          var w = sanitizeWidget(stored[scr][i], i, usedIds);
          if (w) list.push(w);
        }
        result[scr] = list;
      } else {
        result[scr] = cloneObj(DEFAULT_WIDGETS[scr]);
      }
    });
    return result;
  }

  var widgetStore = loadWidgetStore();
  function saveWidgetStore() { storageSet(STORAGE_KEYS.WIDGETS, widgetStore); }
  function getWidgets(screen) { return cloneObj(widgetStore[validScreen(screen)]); }

  function addWidget(screen, cfg) {
    var scr = validScreen(screen);
    var src = cfg && typeof cfg === 'object' ? cfg : {};
    var pid = PID_CATALOG[src.pid] ? src.pid : 'rpm';
    var meta = PID_CATALOG[pid];
    var widget = {
      id: 'w_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      pid: pid,
      style: normalizeStyle(src.style),
      size: normalizeSize(src.size),
      warnThreshold: hasFiniteThreshold(src.warnThreshold) ? Number(src.warnThreshold) : meta.defaultWarn,
      title: typeof src.title === 'string' && src.title.trim() ? src.title.trim().slice(0, 32) : meta.shortLabel
    };
    widgetStore[scr].push(widget);
    saveWidgetStore();
    return cloneObj(widget);
  }

  function updateWidget(screen, id, patch) {
    var scr = validScreen(screen);
    var list = widgetStore[scr];
    var p = patch && typeof patch === 'object' ? patch : {};
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        if (p.pid && PID_CATALOG[p.pid]) list[i].pid = p.pid;
        if (p.style) list[i].style = normalizeStyle(p.style);
        if (WIDGET_SIZES.indexOf(p.size) !== -1) list[i].size = p.size;
        if (hasFiniteThreshold(p.warnThreshold)) list[i].warnThreshold = Number(p.warnThreshold);
        if (typeof p.title === 'string' && p.title.trim()) list[i].title = p.title.trim().slice(0, 32);
        saveWidgetStore();
        return cloneObj(list[i]);
      }
    }
    return null;
  }

  function removeWidget(screen, id) {
    var scr = validScreen(screen);
    var before = widgetStore[scr].length;
    widgetStore[scr] = widgetStore[scr].filter(function (w) { return w.id !== id; });
    if (widgetStore[scr].length !== before) {
      saveWidgetStore();
      return true;
    }
    return false;
  }

  function toggleWidgetSize(screen, id) {
    var scr = validScreen(screen);
    var list = widgetStore[scr];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        var curIdx = WIDGET_SIZES.indexOf(list[i].size);
        list[i].size = WIDGET_SIZES[(curIdx + 1) % WIDGET_SIZES.length];
        saveWidgetStore();
        return cloneObj(list[i]);
      }
    }
    return null;
  }

  function moveWidget(screen, id, delta) {
    var scr = validScreen(screen);
    var list = widgetStore[scr];
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { idx = i; break; }
    }
    if (idx === -1) return getWidgets(scr);
    var target = idx + (delta < 0 ? -1 : 1);
    if (target < 0 || target >= list.length) return getWidgets(scr);
    var item = list.splice(idx, 1)[0];
    list.splice(target, 0, item);
    saveWidgetStore();
    return getWidgets(scr);
  }

  function reorderWidget(screen, fromId, toId) {
    var scr = validScreen(screen);
    var list = widgetStore[scr];
    var fromIdx = -1, toIdx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === fromId) fromIdx = i;
      if (list[i].id === toId) toIdx = i;
    }
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return getWidgets(scr);
    var item = list.splice(fromIdx, 1)[0];
    list.splice(toIdx, 0, item);
    saveWidgetStore();
    return getWidgets(scr);
  }

  function resetWidgets(screen) {
    if (screen === 'cockpit' || screen === 'telemetry') {
      widgetStore[screen] = cloneObj(DEFAULT_WIDGETS[screen]);
      saveWidgetStore();
      return getWidgets(screen);
    }
    widgetStore = cloneObj(DEFAULT_WIDGETS);
    saveWidgetStore();
    return getWidgets('cockpit');
  }

  // --- Formatting & Helpers ---
  function formatPidValue(meta, value) {
    if (value === null || value === undefined || value === '') return '--';
    if (meta.id === 'gear') {
      if (value === 'N' || value === 0 || value === '0') return 'N';
      return String(value);
    }
    var n = Number(value);
    if (!Number.isFinite(n)) return '--';
    return n.toFixed(meta.decimals);
  }

  function toNumericPidValue(meta, value) {
    if (meta.id === 'gear') return value === 'N' ? 0 : toNum(value, 0);
    return toNum(value, meta.min);
  }

  function computeIsWarn(meta, widget, numVal, explicitWarn, displayVal) {
    if (typeof explicitWarn === 'boolean') return explicitWarn;
    if (displayVal === '--') return false;
    var thr = widget && hasFiniteThreshold(widget.warnThreshold) ? Number(widget.warnThreshold) : meta.defaultWarn;
    if (meta.warnDirection === 'low') return numVal <= thr;
    return numVal >= thr;
  }

  function formatPeakRange(meta, peak) {
    if (!peak || (peak.min === null && peak.max === null)) return '';
    var fmt = function (v) {
      if (v === null || v === undefined || !Number.isFinite(Number(v))) return '--';
      if (meta.id === 'gear') return Number(v) === 0 ? 'N' : String(Math.round(Number(v)));
      return Number(v).toFixed(meta.decimals);
    };
    return 'MIN ' + fmt(peak.min) + ' · MAX ' + fmt(peak.max);
  }

  // --- Digital, Bar, Sparkline Renderers ---
  function renderDigitalHTML(meta, widget, displayVal, pct, warnStr, isWarn, opts) {
    var peakText = opts && opts.peak ? formatPeakRange(meta, opts.peak) : '';
    var isHero = widget && widget.size === '2x2';
    var rightSub = peakText || ('LIM ' + warnStr);
    return (
      '<div class="e46-wg e46-wg--digital' + (isHero ? ' e46-wg--2x2' : '') + (isWarn ? ' is-warn' : '') + '" data-wg-kind="digital" data-pid="' + escapeHtml(meta.id) + '">' +
        '<div class="e46-wg-readout">' +
          '<span class="e46-wg-val" style="font-variant-numeric:tabular-nums">' + escapeHtml(displayVal) + '</span>' +
          (meta.unit ? '<span class="e46-wg-unit">' + escapeHtml(meta.unit) + '</span>' : '') +
        '</div>' +
        '<div class="e46-wg-sub" style="font-variant-numeric:tabular-nums">' +
          '<span>' + escapeHtml(meta.shortLabel) + '</span>' +
          '<span class="e46-wg-sub-right">' + escapeHtml(rightSub) + '</span>' +
        '</div>' +
        '<div class="e46-wg-track"><div class="e46-wg-fill" style="width:' + (pct * 100).toFixed(1) + '%"></div></div>' +
      '</div>'
    );
  }

  function renderBarHTML(meta, displayVal, pct, isWarn, opts) {
    var totalSegs = 12;
    var litSegs = displayVal === '--' ? 0 : Math.round(pct * totalSegs);
    var segHtml = '';
    for (var i = 0; i < totalSegs; i++) {
      var on = i < litSegs;
      var zone = 'norm';
      if (meta.warnDirection === 'low') {
        if (i < 3) zone = 'crit';
        else if (i < 5) zone = 'amber';
      } else {
        if (i >= 10) zone = 'crit';
        else if (i >= 7) zone = 'amber';
      }
      segHtml += '<span class="e46-wg-seg e46-wg-seg--' + zone + (on ? ' is-on' : '') + '"></span>';
    }
    var peakText = opts && opts.peak ? formatPeakRange(meta, opts.peak) : '';
    return (
      '<div class="e46-wg e46-wg--bar' + (isWarn ? ' is-warn' : '') + '" data-wg-kind="bar" data-pid="' + escapeHtml(meta.id) + '">' +
        '<div class="e46-wg-readout">' +
          '<span class="e46-wg-val" style="font-variant-numeric:tabular-nums">' + escapeHtml(displayVal) + '</span>' +
          (meta.unit ? '<span class="e46-wg-unit">' + escapeHtml(meta.unit) + '</span>' : '') +
        '</div>' +
        '<div class="e46-wg-segs" role="meter" aria-valuenow="' + escapeHtml(displayVal) + '" aria-valuemin="' + meta.min + '" aria-valuemax="' + meta.max + '">' +
          segHtml +
        '</div>' +
        '<div class="e46-wg-scale" style="font-variant-numeric:tabular-nums">' +
          (peakText
            ? '<span class="e46-wg-scale-left">' + escapeHtml(peakText) + '</span><span></span>'
            : '<span class="e46-wg-scale-left">' + meta.min + '</span><span>' + meta.max + (meta.unit ? ' ' + escapeHtml(meta.unit) : '') + '</span>') +
        '</div>' +
      '</div>'
    );
  }

  var DIAL_SPECS = {
    rpm: {
      title: 'OTÁČKY',
      scaleLabel: '×1000',
      unit: 'RPM',
      min: 0,
      max: 5200,
      minorStep: 200,
      majorTicks: [0, 1000, 2000, 3000, 4000, 5000],
      scaleMultiplier: 0.001,
      tickDecimals: 0,
      orangeZoneStart: 4000,
      redline: 4450
    },
    speed: {
      title: 'RYCHLOST',
      unit: 'km/h',
      min: 0,
      max: 220,
      minorStep: 10,
      majorStep: 20,
      tickDecimals: 0,
      orangeZoneStart: 170,
      redline: 190
    },
    boostBar: {
      title: 'TURBO',
      unit: 'bar',
      min: -0.2,
      max: 1.8,
      minorStep: 0.1,
      majorStep: 0.4,
      tickDecimals: 1,
      orangeZoneStart: 1.3,
      redline: 1.50
    },
    coolantC: {
      title: 'VODA',
      unit: '°C',
      min: 20,
      max: 120,
      minorStep: 5,
      majorStep: 20,
      tickDecimals: 0,
      orangeZoneStart: 94,
      redline: 98
    },
    kw: {
      title: 'VÝKON',
      unit: 'kW',
      min: 0,
      max: 150,
      minorStep: 10,
      majorStep: 30,
      tickDecimals: 0,
      orangeZoneStart: 115,
      redline: 130
    },
    nm: {
      title: 'KROUŤÁK',
      unit: 'Nm',
      min: 0,
      max: 380,
      minorStep: 20,
      majorStep: 80,
      tickDecimals: 0,
      orangeZoneStart: 300,
      redline: 340
    },
    voltageV: {
      title: 'BATERIE',
      unit: 'V',
      min: 10,
      max: 16,
      minorStep: 0.5,
      majorStep: 1,
      tickDecimals: 0,
      lowRedline: 11.8,
      redline: 15.2
    },
    mafGs: {
      title: 'MAF',
      unit: 'g/s',
      min: 0,
      max: 140,
      minorStep: 10,
      majorStep: 20,
      tickDecimals: 0,
      orangeZoneStart: 105,
      redline: 125
    },
    fuelL100: {
      title: 'SPOTŘEBA',
      unit: 'L/100',
      min: 0,
      max: 25,
      minorStep: 1,
      majorStep: 5,
      tickDecimals: 0,
      orangeZoneStart: 14,
      redline: 18
    },
    gear: {
      title: 'STUPEŇ',
      unit: 'GEAR',
      min: 0,
      max: 5,
      minorStep: 1,
      majorStep: 1,
      tickDecimals: 0
    },
    gForce: {
      title: 'G-FORCE',
      unit: 'G',
      min: 0,
      max: 1.5,
      minorStep: 0.1,
      majorStep: 0.3,
      tickDecimals: 1,
      orangeZoneStart: 0.85,
      redline: 1.05
    }
  };

  var dialUidCounter = 0;

  function polarToCartesian(cx, cy, r, angleDeg) {
    var rad = ((angleDeg - 90) * Math.PI) / 180.0;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function describeDialArc(cx, cy, r, startAngle, endAngle) {
    var start = polarToCartesian(cx, cy, r, endAngle);
    var end = polarToCartesian(cx, cy, r, startAngle);
    var largeArc = Math.abs(endAngle - startAngle) <= 180 ? '0' : '1';
    return 'M ' + start.x.toFixed(2) + ' ' + start.y.toFixed(2) +
           ' A ' + r + ' ' + r + ' 0 ' + largeArc + ' 0 ' +
           end.x.toFixed(2) + ' ' + end.y.toFixed(2);
  }

  function dialValueToAngle(val, minVal, maxVal) {
    var span = Math.max(0.0001, maxVal - minVal);
    var ratio = clamp((val - minVal) / span, 0, 1);
    return -120 + ratio * 240;
  }

  function getDialStructureSig(meta, spec, options) {
    return [
      meta.id,
      spec.min,
      spec.max,
      options.compact ? '1' : '0',
      options.showProgress !== false ? '1' : '0',
      hasFiniteThreshold(options.warnThreshold) ? Number(options.warnThreshold) : '',
      options.title || ''
    ].join('|');
  }

  function buildRoundDialSVG(meta, spec, displayVal, numVal, isWarn, opts) {
    var options = opts && typeof opts === 'object' ? opts : {};
    var compact = Boolean(options.compact);
    var minVal = spec.min;
    var maxVal = spec.max;
    var startAngle = -120;
    var endAngle = 120;
    var uid = 'e46d_' + (++dialUidCounter);
    var normGradId = 'e46DialNorm_' + uid;
    var warnGradId = 'e46DialWarn_' + uid;
    var coldGradId = 'e46DialCold_' + uid;
    var readyGradId = 'e46DialReady_' + uid;

    var redline = spec.redline;
    var lowRedline = spec.lowRedline;
    var orangeZoneStart = spec.orangeZoneStart;
    if (hasFiniteThreshold(options.warnThreshold)) {
      var customThr = Number(options.warnThreshold);
      if (meta.warnDirection === 'low') {
        lowRedline = customThr;
      } else {
        redline = customThr;
        if (typeof orangeZoneStart === 'number' && orangeZoneStart >= redline) {
          orangeZoneStart = redline - (maxVal - minVal) * 0.08;
        }
      }
    }

    var accentCol = 'var(--accent-primary, var(--accent, #FF7B00))';
    var warnCol = 'var(--warn, #FF9500)';
    var critCol = 'var(--alarm-color, var(--crit, #FF1E00))';
    var tickCol = 'var(--text-secondary, #9AA3B2)';
    var textCol = 'var(--text-main, var(--text-primary, #F2F2F0))';
    var mutedCol = 'var(--text-muted, #8E95A4)';
    var dialBg = 'var(--bg-main, var(--bg-inset, #080808))';
    var surfaceBg = 'var(--bg-panel, var(--bg-surface, #141414))';

    var thermalAura = meta.id === 'coolantC' ? (options.thermalAura || 'cold') : '';
    var bezelCol = isWarn ? critCol : (thermalAura === 'cold' ? '#38BDF8' : (thermalAura === 'ready' ? '#00E676' : 'var(--border-strong, #2A303B)'));
    var boxStroke = isWarn ? critCol : 'var(--border-color, #232833)';

    var pct = displayVal === '--' ? 0 : clamp((numVal - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1);
    var needleAngle = startAngle + pct * 240;
    var sweepCol = isWarn ? critCol : (thermalAura === 'cold' ? '#38BDF8' : (thermalAura === 'ready' ? '#00E676' : accentCol));
    var progressPathD = (options.showProgress !== false && displayVal !== '--' && pct > 0.005)
      ? describeDialArc(100, 100, 79, startAngle, needleAngle)
      : '';

    var arcsHtml = '';
    arcsHtml += '<path d="' + describeDialArc(100, 100, 79, startAngle, endAngle) + '" fill="none" stroke="var(--border-color, #232833)" stroke-width="3.5" stroke-opacity="0.55" />';
    arcsHtml += '<path class="e46-dial-progress" d="' + progressPathD + '" fill="none" stroke="' + sweepCol + '" stroke-width="4.5" stroke-opacity="0.72" />';

    if (typeof orangeZoneStart === 'number' && typeof redline === 'number' && redline > orangeZoneStart) {
      var a1 = dialValueToAngle(orangeZoneStart, minVal, maxVal);
      var a2 = dialValueToAngle(redline, minVal, maxVal);
      if (a2 > a1 + 0.5) {
        arcsHtml += '<path d="' + describeDialArc(100, 100, 79, a1, a2) + '" fill="none" stroke="' + warnCol + '" stroke-width="4.5" stroke-opacity="0.82" />';
      }
    }
    if (typeof redline === 'number' && redline < maxVal) {
      var rStart = dialValueToAngle(redline, minVal, maxVal);
      arcsHtml += '<path d="' + describeDialArc(100, 100, 79, rStart, endAngle) + '" fill="none" stroke="' + critCol + '" stroke-width="4.5" stroke-opacity="0.92" />';
    }
    if (typeof lowRedline === 'number' && lowRedline > minVal) {
      var lEnd = dialValueToAngle(lowRedline, minVal, maxVal);
      arcsHtml += '<path d="' + describeDialArc(100, 100, 79, startAngle, lEnd) + '" fill="none" stroke="' + critCol + '" stroke-width="4.5" stroke-opacity="0.92" />';
    }

    var ticksHtml = '';
    var minorStep = spec.minorStep || ((maxVal - minVal) / 20);
    var totalMinor = Math.max(1, Math.round((maxVal - minVal) / minorStep));
    var majorTicks = Array.isArray(spec.majorTicks) ? spec.majorTicks : null;
    var majorStep = spec.majorStep || ((maxVal - minVal) / 5);
    var minorPerMajor = Math.max(1, Math.round(majorStep / minorStep));
    var denseLabels = !majorTicks && (totalMinor / minorPerMajor) >= 9;

    for (var k = 0; k <= totalMinor; k++) {
      var val = Number((minVal + k * minorStep).toFixed(4));
      if (val > maxVal + 1e-6) break;
      var angle = dialValueToAngle(val, minVal, maxVal);
      var isMajor = false;
      if (majorTicks) {
        for (var m = 0; m < majorTicks.length; m++) {
          if (Math.abs(val - majorTicks[m]) < minorStep * 0.25) {
            isMajor = true;
            break;
          }
        }
      } else {
        isMajor = (k % minorPerMajor === 0);
      }

      var isRedTick = (typeof redline === 'number' && val >= redline - 1e-6) ||
                      (typeof lowRedline === 'number' && val <= lowRedline + 1e-6);
      var isOrangeTick = !isRedTick && typeof orangeZoneStart === 'number' && val >= orangeZoneStart - 1e-6;

      var outerPos = polarToCartesian(100, 100, 83, angle);
      var innerPos = polarToCartesian(100, 100, isMajor ? 70 : 76, angle);
      var tStroke = isRedTick ? critCol : (isOrangeTick ? warnCol : tickCol);
      var tWidth = isMajor ? 2.2 : 1.05;

      ticksHtml += '<line x1="' + outerPos.x.toFixed(1) + '" y1="' + outerPos.y.toFixed(1) + '" x2="' + innerPos.x.toFixed(1) + '" y2="' + innerPos.y.toFixed(1) + '" stroke="' + tStroke + '" stroke-width="' + tWidth + '" stroke-linecap="round" />';

      if (isMajor && (!compact || k === 0 || k === totalMinor || k % (minorPerMajor * 2) === 0 || majorTicks)) {
        var rLabel = denseLabels ? 58.5 : 56.5;
        var labelPos = polarToCartesian(100, 100, rLabel, angle);
        var scaled = spec.scaleMultiplier ? val * spec.scaleMultiplier : val;
        var dispTick = spec.tickDecimals > 0 ? scaled.toFixed(spec.tickDecimals) : String(Math.round(scaled));
        var lblCol = isRedTick ? critCol : (isOrangeTick ? warnCol : textCol);
        var fSize = compact ? (denseLabels ? 7.0 : 8.6) : (denseLabels ? 7.6 : 9.6);
        ticksHtml += '<text x="' + labelPos.x.toFixed(1) + '" y="' + (labelPos.y + 3.2).toFixed(1) + '" fill="' + lblCol + '" font-family="JetBrains Mono, ui-monospace, monospace" font-size="' + fSize + '" font-weight="800" text-anchor="middle">' + dispTick + '</text>';
      }
    }

    var rawTitle = typeof options.title === 'string' && options.title.trim()
      ? options.title.trim()
      : (spec.scaleLabel ? spec.title + ' ' + spec.scaleLabel : spec.title);
    var unitLabel = spec.unit || meta.unit || meta.shortLabel || '';
    var needleCol = isWarn ? critCol : accentCol;
    var valFill = isWarn ? critCol : textCol;
    var boxValSize = compact ? 17.5 : 16;

    var coolantDefs = meta.id === 'coolantC'
      ? '<radialGradient id="' + coldGradId + '" cx="50%" cy="50%" r="54%">' +
          '<stop offset="0%" stop-color="#38BDF8" stop-opacity="0.34" />' +
          '<stop offset="62%" stop-color="#0EA5E9" stop-opacity="0.16" />' +
          '<stop offset="100%" stop-color="#0284C7" stop-opacity="0" />' +
        '</radialGradient>' +
        '<radialGradient id="' + readyGradId + '" cx="50%" cy="50%" r="54%">' +
          '<stop offset="0%" stop-color="#00E676" stop-opacity="0.34" />' +
          '<stop offset="62%" stop-color="#10B981" stop-opacity="0.14" />' +
          '<stop offset="100%" stop-color="#059669" stop-opacity="0" />' +
        '</radialGradient>'
      : '';

    var coolantCircles = meta.id === 'coolantC'
      ? '<circle class="dial-backlight-cold" cx="100" cy="100" r="91" fill="url(#' + coldGradId + ')" opacity="' + (!isWarn && thermalAura === 'cold' ? '0.95' : '0') + '" />' +
        '<circle class="dial-backlight-ready" cx="100" cy="100" r="91" fill="url(#' + readyGradId + ')" opacity="' + (!isWarn && thermalAura === 'ready' ? '0.95' : '0') + '" />'
      : '';

    return (
      '<svg class="analog-gauge-svg e46-dial-svg" viewBox="0 0 200 200" role="img" aria-label="' + escapeHtml(rawTitle + ' ' + displayVal + ' ' + unitLabel) + '">' +
        '<defs>' +
          '<radialGradient id="' + normGradId + '" cx="50%" cy="50%" r="52%">' +
            '<stop offset="0%" stop-color="' + accentCol + '" stop-opacity="0.16" />' +
            '<stop offset="65%" stop-color="' + accentCol + '" stop-opacity="0.04" />' +
            '<stop offset="100%" stop-color="' + accentCol + '" stop-opacity="0" />' +
          '</radialGradient>' +
          '<radialGradient id="' + warnGradId + '" cx="50%" cy="50%" r="52%">' +
            '<stop offset="0%" stop-color="#D90404" stop-opacity="0.88" />' +
            '<stop offset="56%" stop-color="#8A0000" stop-opacity="0.52" />' +
            '<stop offset="100%" stop-color="#4A0000" stop-opacity="0" />' +
          '</radialGradient>' +
          coolantDefs +
        '</defs>' +
        '<circle class="e46-dial-bezel" cx="100" cy="100" r="95" fill="' + dialBg + '" stroke="' + bezelCol + '" stroke-width="4.5" />' +
        '<circle class="dial-backlight-normal" cx="100" cy="100" r="91" fill="url(#' + normGradId + ')" />' +
        coolantCircles +
        '<circle class="dial-backlight-critical" cx="100" cy="100" r="91" fill="url(#' + warnGradId + ')" opacity="' + (isWarn ? '0.94' : '0') + '" />' +
        arcsHtml +
        ticksHtml +
        '<g class="gauge-needle-group e46-dial-needle" transform="rotate(' + needleAngle.toFixed(1) + ' 100 100)" style="' + (displayVal === '--' ? 'display:none' : '') + '">' +
          '<polygon class="e46-dial-needle-poly" points="97.8,107 102.2,107 100.8,24 99.2,24" fill="' + needleCol + '" />' +
        '</g>' +
        '<circle class="e46-dial-hub" cx="100" cy="100" r="7.5" fill="' + surfaceBg + '" stroke="' + needleCol + '" stroke-width="2.4" />' +
        '<g class="gauge-foreground">' +
          '<text x="100" y="122" fill="' + mutedCol + '" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="8.6" font-weight="800" letter-spacing="0.06em" text-anchor="middle">' + escapeHtml(rawTitle.toUpperCase()) + '</text>' +
          '<rect class="e46-dial-box" x="55" y="129" width="90" height="35" rx="6" fill="' + surfaceBg + '" stroke="' + boxStroke + '" stroke-width="1.3" />' +
          '<text class="e46-dial-val" x="100" y="148" fill="' + valFill + '" font-family="JetBrains Mono, ui-monospace, monospace" font-size="' + boxValSize + '" font-weight="800" style="font-variant-numeric:tabular-nums" text-anchor="middle">' + escapeHtml(displayVal) + '</text>' +
          '<text class="e46-dial-unit" x="100" y="160" fill="' + mutedCol + '" font-family="JetBrains Mono, ui-monospace, monospace" font-size="7.4" font-weight="700" text-anchor="middle">' + escapeHtml(unitLabel) + '</text>' +
        '</g>' +
      '</svg>'
    );
  }

  function renderHalfGaugeSVG(pid, value, isWarn, opts) {
    var meta = PID_CATALOG[pid] || PID_CATALOG.rpm;
    var spec = DIAL_SPECS[meta.id] || DIAL_SPECS.rpm;
    var options = opts && typeof opts === 'object' ? opts : {};
    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var warnCfg = hasFiniteThreshold(options.warnThreshold) ? { warnThreshold: Number(options.warnThreshold) } : null;
    var warnFlag = computeIsWarn(meta, warnCfg, numVal, isWarn, displayVal);

    var minVal = hasFiniteThreshold(options.min) ? Number(options.min) : spec.min;
    var maxVal = hasFiniteThreshold(options.max) ? Number(options.max) : spec.max;
    var cx = 100, cy = 94, r = 77, startAngle = -90, endAngle = 90;
    var uid = 'e46h_' + (++dialUidCounter);
    var warnGradId = 'e46HalfWarn_' + uid;

    var pct = displayVal === '--' ? 0 : clamp((numVal - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1);
    var needleAngle = startAngle + pct * 180;

    var accentCol = 'var(--accent-primary, var(--accent, #FF7B00))';
    var warnCol = 'var(--warn, #FF9500)';
    var critCol = 'var(--alarm-color, var(--crit, #FF1E00))';
    var tickCol = 'var(--text-secondary, #9AA3B2)';
    var textCol = 'var(--text-main, var(--text-primary, #F2F2F0))';
    var mutedCol = 'var(--text-muted, #8E95A4)';
    var dialBg = 'var(--bg-main, var(--bg-inset, #080808))';
    var surfaceBg = 'var(--bg-panel, var(--bg-surface, #141414))';
    var trackCol = 'var(--border-color, #252A34)';
    var activeCol = warnFlag ? critCol : accentCol;
    var bezelCol = warnFlag ? critCol : 'var(--border-strong, #2A303B)';
    var boxStroke = warnFlag ? critCol : 'var(--border-color, #232833)';

    var redline = spec.redline;
    var lowRedline = spec.lowRedline;
    var orangeZoneStart = spec.orangeZoneStart;
    if (hasFiniteThreshold(options.warnThreshold)) {
      var customThr = Number(options.warnThreshold);
      if (meta.warnDirection === 'low') {
        lowRedline = customThr;
      } else {
        redline = customThr;
        if (typeof orangeZoneStart === 'number' && orangeZoneStart >= redline) {
          orangeZoneStart = redline - (maxVal - minVal) * 0.08;
        }
      }
    }

    var halfProgressD = (displayVal !== '--' && pct > 0.005) ? describeDialArc(cx, cy, r, startAngle, needleAngle) : '';
    var arcsHtml = '';
    arcsHtml += '<path d="' + describeDialArc(cx, cy, r, startAngle, endAngle) + '" fill="none" stroke="' + trackCol + '" stroke-width="4" stroke-opacity="0.6" />';
    arcsHtml += '<path class="e46-half-progress" d="' + halfProgressD + '" fill="none" stroke="' + activeCol + '" stroke-width="5" stroke-opacity="0.82" />';

    if (typeof orangeZoneStart === 'number' && typeof redline === 'number' && redline > orangeZoneStart) {
      var oa1 = startAngle + clamp((orangeZoneStart - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1) * 180;
      var oa2 = startAngle + clamp((redline - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1) * 180;
      if (oa2 > oa1 + 0.5) {
        arcsHtml += '<path d="' + describeDialArc(cx, cy, r, oa1, oa2) + '" fill="none" stroke="' + warnCol + '" stroke-width="5" stroke-opacity="0.85" />';
      }
    }
    if (typeof redline === 'number' && redline < maxVal) {
      var ra1 = startAngle + clamp((redline - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1) * 180;
      arcsHtml += '<path d="' + describeDialArc(cx, cy, r, ra1, endAngle) + '" fill="none" stroke="' + critCol + '" stroke-width="5" stroke-opacity="0.92" />';
    }
    if (typeof lowRedline === 'number' && lowRedline > minVal) {
      var la2 = startAngle + clamp((lowRedline - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1) * 180;
      arcsHtml += '<path d="' + describeDialArc(cx, cy, r, startAngle, la2) + '" fill="none" stroke="' + critCol + '" stroke-width="5" stroke-opacity="0.92" />';
    }

    var ticksHtml = '';
    var minorStep = spec.minorStep || ((maxVal - minVal) / 20);
    var totalMinor = Math.max(1, Math.round((maxVal - minVal) / minorStep));
    var majorTicks = Array.isArray(spec.majorTicks) ? spec.majorTicks : null;
    var majorStep = spec.majorStep || ((maxVal - minVal) / 5);
    var minorPerMajor = Math.max(1, Math.round(majorStep / minorStep));
    var denseLabels = !majorTicks && (totalMinor / minorPerMajor) >= 8;

    for (var k = 0; k <= totalMinor; k++) {
      var val = Number((minVal + k * minorStep).toFixed(4));
      if (val > maxVal + 1e-6) break;
      var tPct = clamp((val - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1);
      var angle = startAngle + tPct * 180;
      var isMajor = false;
      if (majorTicks) {
        for (var m = 0; m < majorTicks.length; m++) {
          if (Math.abs(val - majorTicks[m]) < minorStep * 0.25) {
            isMajor = true;
            break;
          }
        }
      } else {
        isMajor = (k % minorPerMajor === 0);
      }

      var isRedTick = (typeof redline === 'number' && val >= redline - 1e-6) ||
                      (typeof lowRedline === 'number' && val <= lowRedline + 1e-6);
      var isOrangeTick = !isRedTick && typeof orangeZoneStart === 'number' && val >= orangeZoneStart - 1e-6;

      var outerPos = polarToCartesian(cx, cy, 81, angle);
      var innerPos = polarToCartesian(cx, cy, isMajor ? 69 : 75, angle);
      var tStroke = isRedTick ? critCol : (isOrangeTick ? warnCol : tickCol);
      var tWidth = isMajor ? 2.2 : 1.05;

      ticksHtml += '<line x1="' + outerPos.x.toFixed(1) + '" y1="' + outerPos.y.toFixed(1) + '" x2="' + innerPos.x.toFixed(1) + '" y2="' + innerPos.y.toFixed(1) + '" stroke="' + tStroke + '" stroke-width="' + tWidth + '" stroke-linecap="round" />';

      if (isMajor && (!denseLabels || k === 0 || k === totalMinor || k % (minorPerMajor * 2) === 0)) {
        var labelPos = polarToCartesian(cx, cy, 56.5, angle);
        var scaled = spec.scaleMultiplier ? val * spec.scaleMultiplier : val;
        var dispTick = spec.tickDecimals > 0 ? scaled.toFixed(spec.tickDecimals) : String(Math.round(scaled));
        var lblCol = isRedTick ? critCol : (isOrangeTick ? warnCol : textCol);
        ticksHtml += '<text x="' + labelPos.x.toFixed(1) + '" y="' + (labelPos.y + 3.2).toFixed(1) + '" fill="' + lblCol + '" font-family="JetBrains Mono, ui-monospace, monospace" font-size="8.8" font-weight="800" text-anchor="middle">' + dispTick + '</text>';
      }
    }

    var unitLabel = spec.unit || meta.unit || meta.shortLabel || '';
    var showValue = options.showValue !== false;
    var valueFontSize = displayVal.length >= 5 ? 16 : 17.5;
    var warnThrVal = hasFiniteThreshold(options.warnThreshold) ? Number(options.warnThreshold) : redline;
    var sig = ['v2', meta.id, minVal, maxVal, showValue ? '1' : '0', warnThrVal || ''].join('|');

    return (
      '<div class="e46-half-wrap' + (warnFlag ? ' is-warn' : '') + '" data-pid="' + escapeHtml(meta.id) + '" data-half-sig="' + escapeHtml(sig) + '">' +
        '<svg class="e46-half-svg" viewBox="0 0 200 136" role="img" aria-label="' + escapeHtml((options.title || meta.shortLabel) + ' ' + displayVal + ' ' + unitLabel) + '">' +
          '<defs>' +
            '<radialGradient id="' + warnGradId + '" cx="50%" cy="72%" r="72%">' +
              '<stop offset="0%" stop-color="#D90404" stop-opacity="0.72" />' +
              '<stop offset="100%" stop-color="#4A0000" stop-opacity="0" />' +
            '</radialGradient>' +
          '</defs>' +
          '<path class="e46-half-bezel" d="M 10 94 A 90 90 0 0 1 190 94 L 190 124 Q 190 132 182 132 L 18 132 Q 10 132 10 124 Z" fill="' + dialBg + '" stroke="' + bezelCol + '" stroke-width="2" />' +
          '<path class="dial-backlight-critical" d="M 14 94 A 86 86 0 0 1 186 94 Z" fill="url(#' + warnGradId + ')" opacity="' + (warnFlag ? '0.9' : '0') + '" />' +
          arcsHtml +
          ticksHtml +
          '<g class="e46-half-needle" transform="rotate(' + needleAngle.toFixed(1) + ' ' + cx + ' ' + cy + ')" style="' + (displayVal === '--' ? 'display:none' : '') + '">' +
            '<polygon class="e46-half-needle-poly" points="98,99 102,99 100.8,20 99.2,20" fill="' + activeCol + '" />' +
          '</g>' +
          '<circle class="e46-half-hub" cx="' + cx + '" cy="' + cy + '" r="6" fill="' + surfaceBg + '" stroke="' + activeCol + '" stroke-width="2.2" />' +
          (showValue
            ? '<rect class="e46-half-box" x="54" y="102" width="92" height="27" rx="5" fill="' + surfaceBg + '" stroke="' + boxStroke + '" stroke-width="1.2" />' +
              '<text class="e46-half-val" x="100" y="117.5" fill="' + (warnFlag ? critCol : textCol) + '" font-family="JetBrains Mono, ui-monospace, monospace" font-size="' + valueFontSize + '" font-weight="800" style="font-variant-numeric:tabular-nums" text-anchor="middle">' + escapeHtml(displayVal) + '</text>' +
              '<text class="e46-half-unit" x="100" y="126.5" fill="' + mutedCol + '" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="7.2" font-weight="700" letter-spacing="0.08em" text-anchor="middle">' + escapeHtml(unitLabel.toUpperCase()) + '</text>'
            : '') +
        '</svg>' +
      '</div>'
    );
  }

  function patchHalfGaugeDOM(containerEl, pid, value, isWarn, opts) {
    if (!containerEl) return false;
    var meta = PID_CATALOG[pid] || PID_CATALOG.rpm;
    var spec = DIAL_SPECS[meta.id] || DIAL_SPECS.rpm;
    var options = opts && typeof opts === 'object' ? opts : {};
    var minVal = hasFiniteThreshold(options.min) ? Number(options.min) : spec.min;
    var maxVal = hasFiniteThreshold(options.max) ? Number(options.max) : spec.max;
    var warnThr = hasFiniteThreshold(options.warnThreshold)
      ? Number(options.warnThreshold)
      : (meta.warnDirection === 'low' ? spec.lowRedline : spec.redline);
    var showValue = options.showValue !== false;
    var expectedSig = ['v2', meta.id, minVal, maxVal, showValue ? '1' : '0', warnThr || ''].join('|');

    var wrap = containerEl.querySelector('.e46-half-wrap');
    if (!wrap || wrap.getAttribute('data-half-sig') !== expectedSig) {
      containerEl.innerHTML = renderHalfGaugeSVG(pid, value, isWarn, opts);
      return true;
    }

    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var warnCfg = hasFiniteThreshold(options.warnThreshold) ? { warnThreshold: Number(options.warnThreshold) } : null;
    var warnFlag = computeIsWarn(meta, warnCfg, numVal, isWarn, displayVal);
    var pct = displayVal === '--' ? 0 : clamp((numVal - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1);
    var needleAngle = -90 + pct * 180;

    var accentCol = 'var(--accent-primary, var(--accent, #FF7B00))';
    var critCol = 'var(--alarm-color, var(--crit, #FF1E00))';
    var textCol = 'var(--text-main, var(--text-primary, #F2F2F0))';
    var activeCol = warnFlag ? critCol : accentCol;

    wrap.classList.toggle('is-warn', warnFlag);
    var bezel = wrap.querySelector('.e46-half-bezel');
    if (bezel) bezel.setAttribute('stroke', warnFlag ? critCol : 'var(--border-strong, var(--line))');

    var critGlow = wrap.querySelector('.dial-backlight-critical');
    if (critGlow) critGlow.setAttribute('opacity', warnFlag ? '0.9' : '0');

    var prog = wrap.querySelector('.e46-half-progress');
    if (prog) {
      prog.setAttribute('d', (displayVal !== '--' && pct > 0.005) ? describeDialArc(100, 94, 77, -90, needleAngle) : '');
      prog.setAttribute('stroke', activeCol);
    }

    var needle = wrap.querySelector('.e46-half-needle');
    if (needle) {
      needle.style.display = displayVal === '--' ? 'none' : '';
      needle.setAttribute('transform', 'rotate(' + needleAngle.toFixed(1) + ' 100 94)');
      var poly = needle.querySelector('.e46-half-needle-poly');
      if (poly) poly.setAttribute('fill', activeCol);
    }

    var hub = wrap.querySelector('.e46-half-hub');
    if (hub) hub.setAttribute('stroke', activeCol);

    var box = wrap.querySelector('.e46-half-box');
    if (box) box.setAttribute('stroke', warnFlag ? critCol : 'var(--border-color, var(--line))');

    var valEl = wrap.querySelector('.e46-half-val');
    if (valEl) {
      valEl.textContent = displayVal;
      valEl.setAttribute('fill', warnFlag ? critCol : textCol);
    }
    return true;
  }

  function renderAnalogDialSVG(pid, value, isWarn, opts) {
    var meta = PID_CATALOG[pid] || PID_CATALOG.rpm;
    var spec = DIAL_SPECS[meta.id] || DIAL_SPECS.rpm;
    var options = opts && typeof opts === 'object' ? opts : {};
    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var warnCfg = hasFiniteThreshold(options.warnThreshold) ? { warnThreshold: Number(options.warnThreshold) } : null;
    var warnFlag = computeIsWarn(meta, warnCfg, numVal, isWarn, displayVal);
    var warnText = typeof options.warnText === 'string' && options.warnText.trim()
      ? options.warnText.trim()
      : (meta.warnDirection === 'low' ? 'NÍZKÁ HODNOTA' : 'LIMIT PŘEKROČEN');

    var dialOpts = {
      compact: Boolean(options.compact),
      showProgress: options.showProgress !== false,
      warnThreshold: options.warnThreshold,
      title: options.title || options.label,
      thermalAura: options.thermalAura
    };
    var sig = getDialStructureSig(meta, spec, dialOpts);
    var svg = buildRoundDialSVG(meta, spec, displayVal, numVal, warnFlag, dialOpts);

    return (
      '<div class="e46-dial-wrap' + (warnFlag ? ' is-warn' : '') + '" data-pid="' + escapeHtml(meta.id) + '" data-dial-sig="' + escapeHtml(sig) + '" data-thermal="' + escapeHtml(options.thermalAura || '') + '">' +
        svg +
        '<span class="e46-dial-warn-pill warning-pill"' + (warnFlag ? '' : ' style="display:none"') + '>' + escapeHtml(warnText) + '</span>' +
      '</div>'
    );
  }

  function patchAnalogDialDOM(containerEl, pid, value, isWarn, opts) {
    if (!containerEl) return false;
    var meta = PID_CATALOG[pid] || PID_CATALOG.rpm;
    var spec = DIAL_SPECS[meta.id] || DIAL_SPECS.rpm;
    var options = opts && typeof opts === 'object' ? opts : {};
    var dialOpts = {
      compact: Boolean(options.compact),
      showProgress: options.showProgress !== false,
      warnThreshold: options.warnThreshold,
      title: options.title || options.label,
      thermalAura: options.thermalAura
    };
    var expectedSig = getDialStructureSig(meta, spec, dialOpts);
    var wrap = containerEl.querySelector('.e46-dial-wrap');

    if (!wrap || wrap.getAttribute('data-dial-sig') !== expectedSig) {
      containerEl.innerHTML = renderAnalogDialSVG(pid, value, isWarn, opts);
      return true;
    }

    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var warnCfg = hasFiniteThreshold(options.warnThreshold) ? { warnThreshold: Number(options.warnThreshold) } : null;
    var warnFlag = computeIsWarn(meta, warnCfg, numVal, isWarn, displayVal);
    var warnText = typeof options.warnText === 'string' && options.warnText.trim()
      ? options.warnText.trim()
      : (meta.warnDirection === 'low' ? 'NÍZKÁ HODNOTA' : 'LIMIT PŘEKROČEN');

    var pct = displayVal === '--' ? 0 : clamp((numVal - spec.min) / Math.max(0.0001, spec.max - spec.min), 0, 1);
    var needleAngle = -120 + pct * 240;

    var accentCol = 'var(--accent-primary, var(--accent, #FF7B00))';
    var critCol = 'var(--alarm-color, var(--crit, #FF1E00))';
    var textCol = 'var(--text-main, var(--text-primary, #F2F2F0))';

    var thermalAura = meta.id === 'coolantC' ? (options.thermalAura || 'cold') : '';
    wrap.classList.toggle('is-warn', warnFlag);
    wrap.setAttribute('data-thermal', thermalAura);

    var bezel = wrap.querySelector('.e46-dial-bezel');
    if (bezel) {
      bezel.setAttribute('stroke', warnFlag ? critCol : (thermalAura === 'cold' ? '#38BDF8' : (thermalAura === 'ready' ? '#00E676' : 'var(--border-strong, #2A303B)')));
    }

    var critGlow = wrap.querySelector('.dial-backlight-critical');
    if (critGlow) critGlow.setAttribute('opacity', warnFlag ? '0.94' : '0');

    if (meta.id === 'coolantC') {
      var coldGlow = wrap.querySelector('.dial-backlight-cold');
      var readyGlow = wrap.querySelector('.dial-backlight-ready');
      if (coldGlow) coldGlow.setAttribute('opacity', !warnFlag && thermalAura === 'cold' ? '0.95' : '0');
      if (readyGlow) readyGlow.setAttribute('opacity', !warnFlag && thermalAura === 'ready' ? '0.95' : '0');
    }

    var prog = wrap.querySelector('.e46-dial-progress');
    if (prog) {
      var sweepCol = warnFlag ? critCol : (thermalAura === 'cold' ? '#38BDF8' : (thermalAura === 'ready' ? '#00E676' : accentCol));
      prog.setAttribute('d', (dialOpts.showProgress && displayVal !== '--' && pct > 0.005) ? describeDialArc(100, 100, 79, -120, needleAngle) : '');
      prog.setAttribute('stroke', sweepCol);
    }

    var needleGroup = wrap.querySelector('.e46-dial-needle');
    if (needleGroup) {
      needleGroup.style.display = displayVal === '--' ? 'none' : '';
      needleGroup.setAttribute('transform', 'rotate(' + needleAngle.toFixed(1) + ' 100 100)');
      var poly = needleGroup.querySelector('.e46-dial-needle-poly');
      if (poly) poly.setAttribute('fill', warnFlag ? critCol : accentCol);
    }

    var hub = wrap.querySelector('.e46-dial-hub');
    if (hub) hub.setAttribute('stroke', warnFlag ? critCol : accentCol);

    var box = wrap.querySelector('.e46-dial-box');
    if (box) box.setAttribute('stroke', warnFlag ? critCol : 'var(--border-color, #232833)');

    var valEl = wrap.querySelector('.e46-dial-val');
    if (valEl) {
      valEl.textContent = displayVal;
      valEl.setAttribute('fill', warnFlag ? critCol : textCol);
    }

    var pill = wrap.querySelector('.e46-dial-warn-pill');
    if (pill) {
      pill.style.display = warnFlag ? '' : 'none';
      pill.textContent = warnText;
    }

    return true;
  }

  function renderSparklineHTML(meta, displayVal, history, isWarn, opts) {
    var pts = Array.isArray(history) && history.length > 0 ? history : [];
    var w = 220, h = 58, padY = 6;
    var minV = Infinity, maxV = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      var v = Number(pts[i]);
      if (Number.isFinite(v)) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }

    var hasData = pts.length > 0 && Number.isFinite(minV);
    var lo = hasData ? minV : meta.min;
    var hi = hasData ? maxV : meta.max;
    var span = hi - lo;
    if (span < Math.max(0.05, (meta.max - meta.min) * 0.08)) {
      var pad = Math.max(0.05, (meta.max - meta.min) * 0.04);
      lo -= pad;
      hi += pad;
      span = hi - lo;
    }

    var polyPoints = '', lastX = w, lastY = h / 2;
    if (hasData) {
      var coords = [];
      var count = pts.length;
      for (var k = 0; k < count; k++) {
        var x = count === 1 ? w : (k / (count - 1)) * w;
        var norm = clamp((Number(pts[k]) - lo) / span, 0, 1);
        var y = (h - padY) - norm * (h - padY * 2);
        coords.push(x.toFixed(1) + ',' + y.toFixed(1));
        lastX = x;
        lastY = y;
      }
      polyPoints = coords.join(' ');
    }

    var strokeColor = isWarn
      ? 'var(--alarm-color, var(--crit, #ff2a1f))'
      : 'var(--accent-primary, var(--accent, #ff7b00))';
    var peak = opts && opts.peak ? opts.peak : null;
    var minLabel = peak && peak.min !== null ? Number(peak.min).toFixed(meta.decimals) : (hasData ? minV.toFixed(meta.decimals) : '--');
    var maxLabel = peak && peak.max !== null ? Number(peak.max).toFixed(meta.decimals) : (hasData ? maxV.toFixed(meta.decimals) : '--');

    return (
      '<div class="e46-wg e46-wg--sparkline' + (isWarn ? ' is-warn' : '') + '" data-wg-kind="sparkline" data-pid="' + escapeHtml(meta.id) + '">' +
        '<div class="e46-wg-spark-head">' +
          '<div class="e46-wg-readout">' +
            '<span class="e46-wg-val" style="font-variant-numeric:tabular-nums">' + escapeHtml(displayVal) + '</span>' +
            (meta.unit ? '<span class="e46-wg-unit">' + escapeHtml(meta.unit) + '</span>' : '') +
          '</div>' +
          '<div class="e46-wg-minmax" style="font-variant-numeric:tabular-nums">' +
            '<span class="e46-wg-min">MIN ' + escapeHtml(minLabel) + '</span>' +
            '<span class="e46-wg-max">MAX ' + escapeHtml(maxLabel) + '</span>' +
          '</div>' +
        '</div>' +
        '<svg class="e46-wg-spark-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
          '<line x1="0" y1="' + (h / 2) + '" x2="' + w + '" y2="' + (h / 2) + '" stroke="var(--border-color, #23262b)" stroke-width="1" stroke-dasharray="3 3" />' +
          '<polygon class="e46-spark-area" points="' + (polyPoints ? '0,' + h + ' ' + polyPoints + ' ' + w + ',' + h : '') + '" fill="' + strokeColor + '" opacity="' + (polyPoints ? '0.14' : '0') + '" />' +
          '<polyline class="e46-spark-line" points="' + polyPoints + '" fill="none" stroke="' + strokeColor + '" stroke-width="2" stroke-linejoin="miter" />' +
          '<circle class="e46-spark-dot" cx="' + lastX.toFixed(1) + '" cy="' + lastY.toFixed(1) + '" r="3" fill="' + strokeColor + '" opacity="' + (polyPoints ? '1' : '0') + '" />' +
        '</svg>' +
      '</div>'
    );
  }

  function renderWidgetHTML(widget, value, history, isWarn, opts) {
    var w = widget && typeof widget === 'object' ? widget : { pid: 'rpm', style: 'digital' };
    var meta = PID_CATALOG[w.pid] || PID_CATALOG.rpm;

    if (meta.id === 'gForce' && E46.GForce && typeof E46.GForce.renderFrictionCircleSVG === 'function') {
      return E46.GForce.renderFrictionCircleSVG({});
    }

    var style = normalizeStyle(w.style);
    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var pct = displayVal === '--' ? 0 : clamp((numVal - meta.min) / Math.max(0.0001, meta.max - meta.min), 0, 1);
    var warnFlag = computeIsWarn(meta, w, numVal, isWarn, displayVal);
    var warnNum = hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : meta.defaultWarn;
    var warnStr = warnNum.toFixed(meta.decimals);

    if (style === 'bar') return renderBarHTML(meta, displayVal, pct, warnFlag, opts);
    if (style === 'analog') {
      var dialHtml = renderAnalogDialSVG(meta.id, value, warnFlag, {
        compact: true,
        warnThreshold: hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : undefined,
        title: w.title || meta.shortLabel,
        thermalAura: opts && opts.thermalAura
      });
      return '<div class="e46-wg e46-wg--analog' + (warnFlag ? ' is-warn' : '') + '">' + dialHtml + '</div>';
    }
    if (style === 'half-gauge') {
      var halfHtml = renderHalfGaugeSVG(meta.id, value, warnFlag, {
        warnThreshold: hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : undefined,
        title: w.title || meta.shortLabel
      });
      return '<div class="e46-wg e46-wg--half-gauge' + (warnFlag ? ' is-warn' : '') + '">' + halfHtml + '</div>';
    }
    if (style === 'sparkline') {
      var hist = Array.isArray(history) ? history : getSparklineData(meta.id, 15);
      return renderSparklineHTML(meta, displayVal, hist, warnFlag, opts);
    }
    return renderDigitalHTML(meta, w, displayVal, pct, warnStr, warnFlag, opts);
  }

  /**
   * Zero-DOM-thrash in-place patcher for modular widget tile bodies.
   */
  function patchWidgetBodyDOM(bodyEl, widget, value, history, isWarn, opts) {
    if (!bodyEl) return;
    var w = widget && typeof widget === 'object' ? widget : { pid: 'rpm', style: 'digital' };
    var meta = PID_CATALOG[w.pid] || PID_CATALOG.rpm;

    if (meta.id === 'gForce' && E46.GForce && typeof E46.GForce.patchFrictionCircleDOM === 'function') {
      E46.GForce.patchFrictionCircleDOM(bodyEl, {});
      return;
    }

    var style = normalizeStyle(w.style);
    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var pct = displayVal === '--' ? 0 : clamp((numVal - meta.min) / Math.max(0.0001, meta.max - meta.min), 0, 1);
    var warnFlag = computeIsWarn(meta, w, numVal, isWarn, displayVal);
    var warnNum = hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : meta.defaultWarn;
    var warnStr = warnNum.toFixed(meta.decimals);

    if (style === 'analog') {
      var analogWrap = bodyEl.querySelector('.e46-wg--analog');
      if (!analogWrap) {
        bodyEl.innerHTML = renderWidgetHTML(w, value, history, warnFlag, opts);
        return;
      }
      analogWrap.classList.toggle('is-warn', warnFlag);
      patchAnalogDialDOM(analogWrap, meta.id, value, warnFlag, {
        compact: true,
        warnThreshold: hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : undefined,
        title: w.title || meta.shortLabel,
        thermalAura: opts && opts.thermalAura
      });
      return;
    }

    if (style === 'half-gauge') {
      var halfWrap = bodyEl.querySelector('.e46-wg--half-gauge');
      if (!halfWrap) {
        bodyEl.innerHTML = renderWidgetHTML(w, value, history, warnFlag, opts);
        return;
      }
      halfWrap.classList.toggle('is-warn', warnFlag);
      patchHalfGaugeDOM(halfWrap, meta.id, value, warnFlag, {
        warnThreshold: hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : undefined,
        title: w.title || meta.shortLabel
      });
      return;
    }

    var root = bodyEl.querySelector('[data-wg-kind="' + style + '"][data-pid="' + meta.id + '"]');
    if (!root) {
      bodyEl.innerHTML = renderWidgetHTML(w, value, history, warnFlag, opts);
      return;
    }

    root.classList.toggle('is-warn', warnFlag);
    var valEl = root.querySelector('.e46-wg-val');
    if (valEl) valEl.textContent = displayVal;

    var peak = opts && opts.peak ? opts.peak : null;
    if (style === 'digital') {
      var peakText = peak ? formatPeakRange(meta, peak) : '';
      var subRight = root.querySelector('.e46-wg-sub-right');
      if (subRight) subRight.textContent = peakText || ('LIM ' + warnStr);
      var fill = root.querySelector('.e46-wg-fill');
      if (fill) fill.style.width = (pct * 100).toFixed(1) + '%';
    } else if (style === 'bar') {
      var segs = root.querySelectorAll('.e46-wg-seg');
      var lit = displayVal === '--' ? 0 : Math.round(pct * segs.length);
      for (var s = 0; s < segs.length; s++) {
        segs[s].classList.toggle('is-on', s < lit);
      }
      var scaleLeft = root.querySelector('.e46-wg-scale-left');
      if (scaleLeft && peak) {
        var pt = formatPeakRange(meta, peak);
        if (pt) scaleLeft.textContent = pt;
      }
    } else if (style === 'sparkline') {
      var pts = Array.isArray(history) ? history : getSparklineData(meta.id, 15);
      var wSvg = 220, hSvg = 58, padY = 6;
      var minV = Infinity, maxV = -Infinity;
      for (var i = 0; i < pts.length; i++) {
        var v = Number(pts[i]);
        if (Number.isFinite(v)) {
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      }
      var hasData = pts.length > 0 && Number.isFinite(minV);
      var lo = hasData ? minV : meta.min;
      var hi = hasData ? maxV : meta.max;
      var span = hi - lo;
      if (span < Math.max(0.05, (meta.max - meta.min) * 0.08)) {
        var pad = Math.max(0.05, (meta.max - meta.min) * 0.04);
        lo -= pad;
        hi += pad;
        span = hi - lo;
      }
      var polyPoints = '', lastX = wSvg, lastY = hSvg / 2;
      if (hasData) {
        var coords = [];
        for (var k = 0; k < pts.length; k++) {
          var x = pts.length === 1 ? wSvg : (k / (pts.length - 1)) * wSvg;
          var norm = clamp((Number(pts[k]) - lo) / span, 0, 1);
          var y = (hSvg - padY) - norm * (hSvg - padY * 2);
          coords.push(x.toFixed(1) + ',' + y.toFixed(1));
          lastX = x;
          lastY = y;
        }
        polyPoints = coords.join(' ');
      }
      var strokeCol = warnFlag ? 'var(--alarm-color, var(--crit, #ff2a1f))' : 'var(--accent-primary, var(--accent, #ff7b00))';
      var area = root.querySelector('.e46-spark-area');
      var line = root.querySelector('.e46-spark-line');
      var dot = root.querySelector('.e46-spark-dot');
      if (area) {
        area.setAttribute('points', polyPoints ? '0,' + hSvg + ' ' + polyPoints + ' ' + wSvg + ',' + hSvg : '');
        area.setAttribute('fill', strokeCol);
        area.setAttribute('opacity', polyPoints ? '0.14' : '0');
      }
      if (line) {
        line.setAttribute('points', polyPoints);
        line.setAttribute('stroke', strokeCol);
      }
      if (dot) {
        dot.setAttribute('cx', lastX.toFixed(1));
        dot.setAttribute('cy', lastY.toFixed(1));
        dot.setAttribute('fill', strokeCol);
        dot.setAttribute('opacity', polyPoints ? '1' : '0');
      }
      var minEl = root.querySelector('.e46-wg-min');
      var maxEl = root.querySelector('.e46-wg-max');
      if (minEl) minEl.textContent = 'MIN ' + (peak && peak.min !== null ? Number(peak.min).toFixed(meta.decimals) : (hasData ? minV.toFixed(meta.decimals) : '--'));
      if (maxEl) maxEl.textContent = 'MAX ' + (peak && peak.max !== null ? Number(peak.max).toFixed(meta.decimals) : (hasData ? maxV.toFixed(meta.decimals) : '--'));
    }
  }

  E46.Telemetry = {
    PID_CATALOG: PID_CATALOG,
    WIDGET_STYLES: WIDGET_STYLES,
    WIDGET_SIZES: WIDGET_SIZES,
    setVehicleProfile: setVehicleProfile,
    processFrame: processFrame,
    armDragRace: armDragRace,
    resetDragRace: resetDragRace,
    getDragBests: getDragBests,
    clearDragBests: clearDragBests,
    getBlackBoxStats: getBlackBoxStats,
    getBlackBoxHistory: getBlackBoxHistory,
    getSparklineData: getSparklineData,
    exportBlackBoxCSV: exportBlackBoxCSV,
    getPeaks: getPeaks,
    resetPeaks: resetPeaks,
    getWidgets: getWidgets,
    addWidget: addWidget,
    updateWidget: updateWidget,
    removeWidget: removeWidget,
    toggleWidgetSize: toggleWidgetSize,
    moveWidget: moveWidget,
    reorderWidget: reorderWidget,
    resetWidgets: resetWidgets,
    renderWidgetHTML: renderWidgetHTML,
    patchWidgetBodyDOM: patchWidgetBodyDOM,
    renderAnalogDialSVG: renderAnalogDialSVG,
    patchAnalogDialDOM: patchAnalogDialDOM,
    renderHalfGaugeSVG: renderHalfGaugeSVG,
    patchHalfGaugeDOM: patchHalfGaugeDOM
  };
})(typeof window !== 'undefined' ? window : globalThis);
