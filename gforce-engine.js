/**
 * Touge G-Force Friction Circle Engine (DeviceMotion API + iOS Permission + Gravity Calibration)
 * Exports: window.E46.GForce
 */
(function (global) {
  'use strict';

  var E46 = (global.E46 = global.E46 || {});
  var G_ACCEL = 9.80665;
  var ALPHA = 0.24;
  var TRAIL_LEN = 22;

  var state = {
    sensorActive: false,
    permissionState: detectInitialPermission(), // 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported'
    calibrated: false,
    calibSamples: [],
    calibTarget: 8,
    baseVec: { x: 0, y: 0, z: 1 }, // gravity unit vector in phone coordinates
    latG: 0,   // + right turn, - left turn
    lonG: 0,   // + accel, - brake
    totalG: 0,
    demoLatG: 0,
    demoLonG: 0,
    trail: [],
    peaks: {
      maxLatLeft: 0,
      maxLatRight: 0,
      maxAccel: 0,
      maxBrake: 0,
      maxTotal: 0
    }
  };

  function detectInitialPermission() {
    if (typeof global.DeviceMotionEvent === 'undefined') {
      return 'unsupported';
    }
    if (typeof global.DeviceMotionEvent.requestPermission === 'function') {
      return 'prompt';
    }
    return 'granted';
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function updatePeaks(latG, lonG, totalG) {
    if (latG < 0 && Math.abs(latG) > state.peaks.maxLatLeft) {
      state.peaks.maxLatLeft = Math.abs(latG);
    }
    if (latG > 0 && latG > state.peaks.maxLatRight) {
      state.peaks.maxLatRight = latG;
    }
    if (lonG > 0 && lonG > state.peaks.maxAccel) {
      state.peaks.maxAccel = lonG;
    }
    if (lonG < 0 && Math.abs(lonG) > state.peaks.maxBrake) {
      state.peaks.maxBrake = Math.abs(lonG);
    }
    if (totalG > state.peaks.maxTotal) {
      state.peaks.maxTotal = totalG;
    }
  }

  function pushTrail(latG, lonG) {
    state.trail.push({ latG: latG, lonG: lonG });
    if (state.trail.length > TRAIL_LEN) {
      state.trail.shift();
    }
  }

  function projectDynamicG(ax, ay, az) {
    // Convert m/s^2 to G and project onto car plane orthogonal to calibrated gravity vector
    var gx = ax / G_ACCEL;
    var gy = ay / G_ACCEL;
    var gz = az / G_ACCEL;

    var bx = state.baseVec.x;
    var by = state.baseVec.y;
    var bz = state.baseVec.z;

    // Remove gravity component along calibrated down axis
    var dot = gx * bx + gy * by + gz * bz;
    var dx = gx - dot * bx;
    var dy = gy - dot * by;
    var dz = gz - dot * bz;

    // Approximate lateral (phone X) and longitudinal (phone Z/Y forward depending on mount)
    var latRaw = clamp(dx, -2.0, 2.0);
    var lonSign = Math.abs(bz) > 0.65 ? dy : -dz;
    var lonRaw = clamp(lonSign, -2.0, 2.0);

    return { lat: latRaw, lon: lonRaw };
  }

  function handleMotion(ev) {
    var acc = ev.acceleration;
    var accG = ev.accelerationIncludingGravity;
    var useG = !acc || (acc.x === null && acc.y === null && acc.z === null);
    var src = useG ? accG : acc;
    if (!src || (src.x === null && src.y === null && src.z === null)) return;

    var ax = Number(src.x || 0);
    var ay = Number(src.y || 0);
    var az = Number(src.z || 0);

    if (useG && !state.calibrated && accG) {
      state.calibSamples.push({ x: ax / G_ACCEL, y: ay / G_ACCEL, z: az / G_ACCEL });
      if (state.calibSamples.length >= state.calibTarget) {
        var sx = 0, sy = 0, sz = 0;
        for (var i = 0; i < state.calibSamples.length; i++) {
          sx += state.calibSamples[i].x;
          sy += state.calibSamples[i].y;
          sz += state.calibSamples[i].z;
        }
        var n = state.calibSamples.length;
        var mx = sx / n, my = sy / n, mz = sz / n;
        var mag = Math.sqrt(mx * mx + my * my + mz * mz) || 1;
        state.baseVec = { x: mx / mag, y: my / mag, z: mz / mag };
        state.calibrated = true;
        state.calibSamples = [];
      }
      return;
    }

    var lat, lon;
    if (useG) {
      var proj = projectDynamicG(ax, ay, az);
      lat = proj.lat;
      lon = proj.lon;
    } else {
      lat = clamp(ax / G_ACCEL, -2.0, 2.0);
      lon = clamp(-(az / G_ACCEL), -2.0, 2.0);
    }

    // Deadzone tiny vibration noise
    if (Math.abs(lat) < 0.025) lat = 0;
    if (Math.abs(lon) < 0.025) lon = 0;

    state.latG = state.latG + ALPHA * (lat - state.latG);
    state.lonG = state.lonG + ALPHA * (lon - state.lonG);
    state.totalG = Math.sqrt(state.latG * state.latG + state.lonG * state.lonG);

    updatePeaks(state.latG, state.lonG, state.totalG);
    pushTrail(state.latG, state.lonG);
  }

  function startListener() {
    if (state.sensorActive) return true;
    if (typeof global.addEventListener !== 'function' || typeof global.DeviceMotionEvent === 'undefined') {
      return false;
    }
    global.addEventListener('devicemotion', handleMotion, true);
    state.sensorActive = true;
    return true;
  }

  async function requestPermission() {
    if (typeof global.DeviceMotionEvent === 'undefined') {
      state.permissionState = 'unsupported';
      return 'unsupported';
    }
    if (typeof global.DeviceMotionEvent.requestPermission === 'function') {
      try {
        var res = await global.DeviceMotionEvent.requestPermission();
        if (res === 'granted') {
          state.permissionState = 'granted';
          calibrate();
          startListener();
        } else {
          state.permissionState = 'denied';
        }
        return state.permissionState;
      } catch (_) {
        state.permissionState = 'denied';
        return 'denied';
      }
    }
    state.permissionState = 'granted';
    calibrate();
    startListener();
    return 'granted';
  }

  function calibrate() {
    state.calibrated = false;
    state.calibSamples = [];
    state.latG = 0;
    state.lonG = 0;
    state.totalG = 0;
    state.trail = [];
    if (state.permissionState === 'granted' && !state.sensorActive) {
      startListener();
    }
  }

  function resetPeaks() {
    state.peaks = {
      maxLatLeft: 0,
      maxLatRight: 0,
      maxAccel: 0,
      maxBrake: 0,
      maxTotal: 0
    };
    state.trail = [];
    if (!state.sensorActive) {
      state.latG = 0;
      state.lonG = 0;
      state.totalG = 0;
      state.demoLatG = 0;
      state.demoLonG = 0;
    }
    return getSnapshot();
  }

  function resetForSession() {
    state.peaks = {
      maxLatLeft: 0,
      maxLatRight: 0,
      maxAccel: 0,
      maxBrake: 0,
      maxTotal: 0
    };
    state.trail = [];
    state.latG = 0;
    state.lonG = 0;
    state.totalG = 0;
    state.demoLatG = 0;
    state.demoLonG = 0;
    if (state.sensorActive || state.permissionState === 'granted') {
      calibrate();
    }
    return getSnapshot();
  }

  function setDemoGForce(latG, lonG) {
    if (state.sensorActive && state.permissionState === 'granted') {
      // Allow real sensor if actively receiving motion, else demo drives it
    }
    var clLat = clamp(Number(latG) || 0, -1.6, 1.6);
    var clLon = clamp(Number(lonG) || 0, -1.6, 1.6);
    state.demoLatG = clLat;
    state.demoLonG = clLon;
    state.latG = clLat;
    state.lonG = clLon;
    state.totalG = Math.sqrt(clLat * clLat + clLon * clLon);
    updatePeaks(state.latG, state.lonG, state.totalG);
    pushTrail(state.latG, state.lonG);
  }

  function getSnapshot() {
    return {
      latG: Number(state.latG.toFixed(2)),
      lonG: Number(state.lonG.toFixed(2)),
      totalG: Number(state.totalG.toFixed(2)),
      permissionState: state.permissionState,
      sensorActive: state.sensorActive,
      calibrated: state.calibrated,
      trail: state.trail.slice(),
      peaks: {
        maxLatLeft: Number(state.peaks.maxLatLeft.toFixed(2)),
        maxLatRight: Number(state.peaks.maxLatRight.toFixed(2)),
        maxAccel: Number(state.peaks.maxAccel.toFixed(2)),
        maxBrake: Number(state.peaks.maxBrake.toFixed(2)),
        maxTotal: Number(state.peaks.maxTotal.toFixed(2))
      }
    };
  }

  function gToSvgPos(latG, lonG, maxScale) {
    var scale = maxScale || 1.25;
    var rMax = 68;
    var cx = 100;
    var cy = 96;
    var nx = clamp(latG / scale, -1, 1);
    var ny = clamp(lonG / scale, -1, 1);
    // Keep dot inside circle
    var mag = Math.sqrt(nx * nx + ny * ny);
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    return {
      x: cx + nx * rMax,
      y: cy - ny * rMax // +lonG (accel) goes up or down? Up = accel, Down = brake
    };
  }

  function renderFrictionCircleSVG(opts) {
    var snap = getSnapshot();
    var maxScale = (opts && opts.maxScale) || 1.25;
    var pos = gToSvgPos(snap.latG, snap.lonG, maxScale);
    var isPeakWarn = snap.totalG >= 0.85;
    var dotCol = isPeakWarn ? 'var(--alarm-color, #FF1E00)' : 'var(--accent-primary, #FF7B00)';

    var trailPts = snap.trail.map(function (pt) {
      var p = gToSvgPos(pt.latG, pt.lonG, maxScale);
      return p.x.toFixed(1) + ',' + p.y.toFixed(1);
    }).join(' ');

    return (
      '<div class="e46-wg e46-wg--gforce" data-gforce-widget="1">' +
        '<svg class="gforce-svg" viewBox="0 0 200 192" role="img" aria-label="G-Force Kammova kružnice">' +
          '<circle cx="100" cy="96" r="68" fill="var(--bg-main, #080808)" stroke="var(--border-strong, #2A303B)" stroke-width="2" />' +
          '<circle cx="100" cy="96" r="45.3" fill="none" stroke="var(--border-color, #232833)" stroke-width="1" stroke-dasharray="3 3" />' +
          '<circle cx="100" cy="96" r="22.6" fill="none" stroke="var(--border-color, #232833)" stroke-width="1" stroke-dasharray="2 3" />' +
          '<line x1="28" y1="96" x2="172" y2="96" stroke="var(--border-color, #232833)" stroke-width="1" />' +
          '<line x1="100" y1="24" x2="100" y2="168" stroke="var(--border-color, #232833)" stroke-width="1" />' +
          '<text x="100" y="19" text-anchor="middle" fill="var(--text-muted)" font-size="8.5" font-weight="700">AKCEL</text>' +
          '<text x="100" y="179" text-anchor="middle" fill="var(--text-muted)" font-size="8.5" font-weight="700">BRZDA</text>' +
          '<text x="18" y="99" text-anchor="middle" fill="var(--text-muted)" font-size="8.5" font-weight="700">L</text>' +
          '<text x="182" y="99" text-anchor="middle" fill="var(--text-muted)" font-size="8.5" font-weight="700">P</text>' +
          '<text x="148" y="42" fill="var(--text-muted)" font-size="7.5" font-family="JetBrains Mono, monospace">1.0G</text>' +
          '<polyline class="gf-trail" points="' + trailPts + '" fill="none" stroke="' + dotCol + '" stroke-width="2" stroke-opacity="0.45" stroke-linecap="round" stroke-linejoin="round" />' +
          '<circle class="gf-dot-glow" cx="' + pos.x.toFixed(1) + '" cy="' + pos.y.toFixed(1) + '" r="10" fill="' + dotCol + '" opacity="0.22" />' +
          '<circle class="gf-dot" cx="' + pos.x.toFixed(1) + '" cy="' + pos.y.toFixed(1) + '" r="5.5" fill="' + dotCol + '" stroke="var(--text-main)" stroke-width="1.4" />' +
        '</svg>' +
        '<div class="gforce-meta tabular">' +
          '<span class="gf-live"><strong>' + snap.totalG.toFixed(2) + '</strong> G</span>' +
          '<span class="gf-axes">LAT ' + snap.latG.toFixed(2) + ' · LON ' + snap.lonG.toFixed(2) + '</span>' +
          '<span class="gf-peak">MAX ' + snap.peaks.maxTotal.toFixed(2) + ' G</span>' +
        '</div>' +
      '</div>'
    );
  }

  function patchFrictionCircleDOM(containerEl, opts) {
    if (!containerEl) return false;
    var root = containerEl.querySelector('[data-gforce-widget="1"]');
    if (!root) {
      containerEl.innerHTML = renderFrictionCircleSVG(opts);
      return true;
    }

    var snap = getSnapshot();
    var maxScale = (opts && opts.maxScale) || 1.25;
    var pos = gToSvgPos(snap.latG, snap.lonG, maxScale);
    var isPeakWarn = snap.totalG >= 0.85;
    var dotCol = isPeakWarn ? 'var(--alarm-color, #FF1E00)' : 'var(--accent-primary, #FF7B00)';

    var trailPts = snap.trail.map(function (pt) {
      var p = gToSvgPos(pt.latG, pt.lonG, maxScale);
      return p.x.toFixed(1) + ',' + p.y.toFixed(1);
    }).join(' ');

    var trailEl = root.querySelector('.gf-trail');
    var glowEl = root.querySelector('.gf-dot-glow');
    var dotEl = root.querySelector('.gf-dot');
    var liveEl = root.querySelector('.gf-live strong');
    var axesEl = root.querySelector('.gf-axes');
    var peakEl = root.querySelector('.gf-peak');

    if (trailEl) {
      trailEl.setAttribute('points', trailPts);
      trailEl.setAttribute('stroke', dotCol);
    }
    if (glowEl) {
      glowEl.setAttribute('cx', pos.x.toFixed(1));
      glowEl.setAttribute('cy', pos.y.toFixed(1));
      glowEl.setAttribute('fill', dotCol);
    }
    if (dotEl) {
      dotEl.setAttribute('cx', pos.x.toFixed(1));
      dotEl.setAttribute('cy', pos.y.toFixed(1));
      dotEl.setAttribute('fill', dotCol);
    }
    if (liveEl) liveEl.textContent = snap.totalG.toFixed(2);
    if (axesEl) axesEl.textContent = 'LAT ' + snap.latG.toFixed(2) + ' · LON ' + snap.lonG.toFixed(2);
    if (peakEl) peakEl.textContent = 'MAX ' + snap.peaks.maxTotal.toFixed(2) + ' G';
    return true;
  }

  // Auto-bind non-iOS browsers immediately if supported
  if (state.permissionState === 'granted') {
    startListener();
  }

  E46.GForce = {
    requestPermission: requestPermission,
    getPermissionState: function () { return state.permissionState; },
    calibrate: calibrate,
    resetPeaks: resetPeaks,
    resetForSession: resetForSession,
    setDemoGForce: setDemoGForce,
    getSnapshot: getSnapshot,
    renderFrictionCircleSVG: renderFrictionCircleSVG,
    patchFrictionCircleDOM: patchFrictionCircleDOM
  };
})(typeof window !== 'undefined' ? window : globalThis);
