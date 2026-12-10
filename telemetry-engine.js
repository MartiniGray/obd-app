/**
 * BMW E46 318d M47N Telemetry, Custom Gauges & Performance Engine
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
      max: 120,
      decimals: 0,
      defaultWarn: 95,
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
      defaultWarn: 6,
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
    }
  };

  // BMW E46 318d M47N Getrag 5-speed gear ratios + 2.56 / 3.07 final drive calibration
  // Tire 205/55 R16 -> ~1.985 m rolling circumference -> 119.1 / (gearRatio * finalDrive) km/h per 1000 RPM
  // 2.56 FD + (5.09, 2.80, 1.76, 1.25, 1.00) -> rpm/kmh: [109.4, 60.2, 37.8, 26.9, 21.5]
  // 3.07 FD + (4.23, 2.52, 1.66, 1.22, 1.00) -> rpm/kmh: [109.0, 65.0, 42.8, 31.4, 25.8]
  var GEAR_PROFILES = {
    '2.56': [
      { gear: '1', ratio: 109.4 },
      { gear: '2', ratio: 60.2 },
      { gear: '3', ratio: 37.8 },
      { gear: '4', ratio: 26.9 },
      { gear: '5', ratio: 21.5 }
    ],
    '3.07': [
      { gear: '1', ratio: 109.0 },
      { gear: '2', ratio: 65.0 },
      { gear: '3', ratio: 42.8 },
      { gear: '4', ratio: 31.4 },
      { gear: '5', ratio: 25.8 }
    ]
  };

  var DEFAULT_WIDGETS = {
    cockpit: [
      { id: 'w_cockpit_rpm', pid: 'rpm', style: 'half-gauge', size: '1x1', warnThreshold: 4450, title: 'OTÁČKY' },
      { id: 'w_cockpit_gear', pid: 'gear', style: 'digital', size: '2x2', warnThreshold: 6, title: 'STUPEŇ' },
      { id: 'w_cockpit_coolant', pid: 'coolantC', style: 'sparkline', size: '1x1', warnThreshold: 98, title: 'VODA' },
      { id: 'w_cockpit_boost', pid: 'boostBar', style: 'bar', size: '1x1', warnThreshold: 1.50, title: 'TLAK TURBA' },
      { id: 'w_cockpit_voltage', pid: 'voltageV', style: 'digital', size: '1x1', warnThreshold: 11.8, title: 'BATERIE' }
    ],
    telemetry: [
      { id: 'w_tele_boost', pid: 'boostBar', style: 'sparkline', size: '2x1', warnThreshold: 1.50, title: 'Plnicí tlak 15s' },
      { id: 'w_tele_maf', pid: 'mafGs', style: 'bar', size: '1x1', warnThreshold: 125, title: 'Průtok MAF' },
      { id: 'w_tele_nm', pid: 'nm', style: 'digital', size: '1x1', warnThreshold: 340, title: 'Krouťák' },
      { id: 'w_tele_kw', pid: 'kw', style: 'analog', size: '1x1', warnThreshold: 95, title: 'Výkon' }
    ]
  };

  var BLACKBOX_WINDOW_MS = 60000;
  var SPARKLINE_WINDOW_MS = 15000;
  var QUARTER_MILE_M = 402.336;

  // --- Internal State ---
  var gearState = {
    current: 'N',
    candidate: 'N',
    candidateCount: 0,
    smoothedRatio: null,
    outOfGearSince: null,
    activeProfile: '2.56',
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
    state: 'idle', // 'idle' | 'armed' | 'running' | 'finished'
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

  // --- Utilities ---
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
    } catch (_e) {
      // ignore
    }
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

  function persistDragBests() {
    storageSet(STORAGE_KEYS.DRAG_BESTS, dragBests);
  }

  function getDragBests() {
    return cloneObj(dragBests);
  }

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
    if (rawRatio > 165 || rawRatio < 14) {
      if (gearState.outOfGearSince === null) {
        gearState.outOfGearSince = timestamp;
      }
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

    // Auto-detect 3.07 vs 2.56 final drive if cruising at high speed around ~25.8 rpm/kmh
    if (speed > 105 && gearState.smoothedRatio >= 24.3 && gearState.smoothedRatio <= 27.5 && rpm >= 2600 && rpm <= 3300) {
      gearState.highSpeedLowRatioCount += 1;
      if (gearState.highSpeedLowRatioCount >= 8) {
        gearState.activeProfile = '3.07';
      }
    } else if (speed > 95 && gearState.smoothedRatio < 23.2) {
      gearState.highSpeedLowRatioCount = 0;
      gearState.activeProfile = '2.56';
    }

    var profile = GEAR_PROFILES[gearState.activeProfile];
    var bestGear = 'N';
    var bestRelErr = Infinity;

    for (var i = 0; i < profile.length; i++) {
      var relErr = Math.abs(gearState.smoothedRatio - profile[i].ratio) / profile[i].ratio;
      if (relErr < bestRelErr) {
        bestRelErr = relErr;
        bestGear = profile[i].gear;
      }
    }

    if (bestRelErr > 0.24) {
      return gearState.current;
    }

    // Hysteresis: keep current gear if still comfortably inside its band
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

    // Switch immediately on clear step (>20% error from current) or after 2 confirming frames
    if (gearState.candidateCount >= 2 || bestRelErr < 0.06) {
      gearState.current = bestGear;
      gearState.candidateCount = 0;
    }

    return gearState.current;
  }

  // --- Shift Light ---
  function computeShiftLight(rpm, shiftRpm) {
    var target = clamp(toNum(shiftRpm, 4450), 2500, 5200);
    var startRpm = Math.max(1800, target - 1800);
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
        if (isFlashing) {
          segState = 'red';
        } else if (i < 4) {
          segState = 'green';
        } else if (i < 7) {
          segState = 'amber';
        } else {
          segState = 'red';
        }
      }
      segments.push({
        index: i,
        active: active,
        state: segState
      });
    }

    return {
      segments: segments,
      level: Number(level.toFixed(3)),
      isFlashing: isFlashing
    };
  }

  // --- M47N Power & Fuel Math ---
  function computePowerAndFuel(rpm, speed, boostBar, mafGs, loadEst) {
    if (rpm < 250) {
      return { kw: 0, hp: 0, nm: 0, fuelL100: 0 };
    }

    var idleMaf = Math.max(4, (rpm / 780) * 10.5);
    var maxMafAtRpm = Math.max(20, (rpm / 4000) * 112 * (0.65 + 0.35 * clamp(Math.max(0, boostBar) / 1.2, 0, 1.5)));
    var mafLoad = clamp((mafGs - idleMaf * 0.6) / Math.max(15, maxMafAtRpm - idleMaf * 0.6), 0, 1);
    var boostLoad = clamp((boostBar + 0.05) / 1.25, 0, 1);

    var effLoad;
    if (loadEst !== null && loadEst !== undefined && Number.isFinite(Number(loadEst))) {
      var rawLoad = Number(loadEst);
      var loadNorm = rawLoad > 1 ? rawLoad / 100 : rawLoad;
      effLoad = clamp(0.45 * clamp(loadNorm, 0, 1) + 0.35 * mafLoad + 0.20 * boostLoad, 0, 1);
    } else {
      effLoad = clamp(0.65 * mafLoad + 0.35 * boostLoad, 0, 1);
    }

    // Overrun fuel cut (engine braking)
    if (rpm > 1300 && boostBar <= 0.05 && effLoad < 0.08) {
      return { kw: 0, hp: 0, nm: 0, fuelL100: 0 };
    }

    // Diesel AFR: ~62:1 at idle/light load down to ~19:1 at full load
    var afr = 62 - 42.5 * Math.pow(effLoad, 0.72);
    var fuelGs = Math.max(0.14, mafGs / afr);
    var fuelLph = (fuelGs * 3.6) / 0.835; // Diesel density 0.835 kg/L

    var fuelL100 = speed >= 4 ? clamp((fuelLph / speed) * 100, 0, 25) : 0;

    // Thermal efficiency curve peaking around 2000-3400 RPM
    var rpmNorm = clamp((rpm - 1800) / 2600, -1, 1);
    var thermalEff = 0.415 - 0.045 * Math.pow(rpmNorm, 2);
    var frictionKw = 2.2 + (rpm / 4500) * 9.3;
    var grossKw = fuelGs * 42.8 * thermalEff; // Diesel LHV ~42.8 MJ/kg
    var kw = clamp(Math.round(grossKw - frictionKw), 0, 130);
    var hp = Math.round(kw * 1.35962);
    var nm = rpm > 300 ? clamp(Math.round((kw * 9549) / rpm), 0, 350) : 0;

    return {
      kw: kw,
      hp: hp,
      nm: nm,
      fuelL100: Number(fuelL100.toFixed(1))
    };
  }

  // --- Turbo Lag Measurement ---
  function updateTurboLag(timestamp, rpm, boostBar, mafGs, loadEst) {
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
        if (turboLagState.history.length > 10) {
          turboLagState.history.shift();
        }
        var sum = 0;
        for (var i = 0; i < turboLagState.history.length; i++) {
          sum += turboLagState.history[i];
        }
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
      if (speedKmh <= 1.5) {
        dragState.wasStandstill = true;
      }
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

    // Running state
    var dtMs = dragState.prevTs !== null ? clamp(timestamp - dragState.prevTs, 0, 1000) : 0;
    var dtSec = dtMs / 1000;
    var prevDist = dragState.distanceM;
    var avgSpeedMs = ((dragState.prevSpeedKmh + speedKmh) / 2) / 3.6;
    dragState.distanceM += avgSpeedMs * dtSec;

    var prevElapsedMs = dragState.elapsedMs;
    dragState.elapsedMs = Math.max(0, Math.round(timestamp - dragState.launchStartTs));

    var bestsUpdated = false;

    if (dragState.t0_50 === null && speedKmh >= 50) {
      var frac50 = speedKmh > dragState.prevSpeedKmh
        ? clamp((50 - dragState.prevSpeedKmh) / (speedKmh - dragState.prevSpeedKmh), 0, 1)
        : 1;
      var ms50 = prevElapsedMs + dtMs * frac50;
      dragState.t0_50 = Number((ms50 / 1000).toFixed(2));
      if (maybeUpdateDragBest('t0_50', dragState.t0_50, true)) bestsUpdated = true;
    }

    if (dragState.t0_100 === null && speedKmh >= 100) {
      var frac100 = speedKmh > dragState.prevSpeedKmh
        ? clamp((100 - dragState.prevSpeedKmh) / (speedKmh - dragState.prevSpeedKmh), 0, 1)
        : 1;
      var ms100 = prevElapsedMs + dtMs * frac100;
      dragState.t0_100 = Number((ms100 / 1000).toFixed(2));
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
      if (dragState.stoppedSinceTs === null) {
        dragState.stoppedSinceTs = timestamp;
      } else if (timestamp - dragState.stoppedSinceTs >= 2000) {
        dragState.state = 'finished';
      }
    } else {
      dragState.stoppedSinceTs = null;
    }

    if (bestsUpdated) {
      persistDragBests();
    }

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
      gear: values.gear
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
      return { seconds: 0, samples: 0, maxRpm: 0, maxBoost: 0, maxKw: 0 };
    }
    var maxRpm = 0;
    var maxBoost = -Infinity;
    var maxKw = 0;
    for (var i = 0; i < samples; i++) {
      var s = blackBox[i];
      if (s.rpm > maxRpm) maxRpm = s.rpm;
      if (s.boostBar > maxBoost) maxBoost = s.boostBar;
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
      if (buf[i].t >= cutoff) {
        out.push(buf[i].v);
      }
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
        boostBar: Number(s.boostBar.toFixed(2))
      });
    }
    return out;
  }

  function computeExpectedBoostBar(rpm, mafGs, loadEst) {
    if (rpm < 700) return 0;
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
    if (peaks[key].min === null || rounded < peaks[key].min) {
      peaks[key].min = rounded;
    }
    if (peaks[key].max === null || rounded > peaks[key].max) {
      peaks[key].max = rounded;
    }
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

  function getPeaks() {
    return cloneObj(peaks);
  }

  function resetPeaks() {
    peaks = createEmptyPeaks();
    return getPeaks();
  }

  function exportBlackBoxCSV() {
    var header = 'timestamp,rpm,speed_kmh,boost_bar,coolant_c,maf_gs,voltage_v,power_kw,torque_nm,gear\n';
    var rows = [];
    for (var i = 0; i < blackBox.length; i++) {
      var s = blackBox[i];
      var iso = new Date(s.timestamp).toISOString();
      rows.push([
        iso,
        Math.round(s.rpm),
        Math.round(s.speed),
        Number(s.boostBar).toFixed(2),
        Number(s.coolantC).toFixed(1),
        Number(s.mafGs).toFixed(1),
        Number(s.voltageV).toFixed(2),
        Math.round(s.kw),
        Math.round(s.nm),
        s.gear
      ].join(','));
    }
    var csv = header + rows.join('\n') + (rows.length ? '\n' : '');

    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      var stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
      a.href = url;
      a.download = 'e46-m47n-blackbox-' + stamp + '.csv';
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
    var rpm = clamp(toNum(src.rpm, 0), 0, 6500);
    var speed = clamp(toNum(src.speed, 0), 0, 280);
    var mapKpa = src.mapKpa !== undefined && src.mapKpa !== null && Number.isFinite(Number(src.mapKpa))
      ? Number(src.mapKpa)
      : null;
    var boostBar = src.boostBar !== undefined && src.boostBar !== null && Number.isFinite(Number(src.boostBar))
      ? clamp(Number(src.boostBar), -0.5, 2.5)
      : (mapKpa !== null ? clamp((mapKpa - 101.325) / 100, -0.5, 2.5) : 0);
    if (mapKpa === null) {
      mapKpa = Number((101.325 + boostBar * 100).toFixed(1));
    }
    var coolantC = clamp(toNum(src.coolantC, 20), -40, 150);
    var mafGs = clamp(toNum(src.mafGs, 0), 0, 250);
    var voltageV = clamp(toNum(src.voltageV, 12.6), 0, 20);
    var loadEst = src.loadEst !== undefined && src.loadEst !== null && Number.isFinite(Number(src.loadEst))
      ? Number(src.loadEst)
      : null;

    var gear = computeGear(rpm, speed, timestamp);
    var shiftLight = computeShiftLight(rpm, lim.shiftRpm);
    var power = computePowerAndFuel(rpm, speed, boostBar, mafGs, loadEst);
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
      targetBoostBar: targetBoostBar
    };
    recordBuffers(timestamp, bufferValues);
    updatePeaks(bufferValues);

    var out = {};
    var keys = Object.keys(src);
    for (var i = 0; i < keys.length; i++) {
      out[keys[i]] = src[keys[i]];
    }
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
    out.shiftLight = shiftLight;
    out.power = power;
    out.turboLag = turboLag;
    out.drag = drag;
    return out;
  }

  // --- Custom Widgets CRUD ---
  function validScreen(screen) {
    return screen === 'telemetry' ? 'telemetry' : 'cockpit';
  }

  function hasFiniteThreshold(val) {
    return val !== null && val !== undefined && val !== '' && Number.isFinite(Number(val));
  }

  function normalizeStyle(rawStyle) {
    if (rawStyle === 'arc') return 'analog';
    return WIDGET_STYLES.indexOf(rawStyle) !== -1 ? rawStyle : 'digital';
  }

  function normalizeSize(rawSize) {
    return WIDGET_SIZES.indexOf(rawSize) !== -1 ? rawSize : '1x1';
  }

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
    if (usedIds && usedIds[id]) {
      id = id + '_' + (fallbackIndex || 0);
    }
    if (usedIds) {
      usedIds[id] = true;
    }
    return {
      id: id,
      pid: pid,
      style: style,
      size: size,
      warnThreshold: warn,
      title: title
    };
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

  function saveWidgetStore() {
    storageSet(STORAGE_KEYS.WIDGETS, widgetStore);
  }

  function getWidgets(screen) {
    return cloneObj(widgetStore[validScreen(screen)]);
  }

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
        if (hasFiniteThreshold(p.warnThreshold)) {
          list[i].warnThreshold = Number(p.warnThreshold);
        }
        if (typeof p.title === 'string' && p.title.trim()) {
          list[i].title = p.title.trim().slice(0, 32);
        }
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
      if (list[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return getWidgets(scr);
    var step = delta < 0 ? -1 : 1;
    var target = idx + step;
    if (target < 0 || target >= list.length) return getWidgets(scr);
    var item = list.splice(idx, 1)[0];
    list.splice(target, 0, item);
    saveWidgetStore();
    return getWidgets(scr);
  }

  function reorderWidget(screen, fromId, toId) {
    var scr = validScreen(screen);
    var list = widgetStore[scr];
    var fromIdx = -1;
    var toIdx = -1;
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

  // --- Widget Rendering (Crisp Automotive HTML/SVG, zero AI-slop) ---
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
    if (meta.id === 'gear') {
      return value === 'N' ? 0 : toNum(value, 0);
    }
    return toNum(value, meta.min);
  }

  function computeIsWarn(meta, widget, numVal, explicitWarn, displayVal) {
    if (typeof explicitWarn === 'boolean') return explicitWarn;
    if (displayVal === '--') return false;
    var thr = widget && hasFiniteThreshold(widget.warnThreshold)
      ? Number(widget.warnThreshold)
      : meta.defaultWarn;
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

  function renderDigitalHTML(meta, widget, displayVal, pct, warnStr, isWarn, opts) {
    var peakText = opts && opts.peak ? formatPeakRange(meta, opts.peak) : '';
    var isHero = widget && widget.size === '2x2';
    var rightSub = peakText || ('LIM ' + warnStr);
    return (
      '<div class="e46-wg e46-wg--digital' + (isHero ? ' e46-wg--2x2' : '') + (isWarn ? ' is-warn' : '') + '">' +
        '<div class="e46-wg-readout">' +
          '<span class="e46-wg-val" style="font-variant-numeric:tabular-nums">' + escapeHtml(displayVal) + '</span>' +
          (meta.unit ? '<span class="e46-wg-unit">' + escapeHtml(meta.unit) + '</span>' : '') +
        '</div>' +
        '<div class="e46-wg-sub" style="font-variant-numeric:tabular-nums">' +
          '<span>' + escapeHtml(meta.shortLabel) + '</span>' +
          '<span>' + escapeHtml(rightSub) + '</span>' +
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
      '<div class="e46-wg e46-wg--bar' + (isWarn ? ' is-warn' : '') + '">' +
        '<div class="e46-wg-readout">' +
          '<span class="e46-wg-val" style="font-variant-numeric:tabular-nums">' + escapeHtml(displayVal) + '</span>' +
          (meta.unit ? '<span class="e46-wg-unit">' + escapeHtml(meta.unit) + '</span>' : '') +
        '</div>' +
        '<div class="e46-wg-segs" role="meter" aria-valuenow="' + escapeHtml(displayVal) + '" aria-valuemin="' + meta.min + '" aria-valuemax="' + meta.max + '">' +
          segHtml +
        '</div>' +
        '<div class="e46-wg-scale" style="font-variant-numeric:tabular-nums">' +
          (peakText
            ? '<span>' + escapeHtml(peakText) + '</span><span></span>'
            : '<span>' + meta.min + '</span><span>' + meta.max + (meta.unit ? ' ' + escapeHtml(meta.unit) : '') + '</span>') +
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
      max: 120,
      minorStep: 5,
      majorStep: 20,
      tickDecimals: 0,
      orangeZoneStart: 85,
      redline: 95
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
    }
  };

  var dialUidCounter = 0;

  function polarToCartesian(cx, cy, r, angleDeg) {
    var rad = ((angleDeg - 90) * Math.PI) / 180.0;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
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
    var bezelCol = isWarn ? critCol : 'var(--border-strong, #2A303B)';
    var boxStroke = isWarn ? critCol : 'var(--border-color, #232833)';

    var pct = displayVal === '--'
      ? 0
      : clamp((numVal - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1);
    var needleAngle = startAngle + pct * 240;

    var arcsHtml = '';
    arcsHtml += '<path d="' + describeDialArc(100, 100, 79, startAngle, endAngle) + '" fill="none" stroke="var(--border-color, #232833)" stroke-width="3.5" stroke-opacity="0.55" />';

    if (options.showProgress !== false && displayVal !== '--' && pct > 0.005) {
      var sweepCol = isWarn ? critCol : accentCol;
      arcsHtml += '<path d="' + describeDialArc(100, 100, 79, startAngle, needleAngle) + '" fill="none" stroke="' + sweepCol + '" stroke-width="4.5" stroke-opacity="0.72" />';
    }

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
        var dispTick = spec.tickDecimals > 0
          ? scaled.toFixed(spec.tickDecimals)
          : String(Math.round(scaled));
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
        '</defs>' +
        '<circle cx="100" cy="100" r="95" fill="' + dialBg + '" stroke="' + bezelCol + '" stroke-width="4.5" />' +
        '<circle class="dial-backlight-normal" cx="100" cy="100" r="91" fill="url(#' + normGradId + ')" />' +
        '<circle class="dial-backlight-critical" cx="100" cy="100" r="91" fill="url(#' + warnGradId + ')" opacity="' + (isWarn ? '0.94' : '0') + '" />' +
        arcsHtml +
        ticksHtml +
        (displayVal !== '--'
          ? '<g class="gauge-needle-group" transform="rotate(' + needleAngle.toFixed(1) + ' 100 100)">' +
              '<polygon points="97.8,107 102.2,107 100.8,24 99.2,24" fill="' + needleCol + '" />' +
            '</g>'
          : '') +
        '<circle cx="100" cy="100" r="7.5" fill="' + surfaceBg + '" stroke="' + needleCol + '" stroke-width="2.4" />' +
        '<g class="gauge-foreground">' +
          '<text x="100" y="122" fill="' + mutedCol + '" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="8.6" font-weight="800" letter-spacing="0.06em" text-anchor="middle">' + escapeHtml(rawTitle.toUpperCase()) + '</text>' +
          '<rect x="55" y="129" width="90" height="35" rx="6" fill="' + surfaceBg + '" stroke="' + boxStroke + '" stroke-width="1.3" />' +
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
    var warnCfg = hasFiniteThreshold(options.warnThreshold)
      ? { warnThreshold: Number(options.warnThreshold) }
      : null;
    var warnFlag = computeIsWarn(meta, warnCfg, numVal, isWarn, displayVal);

    var minVal = hasFiniteThreshold(options.min) ? Number(options.min) : spec.min;
    var maxVal = hasFiniteThreshold(options.max) ? Number(options.max) : spec.max;
    var cx = 100;
    var cy = 96;
    var r = 74;
    var startAngle = -90;
    var endAngle = 90;
    var uid = 'e46h_' + (++dialUidCounter);
    var warnGradId = 'e46HalfWarn_' + uid;

    var pct = displayVal === '--'
      ? 0
      : clamp((numVal - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1);
    var needleAngle = startAngle + pct * 180;

    var accentCol = 'var(--accent-primary, var(--accent, #FF7B00))';
    var critCol = 'var(--alarm-color, var(--crit, #FF1E00))';
    var textCol = 'var(--text-main, var(--text-primary, #F2F2F0))';
    var mutedCol = 'var(--text-muted, #8E95A4)';
    var trackCol = 'var(--border-color, #252A34)';
    var activeCol = warnFlag ? critCol : accentCol;

    var warnThr = hasFiniteThreshold(options.warnThreshold)
      ? Number(options.warnThreshold)
      : (meta.warnDirection === 'low' ? spec.lowRedline : spec.redline);
    var warnArcHtml = '';
    if (typeof warnThr === 'number') {
      var wPct = clamp((warnThr - minVal) / Math.max(0.0001, maxVal - minVal), 0, 1);
      var wAngle = startAngle + wPct * 180;
      if (meta.warnDirection === 'low') {
        if (wAngle > startAngle + 1) {
          warnArcHtml = '<path d="' + describeDialArc(cx, cy, r + 9, startAngle, wAngle) + '" fill="none" stroke="' + critCol + '" stroke-width="3" stroke-opacity="0.88" />';
        }
      } else if (wAngle < endAngle - 1) {
        warnArcHtml = '<path d="' + describeDialArc(cx, cy, r + 9, wAngle, endAngle) + '" fill="none" stroke="' + critCol + '" stroke-width="3" stroke-opacity="0.88" />';
      }
    }

    var ticksHtml = '';
    for (var i = 0; i <= 8; i++) {
      var a = startAngle + (i / 8) * 180;
      var p1 = polarToCartesian(cx, cy, r + 5, a);
      var p2 = polarToCartesian(cx, cy, r + (i % 2 === 0 ? 11 : 8), a);
      ticksHtml += '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) + '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '" stroke="' + mutedCol + '" stroke-width="' + (i % 2 === 0 ? '1.8' : '1.0') + '" stroke-opacity="0.7" />';
    }

    var unitLabel = spec.unit || meta.unit || meta.shortLabel || '';
    var showValue = options.showValue !== false;
    var valueFontSize = displayVal.length >= 5 ? 24 : 28;

    return (
      '<div class="e46-half-wrap' + (warnFlag ? ' is-warn' : '') + '" data-pid="' + escapeHtml(meta.id) + '">' +
        '<svg class="e46-half-svg" viewBox="0 0 200 120" role="img" aria-label="' + escapeHtml((options.title || meta.shortLabel) + ' ' + displayVal + ' ' + unitLabel) + '">' +
          '<defs>' +
            '<radialGradient id="' + warnGradId + '" cx="50%" cy="85%" r="75%">' +
              '<stop offset="0%" stop-color="#D90404" stop-opacity="0.68" />' +
              '<stop offset="100%" stop-color="#4A0000" stop-opacity="0" />' +
            '</radialGradient>' +
          '</defs>' +
          '<path class="dial-backlight-critical" d="M 26 96 A 74 74 0 0 1 174 96 Z" fill="url(#' + warnGradId + ')" opacity="' + (warnFlag ? '0.88' : '0') + '" />' +
          '<path d="' + describeDialArc(cx, cy, r, startAngle, endAngle) + '" fill="none" stroke="' + trackCol + '" stroke-width="10" stroke-linecap="butt" />' +
          (displayVal !== '--' && pct > 0.005
            ? '<path d="' + describeDialArc(cx, cy, r, startAngle, needleAngle) + '" fill="none" stroke="' + activeCol + '" stroke-width="10" stroke-linecap="butt" />'
            : '') +
          warnArcHtml +
          ticksHtml +
          (displayVal !== '--'
            ? '<g class="e46-half-needle" transform="rotate(' + needleAngle.toFixed(1) + ' ' + cx + ' ' + cy + ')">' +
                '<polygon points="98.1,52 101.9,52 100.7,14 99.3,14" fill="' + (warnFlag ? critCol : textCol) + '" />' +
              '</g>'
            : '') +
          (showValue
            ? '<text class="e46-half-val" x="100" y="90" fill="' + (warnFlag ? critCol : textCol) + '" font-family="JetBrains Mono, ui-monospace, monospace" font-size="' + valueFontSize + '" font-weight="800" style="font-variant-numeric:tabular-nums" text-anchor="middle">' + escapeHtml(displayVal) + '</text>' +
              '<text class="e46-half-unit" x="100" y="109" fill="' + mutedCol + '" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="10.5" font-weight="700" letter-spacing="0.08em" text-anchor="middle">' + escapeHtml(unitLabel.toUpperCase()) + '</text>'
            : '') +
        '</svg>' +
      '</div>'
    );
  }

  function renderAnalogDialSVG(pid, value, isWarn, opts) {
    var meta = PID_CATALOG[pid] || PID_CATALOG.rpm;
    var spec = DIAL_SPECS[meta.id] || DIAL_SPECS.rpm;
    var options = opts && typeof opts === 'object' ? opts : {};
    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var warnCfg = hasFiniteThreshold(options.warnThreshold)
      ? { warnThreshold: Number(options.warnThreshold) }
      : null;
    var warnFlag = computeIsWarn(meta, warnCfg, numVal, isWarn, displayVal);
    var warnText = typeof options.warnText === 'string' && options.warnText.trim()
      ? options.warnText.trim()
      : (meta.warnDirection === 'low' ? 'NÍZKÁ HODNOTA' : 'LIMIT PŘEKROČEN');

    var svg = buildRoundDialSVG(meta, spec, displayVal, numVal, warnFlag, {
      compact: Boolean(options.compact),
      showProgress: options.showProgress !== false,
      warnThreshold: options.warnThreshold,
      title: options.title || options.label
    });

    return (
      '<div class="e46-dial-wrap' + (warnFlag ? ' is-warn' : '') + '" data-pid="' + escapeHtml(meta.id) + '">' +
        svg +
        '<span class="e46-dial-warn-pill warning-pill"' + (warnFlag ? '' : ' style="display:none"') + '>' + escapeHtml(warnText) + '</span>' +
      '</div>'
    );
  }

  function renderSparklineHTML(meta, displayVal, history, isWarn, opts) {
    var pts = Array.isArray(history) && history.length > 0 ? history : [];
    var w = 220;
    var h = 58;
    var padY = 6;

    var minV = Infinity;
    var maxV = -Infinity;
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

    var polyPoints = '';
    var lastX = w;
    var lastY = h / 2;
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
      '<div class="e46-wg e46-wg--sparkline' + (isWarn ? ' is-warn' : '') + '">' +
        '<div class="e46-wg-spark-head">' +
          '<div class="e46-wg-readout">' +
            '<span class="e46-wg-val" style="font-variant-numeric:tabular-nums">' + escapeHtml(displayVal) + '</span>' +
            (meta.unit ? '<span class="e46-wg-unit">' + escapeHtml(meta.unit) + '</span>' : '') +
          '</div>' +
          '<div class="e46-wg-minmax" style="font-variant-numeric:tabular-nums">' +
            '<span>MIN ' + escapeHtml(minLabel) + '</span>' +
            '<span>MAX ' + escapeHtml(maxLabel) + '</span>' +
          '</div>' +
        '</div>' +
        '<svg class="e46-wg-spark-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
          '<line x1="0" y1="' + (h / 2) + '" x2="' + w + '" y2="' + (h / 2) + '" stroke="var(--border-color, #23262b)" stroke-width="1" stroke-dasharray="3 3" />' +
          (polyPoints
            ? '<polygon points="0,' + h + ' ' + polyPoints + ' ' + w + ',' + h + '" fill="' + strokeColor + '" opacity="0.14" />' +
              '<polyline points="' + polyPoints + '" fill="none" stroke="' + strokeColor + '" stroke-width="2" stroke-linejoin="miter" />' +
              '<circle cx="' + lastX.toFixed(1) + '" cy="' + lastY.toFixed(1) + '" r="3" fill="' + strokeColor + '" />'
            : '<text x="' + (w / 2) + '" y="' + (h / 2 + 4) + '" text-anchor="middle" fill="var(--text-muted, #8e959e)" font-size="10">ČEKÁNÍ NA DATA</text>') +
        '</svg>' +
      '</div>'
    );
  }

  function renderWidgetHTML(widget, value, history, isWarn, opts) {
    var w = widget && typeof widget === 'object' ? widget : { pid: 'rpm', style: 'digital' };
    var meta = PID_CATALOG[w.pid] || PID_CATALOG.rpm;
    var style = normalizeStyle(w.style);
    var displayVal = formatPidValue(meta, value);
    var numVal = toNumericPidValue(meta, value);
    var pct = displayVal === '--' ? 0 : clamp((numVal - meta.min) / Math.max(0.0001, meta.max - meta.min), 0, 1);
    var warnFlag = computeIsWarn(meta, w, numVal, isWarn, displayVal);
    var warnNum = hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : meta.defaultWarn;
    var warnStr = warnNum.toFixed(meta.decimals);

    if (style === 'bar') {
      return renderBarHTML(meta, displayVal, pct, warnFlag, opts);
    }
    if (style === 'analog') {
      var dialHtml = renderAnalogDialSVG(meta.id, value, warnFlag, {
        compact: true,
        warnThreshold: hasFiniteThreshold(w.warnThreshold) ? Number(w.warnThreshold) : undefined,
        title: w.title || meta.shortLabel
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

  E46.Telemetry = {
    PID_CATALOG: PID_CATALOG,
    WIDGET_STYLES: WIDGET_STYLES,
    WIDGET_SIZES: WIDGET_SIZES,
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
    renderAnalogDialSVG: renderAnalogDialSVG,
    renderHalfGaugeSVG: renderHalfGaugeSVG
  };
})(typeof window !== 'undefined' ? window : globalThis);
