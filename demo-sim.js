/**
 * Isolated Demo & Test Bench Simulator (Multi-Car: BMW E46 Turbo Diesel <-> Suzuki Jimny N/A Gasoline)
 * Includes thermal readiness demo (< 75°C blue -> >= 75°C green -> >= 98°C red), G-force simulation,
 * and 1-click realistic Touge mountain pass trip generator for thesis defense.
 * Can be cleanly detached without breaking live OBD BLE operation.
 * Exports: window.E46.DemoSim
 */
(function (global) {
  'use strict';

  var E46 = (global.E46 = global.E46 || {});
  var ATMOSPHERIC_KPA = 101.325;

  var demoTimer = null;
  var demoTickLastMs = 0;
  var demoPhaseSec = 0;
  var demoControlMode = 'auto'; // 'auto' | 'manual'
  var demoDtcs = [];
  var demoFaults = { boostLeak: false };
  var lastAutoBovTriggerMs = 0;

  var demoData = {
    rpm: 820,
    speed: 0,
    boostBar: 0.02,
    mapKpa: 103.3,
    coolantC: 79,
    mafGs: 12.2,
    voltageV: 14.1,
    loadEst: 20
  };

  var manualValues = {
    rpm: 1800,
    speed: 62,
    boostBar: 0.55,
    coolantC: 79,
    mafGs: 36,
    voltageV: 14.1
  };

  var launchState = {
    active: false,
    elapsedSec: 0,
    distanceM: 0,
    gearIndex: 0,
    speedKmh: 0,
    rpm: 950,
    shiftCutRemainingSec: 0,
    lastGearShifted: -1
  };

  var testOverrides = {
    shiftUntilMs: 0,
    bovUntilMs: 0,
    tempMode: 'normal', // 'normal' | 'cold' | 'overheat'
    coldRpmUntilMs: 0
  };

  function clamp(v, min, max) {
    return !Number.isFinite(v) ? min : Math.min(max, Math.max(min, v));
  }

  function roundTo(v, decimals) {
    var f = Math.pow(10, decimals);
    return Math.round(v * f) / f;
  }

  function getActiveVeh() {
    if (E46.Garage && typeof E46.Garage.getActiveVehicle === 'function') {
      return E46.Garage.getActiveVehicle();
    }
    return {
      id: 'preset_bmw_e46',
      fuelType: 'diesel',
      hasTurbo: true,
      displacementL: 2.0,
      rpmMax: 5200,
      shiftRpm: 4450,
      gearRatios: [5.09, 2.80, 1.76, 1.25, 1.00],
      finalDrive: 2.56,
      tireCircM: 1.985
    };
  }

  function rpmFromGearSpeed(speedKmh, gearIdx, veh) {
    var ratios = veh.gearRatios || [5.09, 2.80, 1.76, 1.25, 1.00];
    var ratio = ratios[clamp(gearIdx, 0, ratios.length - 1)];
    return (speedKmh * ratio * (veh.finalDrive || 2.56)) / ((veh.tireCircM || 1.985) * 0.06);
  }

  function computeLoadEstimate(rpm, mafGs, boostBar, mapKpa, veh) {
    if (!veh.hasTurbo && veh.fuelType === 'gasoline') {
      return roundTo(clamp(((mapKpa - 25) / 76) * 90, 8, 98), 1);
    }
    var mafComp = clamp((mafGs / 115) * 68, 0, 75);
    var boostComp = clamp((Math.max(0, boostBar) / 1.35) * 28, 0, 32);
    var rpmBonus = rpm > 1200 ? clamp(((rpm - 1200) / 3200) * 10, 0, 10) : 0;
    return roundTo(clamp(mafComp + boostComp + rpmBonus, 0, 100), 1);
  }

  function stepLaunchPhysics(dtSec, veh) {
    launchState.elapsedSec += dtSec;

    if (launchState.elapsedSec < 0.35) {
      launchState.speedKmh = 0;
      launchState.distanceM = 0;
      launchState.rpm = 1050 + (launchState.elapsedSec / 0.35) * 550;
      demoData.speed = 0;
      demoData.rpm = Math.round(launchState.rpm);
      demoData.boostBar = veh.hasTurbo ? roundTo(0.08 + (launchState.elapsedSec / 0.35) * 0.14, 3) : -0.25;
      demoData.mafGs = veh.fuelType === 'gasoline' ? 0 : roundTo(18 + (launchState.elapsedSec / 0.35) * 14, 1);
      demoData.loadEst = 45;
      if (E46.GForce) E46.GForce.setDemoGForce(0, 0.12);
      return;
    }

    if (launchState.shiftCutRemainingSec > 0) {
      launchState.shiftCutRemainingSec = Math.max(0, launchState.shiftCutRemainingSec - dtSec);
      launchState.distanceM += (launchState.speedKmh / 3.6) * dtSec;
      var targetRpm = Math.max(1900, rpmFromGearSpeed(launchState.speedKmh, launchState.gearIndex, veh));
      launchState.rpm += (targetRpm - launchState.rpm) * Math.min(1, dtSec * 18);
      demoData.speed = roundTo(launchState.speedKmh, 1);
      demoData.rpm = Math.round(launchState.rpm);
      demoData.boostBar = veh.hasTurbo ? roundTo(Math.max(0.08, demoData.boostBar * 0.55), 3) : -0.68;
      demoData.mafGs = veh.fuelType === 'gasoline' ? 0 : 26;
      demoData.loadEst = 22;
      if (E46.GForce) E46.GForce.setDemoGForce(0.02, -0.05);
      return;
    }

    var g = launchState.gearIndex;
    var shiftRpmTarget = veh.shiftRpm || (veh.fuelType === 'gasoline' ? 6100 : 4480);
    var accelByGear = veh.hasTurbo ? [6.4, 4.3, 3.0, 2.1, 1.4] : [4.6, 3.1, 2.1, 1.4, 0.9];
    var accelMs2 = accelByGear[Math.min(g, accelByGear.length - 1)];

    var prevSpeedMs = launchState.speedKmh / 3.6;
    var nextSpeedMs = Math.min(172 / 3.6, prevSpeedMs + accelMs2 * dtSec);
    launchState.speedKmh = nextSpeedMs * 3.6;
    launchState.distanceM += ((prevSpeedMs + nextSpeedMs) / 2) * dtSec;
    launchState.rpm = Math.max(1350, rpmFromGearSpeed(launchState.speedKmh, g, veh));

    if (veh.hasTurbo) {
      var targetBoost = demoFaults.boostLeak ? 0.44 : clamp(((launchState.rpm - 1250) / 1450) * 1.28, 0.12, 1.32);
      demoData.boostBar = roundTo(demoData.boostBar + (targetBoost - demoData.boostBar) * Math.min(1, dtSec * 8.5), 3);
      demoData.mafGs = roundTo(clamp(16 + (launchState.rpm / 4500) * 68 + demoData.boostBar * 24, 10, 138), 1);
    } else {
      demoData.boostBar = roundTo(-0.08 - (1 - clamp(launchState.rpm / shiftRpmTarget, 0.2, 1)) * 0.15, 3);
      demoData.mafGs = 0;
    }

    demoData.speed = roundTo(launchState.speedKmh, 1);
    demoData.rpm = Math.round(launchState.rpm);
    demoData.loadEst = 92;

    if (E46.GForce) {
      E46.GForce.setDemoGForce(Math.sin(launchState.elapsedSec * 2.1) * 0.04, clamp(accelMs2 / 9.81, 0.08, 0.72));
    }

    if (launchState.rpm >= shiftRpmTarget && launchState.gearIndex < 4) {
      if (launchState.lastGearShifted !== launchState.gearIndex) {
        launchState.lastGearShifted = launchState.gearIndex;
        if (E46.Audio) {
          E46.Audio.playShiftBeep();
          if (veh.hasTurbo && E46.Audio.isAutoBovEnabled()) {
            setTimeout(function () { E46.Audio.playBlowOff(); }, 85);
          }
        }
      }
      launchState.gearIndex += 1;
      launchState.shiftCutRemainingSec = 0.22;
    }

    if (launchState.distanceM >= 435 || launchState.elapsedSec >= 22.0) {
      launchState.active = false;
    }
  }

  function stepAutoCruisePhysics(dtSec, veh) {
    demoPhaseSec += dtSec;
    var wave = 0.5 + 0.5 * Math.sin(demoPhaseSec * 0.42 - Math.PI / 2);
    var speedTarget = 48 + wave * 48;
    var gearIdx = speedTarget < 68 ? 2 : 3;
    var rpmTarget = clamp(rpmFromGearSpeed(speedTarget, gearIdx, veh), 1550, (veh.shiftRpm || 4450) - 400);

    var prevBoost = demoData.boostBar;
    var boostTarget;
    if (veh.hasTurbo) {
      boostTarget = demoFaults.boostLeak ? 0.45 : roundTo(clamp(0.18 + wave * 0.92, 0.1, 1.18), 3);
    } else {
      // N/A vacuum (-0.65 to -0.05 bar relative, i.e., 36..96 kPa MAP)
      boostTarget = roundTo(clamp(-0.62 + wave * 0.56, -0.72, -0.04), 3);
    }

    demoData.speed = roundTo(demoData.speed + (speedTarget - demoData.speed) * Math.min(1, dtSec * 3.5), 1);
    demoData.rpm = Math.round(demoData.rpm + (rpmTarget - demoData.rpm) * Math.min(1, dtSec * 4.5));
    demoData.boostBar = roundTo(demoData.boostBar + (boostTarget - demoData.boostBar) * Math.min(1, dtSec * 4.0), 3);
    demoData.mafGs = veh.hasTurbo
      ? roundTo(clamp(14 + (demoData.rpm / 4500) * 56 + demoData.boostBar * 22, 10, 128), 1)
      : 0;
    demoData.loadEst = roundTo(clamp(28 + wave * 54, 15, 92), 1);

    // Subtle Touge cornering + accel/braking G simulation
    if (E46.GForce) {
      var latG = Math.sin(demoPhaseSec * 0.65) * 0.52;
      var lonG = Math.cos(demoPhaseSec * 0.42 - Math.PI / 2) * 0.34;
      E46.GForce.setDemoGForce(latG, lonG);
    }

    if (veh.hasTurbo && E46.Audio && E46.Audio.isAutoBovEnabled() && prevBoost > 0.95 && prevBoost - demoData.boostBar > 0.35) {
      var now = Date.now();
      if (now - lastAutoBovTriggerMs > 4000) {
        lastAutoBovTriggerMs = now;
        E46.Audio.playBlowOff();
      }
    }
  }

  function stepTick() {
    if (!E46.Core || !E46.Core.isRunning() || !E46.Core.isDemoMode()) return;
    var veh = getActiveVeh();
    var nowMs = Date.now();
    var dtSec = demoTickLastMs > 0 ? clamp((nowMs - demoTickLastMs) / 1000, 0.02, 0.25) : 0.1;
    demoTickLastMs = nowMs;

    if (demoControlMode === 'manual') {
      demoData.rpm = Math.round(clamp(manualValues.rpm, 0, veh.rpmMax || 8000));
      demoData.speed = roundTo(clamp(manualValues.speed, 0, 240), 1);
      demoData.boostBar = veh.hasTurbo ? roundTo(clamp(manualValues.boostBar, -0.3, 2.0), 3) : -0.28;
      demoData.coolantC = roundTo(clamp(manualValues.coolantC, -20, 130), 1);
      demoData.mafGs = veh.hasTurbo ? roundTo(clamp(manualValues.mafGs, 0, 160), 1) : 0;
      demoData.voltageV = roundTo(clamp(manualValues.voltageV, 9, 16.5), 2);
      var mMap = roundTo(ATMOSPHERIC_KPA + demoData.boostBar * 100, 1);
      demoData.loadEst = computeLoadEstimate(demoData.rpm, demoData.mafGs, demoData.boostBar, mMap, veh);
    } else if (launchState.active) {
      stepLaunchPhysics(dtSec, veh);
    } else {
      stepAutoCruisePhysics(dtSec, veh);
    }

    if (veh.hasTurbo && demoFaults.boostLeak && !launchState.active && demoControlMode !== 'manual') {
      demoData.rpm = Math.max(demoData.rpm, 2850);
      demoData.speed = Math.max(demoData.speed, 76);
      demoData.mafGs = Math.max(demoData.mafGs, 74);
      demoData.boostBar = 0.45;
      demoData.loadEst = 84;
    }

    if (nowMs < testOverrides.coldRpmUntilMs && testOverrides.tempMode === 'cold') {
      demoData.rpm = 2900;
      demoData.coolantC = 52;
    } else if (testOverrides.tempMode === 'cold') {
      demoData.coolantC = 58;
    } else if (testOverrides.tempMode === 'overheat') {
      demoData.coolantC = 102;
    } else if (demoControlMode !== 'manual') {
      demoData.coolantC = 79;
    }

    if (nowMs < testOverrides.shiftUntilMs) {
      demoData.rpm = (veh.shiftRpm || 4450) + 120;
      if (veh.hasTurbo && !demoFaults.boostLeak) demoData.boostBar = 1.28;
      if (veh.hasTurbo) demoData.mafGs = 112;
      demoData.loadEst = 94;
    }

    if (veh.hasTurbo && nowMs < testOverrides.bovUntilMs) {
      demoData.boostBar = 0.04;
    }

    demoData.mapKpa = roundTo(ATMOSPHERIC_KPA + demoData.boostBar * 100, 1);
    demoData.voltageV = demoControlMode === 'manual' ? demoData.voltageV : 14.1;

    E46.Core.emitExternalFrame({
      timestamp: nowMs,
      rpm: demoData.rpm,
      speed: demoData.speed,
      boostBar: demoData.boostBar,
      mapKpa: demoData.mapKpa,
      coolantC: demoData.coolantC,
      mafGs: demoData.mafGs,
      voltageV: demoData.voltageV,
      loadEst: demoData.loadEst,
      source: 'demo',
      demoFaults: { boostLeak: veh.hasTurbo && demoFaults.boostLeak }
    });
  }

  function start() {
    if (demoTimer) return;
    demoTickLastMs = Date.now();
    demoTimer = setInterval(stepTick, 100);
    stepTick();
  }

  function stop() {
    if (demoTimer) {
      clearInterval(demoTimer);
      demoTimer = null;
    }
    demoTickLastMs = 0;
  }

  function setControlMode(mode) {
    demoControlMode = mode === 'manual' ? 'manual' : 'auto';
    if (demoControlMode === 'manual') {
      launchState.active = false;
      testOverrides.tempMode = 'normal';
      testOverrides.coldRpmUntilMs = 0;
    }
  }

  function setManualValues(values) {
    if (!values || typeof values !== 'object') return;
    var veh = getActiveVeh();
    var prevBoost = manualValues.boostBar;
    if (values.rpm !== undefined) manualValues.rpm = Number(values.rpm);
    if (values.speed !== undefined) manualValues.speed = Number(values.speed);
    if (values.boostBar !== undefined) manualValues.boostBar = Number(values.boostBar);
    if (values.coolantC !== undefined) {
      manualValues.coolantC = Number(values.coolantC);
      if (demoControlMode === 'manual') {
        testOverrides.tempMode = 'normal';
        testOverrides.coldRpmUntilMs = 0;
      }
    }
    if (values.mafGs !== undefined) manualValues.mafGs = Number(values.mafGs);
    if (values.voltageV !== undefined) manualValues.voltageV = Number(values.voltageV);

    if (
      veh.hasTurbo &&
      demoControlMode === 'manual' &&
      E46.Audio &&
      E46.Audio.isAutoBovEnabled() &&
      prevBoost >= 0.8 &&
      prevBoost - manualValues.boostBar >= 0.45
    ) {
      E46.Audio.playBlowOff();
    }
  }

  function startLaunch() {
    if (!E46.Core) return;
    if (E46.Core.isConnected()) E46.Core.disconnectBLE();
    demoControlMode = 'auto';
    testOverrides.shiftUntilMs = 0;
    testOverrides.bovUntilMs = 0;
    testOverrides.coldRpmUntilMs = 0;

    launchState.active = true;
    launchState.elapsedSec = 0;
    launchState.distanceM = 0;
    launchState.gearIndex = 0;
    launchState.speedKmh = 0;
    launchState.rpm = 980;
    launchState.shiftCutRemainingSec = 0;
    launchState.lastGearShifted = -1;

    demoData.speed = 0;
    demoData.rpm = 980;
    demoData.boostBar = 0.08;

    E46.Core.updateStatus({
      status: 'demo',
      deviceName: 'Demo simulátor',
      message: 'Drag Launch simulace 0–100+ km/h & 402 m'
    });
    if (E46.Core.isRunning()) start();
  }

  function stopLaunch() { launchState.active = false; }

  function triggerShiftLightTest() {
    if (E46.Audio) {
      E46.Audio.unlock();
      E46.Audio.playShiftBeep();
    }
    testOverrides.shiftUntilMs = Date.now() + 1500;
    stepTick();
  }

  function triggerBlowOffTest() {
    if (E46.Audio) {
      E46.Audio.unlock();
      E46.Audio.playBlowOff();
    }
    testOverrides.bovUntilMs = Date.now() + 900;
    stepTick();
  }

  function triggerTempTest(mode) {
    var m = (mode === 'cold' || mode === 'overheat') ? mode : 'normal';
    testOverrides.tempMode = m;
    if (m === 'cold') {
      testOverrides.coldRpmUntilMs = Date.now() + 5000;
      manualValues.coolantC = 52;
      manualValues.rpm = 2900;
    } else if (m === 'overheat') {
      testOverrides.coldRpmUntilMs = 0;
      manualValues.coolantC = 102;
    } else {
      testOverrides.coldRpmUntilMs = 0;
      manualValues.coolantC = 79;
      if (demoControlMode === 'manual') manualValues.rpm = 1800;
    }
    stepTick();
  }

  function triggerBoostLeakTest(active) {
    demoFaults.boostLeak = Boolean(active);
    if (demoFaults.boostLeak && demoControlMode === 'manual') {
      manualValues.rpm = Math.max(manualValues.rpm, 2850);
      manualValues.mafGs = Math.max(manualValues.mafGs, 74);
      manualValues.boostBar = 0.45;
    }
    stepTick();
  }

  function triggerDtcSimulation() {
    var veh = getActiveVeh();
    demoDtcs = veh.hasTurbo ? ['P0101', 'P0234'] : ['P0171', 'P0420'];
    return demoDtcs.slice();
  }

  function getDemoDtcs() { return demoDtcs.slice(); }
  function clearDemoDtcs() { demoDtcs = []; }

  /**
   * Generates a realistic Czech Touge mountain pass run (Červenohorské sedlo)
   * using the currently active vehicle profile so the map & elevation UI can be demonstrated offline.
   */
  async function createSampleTougeTrip() {
    if (!E46.Trips || typeof E46.Trips.saveComputedTrip !== 'function') {
      throw new Error('Trip recorder není inicializován.');
    }
    var veh = getActiveVeh();
    var waypoints = [
      [50.1112, 17.1368, 675],
      [50.1145, 17.1394, 702],
      [50.1169, 17.1355, 728],
      [50.1194, 17.1412, 756],
      [50.1211, 17.1365, 785],
      [50.1238, 17.1430, 822],
      [50.1257, 17.1388, 855],
      [50.1280, 17.1455, 892],
      [50.1304, 17.1419, 930],
      [50.1328, 17.1482, 965],
      [50.1352, 17.1445, 994],
      [50.1376, 17.1510, 1013],
      [50.1398, 17.1538, 998]
    ];

    var points = [];
    var totalSteps = 132;
    var startTs = Date.now() - totalSteps * 3000;
    for (var i = 0; i <= totalSteps; i++) {
      var tNorm = i / totalSteps;
      var segFloat = tNorm * (waypoints.length - 1);
      var idx = Math.min(waypoints.length - 2, Math.floor(segFloat));
      var localT = segFloat - idx;
      var p0 = waypoints[idx];
      var p1 = waypoints[idx + 1];

      var curve = Math.sin(tNorm * Math.PI * 10);
      var lat = p0[0] + (p1[0] - p0[0]) * localT + curve * 0.00025;
      var lng = p0[1] + (p1[1] - p0[1]) * localT - curve * 0.00025;
      var alt = Math.round(p0[2] + (p1[2] - p0[2]) * localT);

      var cornerFactor = Math.abs(curve);
      var speed = Math.round(clamp(96 - cornerFactor * 44 + Math.sin(tNorm * Math.PI * 3) * 14, 38, 128));
      var rpmMax = veh.shiftRpm || 4450;
      var rpm = Math.round(clamp(rpmMax * (0.48 + (1 - cornerFactor) * 0.44), 1800, rpmMax + 150));
      var boost = veh.hasTurbo
        ? Number(clamp(0.15 + (1 - cornerFactor) * 1.18, 0.05, 1.38).toFixed(2))
        : Number(clamp(-0.55 + (1 - cornerFactor) * 0.50, -0.65, -0.05).toFixed(2));
      var fuel = Number(clamp((veh.fuelType === 'gasoline' ? 8.2 : 5.8) + (1 - cornerFactor) * 7.8, 4.2, 19.5).toFixed(1));
      var gLat = Number((curve * 0.78).toFixed(2));
      var gLon = Number(((1 - cornerFactor) * 0.42 - cornerFactor * 0.55).toFixed(2));
      var gTotal = Number(Math.sqrt(gLat * gLat + gLon * gLon).toFixed(2));

      points.push({
        ts: startTs + i * 3000,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        alt: alt,
        accuracy: 6,
        speed: speed,
        rpm: rpm,
        boostBar: boost,
        fuelL100: fuel,
        kw: Math.round((veh.hasTurbo ? 85 : 62) * (1 - cornerFactor * 0.5)),
        coolantC: Math.min(89, Math.round(71 + tNorm * 18)),
        gTotal: gTotal,
        gLat: gLat,
        gLon: gLon
      });
    }

    return E46.Trips.saveComputedTrip({
      title: 'Touge Demo · Červenohorské sedlo',
      vehicle: veh,
      points: points,
      isDemo: true
    });
  }

  E46.DemoSim = {
    start: start,
    stop: stop,
    setControlMode: setControlMode,
    setManualValues: setManualValues,
    startLaunch: startLaunch,
    stopLaunch: stopLaunch,
    triggerShiftLightTest: triggerShiftLightTest,
    triggerBlowOffTest: triggerBlowOffTest,
    triggerTempTest: triggerTempTest,
    triggerBoostLeakTest: triggerBoostLeakTest,
    triggerDtcSimulation: triggerDtcSimulation,
    getDemoDtcs: getDemoDtcs,
    clearDemoDtcs: clearDemoDtcs,
    createSampleTougeTrip: createSampleTougeTrip
  };
})(typeof window !== 'undefined' ? window : globalThis);
