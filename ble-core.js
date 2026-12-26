/**
 * Multi-Adapter Web Bluetooth ELM327 Core + Web Audio Engine + OBD Discovery
 * Exports: window.E46.Audio, window.E46.Core
 */
(function (global) {
  'use strict';

  var E46 = (global.E46 = global.E46 || {});

  // Supported BLE UART / ELM327 GATT profiles
  var BLE_PROFILES = [
    {
      name: 'Veepeak / Generic FFF0',
      service: '0000fff0-0000-1000-8000-00805f9b34fb',
      notify: '0000fff1-0000-1000-8000-00805f9b34fb',
      write: '0000fff2-0000-1000-8000-00805f9b34fb'
    },
    {
      name: 'Generic ELM327 FFE0',
      service: '0000ffe0-0000-1000-8000-00805f9b34fb',
      notify: '0000ffe1-0000-1000-8000-00805f9b34fb',
      write: '0000ffe1-0000-1000-8000-00805f9b34fb'
    },
    {
      name: 'Vgate iCar Pro 18F0',
      service: '000018f0-0000-1000-8000-00805f9b34fb',
      notify: '00002af0-0000-1000-8000-00805f9b34fb',
      write: '00002af1-0000-1000-8000-00805f9b34fb'
    },
    {
      name: 'Nordic UART',
      service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
      notify: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
      write: '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
    }
  ];

  var ATMOSPHERIC_KPA = 101.325;

  function clamp(val, min, max) {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
  }

  function roundTo(val, decimals) {
    var f = Math.pow(10, decimals);
    return Math.round(val * f) / f;
  }

  // ---------------------------------------------------------------------------
  // 1) window.E46.Audio - Web Audio API Engine (iOS Safari safe)
  // ---------------------------------------------------------------------------
  var AudioEngine = (function () {
    var ctx = null;
    var noiseBuffer = null;
    var muted = false;
    var autoBovEnabled = false;

    var lastShiftBeepAt = 0;
    var lastBovAt = 0;
    var lastWarnAt = 0;
    var lastCritAt = 0;

    function getOrCreateContext() {
      if (ctx) return ctx;
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (_) {
        ctx = null;
      }
      return ctx;
    }

    function ensureNoiseBuffer(audioCtx) {
      if (noiseBuffer && noiseBuffer.sampleRate === audioCtx.sampleRate) {
        return noiseBuffer;
      }
      var durationSec = 0.85;
      var length = Math.floor(audioCtx.sampleRate * durationSec);
      var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      noiseBuffer = buffer;
      return noiseBuffer;
    }

    function unlock() {
      try {
        var audioCtx = getOrCreateContext();
        if (!audioCtx || audioCtx.state === 'closed') return false;

        if (audioCtx.state !== 'running' && typeof audioCtx.resume === 'function') {
          audioCtx.resume().catch(function () {});
        }

        var buffer = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
        var source = audioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(audioCtx.destination);
        if (typeof source.start === 'function') {
          source.start(0);
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    function readyContext() {
      if (muted) return null;
      var audioCtx = getOrCreateContext();
      if (!audioCtx || audioCtx.state === 'closed') return null;
      if (audioCtx.state !== 'running' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(function () {});
      }
      return audioCtx;
    }

    function playShiftBeep() {
      var nowMs = Date.now();
      if (nowMs - lastShiftBeepAt < 450) return;
      var audioCtx = readyContext();
      if (!audioCtx) return;
      lastShiftBeepAt = nowMs;

      try {
        var t0 = audioCtx.currentTime;
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1920, t0);
        osc.frequency.setValueAtTime(2440, t0 + 0.032);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.22, t0 + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.1);
      } catch (_) {}
    }

    function playBlowOff() {
      var nowMs = Date.now();
      if (nowMs - lastBovAt < 350) return;
      var audioCtx = readyContext();
      if (!audioCtx) return;
      lastBovAt = nowMs;

      try {
        var t0 = audioCtx.currentTime;
        var buf = ensureNoiseBuffer(audioCtx);

        var noise = audioCtx.createBufferSource();
        noise.buffer = buf;

        var bandpass = audioCtx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.Q.setValueAtTime(6.2, t0);
        bandpass.frequency.setValueAtTime(2950, t0);
        bandpass.frequency.exponentialRampToValueAtTime(880, t0 + 0.52);

        var lfoFreq = audioCtx.createOscillator();
        var lfoFreqGain = audioCtx.createGain();
        lfoFreq.type = 'triangle';
        lfoFreq.frequency.setValueAtTime(27, t0);
        lfoFreq.frequency.linearRampToValueAtTime(16, t0 + 0.52);
        lfoFreqGain.gain.setValueAtTime(620, t0);
        lfoFreqGain.gain.exponentialRampToValueAtTime(140, t0 + 0.52);
        lfoFreq.connect(lfoFreqGain);
        lfoFreqGain.connect(bandpass.frequency);

        var tremoloGain = audioCtx.createGain();
        tremoloGain.gain.setValueAtTime(0.84, t0);

        var lfoAmp = audioCtx.createOscillator();
        var lfoAmpDepth = audioCtx.createGain();
        lfoAmp.type = 'sine';
        lfoAmp.frequency.setValueAtTime(24, t0);
        lfoAmpDepth.gain.setValueAtTime(0.16, t0);
        lfoAmpDepth.gain.exponentialRampToValueAtTime(0.001, t0 + 0.54);
        lfoAmp.connect(lfoAmpDepth);
        lfoAmpDepth.connect(tremoloGain.gain);

        var ampGain = audioCtx.createGain();
        ampGain.gain.setValueAtTime(0.0001, t0);
        ampGain.gain.linearRampToValueAtTime(0.45, t0 + 0.018);
        ampGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.56);

        noise.connect(bandpass);
        bandpass.connect(tremoloGain);
        tremoloGain.connect(ampGain);
        ampGain.connect(audioCtx.destination);

        var hiss = audioCtx.createBufferSource();
        hiss.buffer = buf;
        var highpass = audioCtx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.setValueAtTime(3600, t0);
        var hissGain = audioCtx.createGain();
        hissGain.gain.setValueAtTime(0.0001, t0);
        hissGain.gain.linearRampToValueAtTime(0.2, t0 + 0.008);
        hissGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

        hiss.connect(highpass);
        highpass.connect(hissGain);
        hissGain.connect(audioCtx.destination);

        noise.start(t0);
        noise.stop(t0 + 0.58);
        hiss.start(t0);
        hiss.stop(t0 + 0.18);
        lfoFreq.start(t0);
        lfoFreq.stop(t0 + 0.58);
        lfoAmp.start(t0);
        lfoAmp.stop(t0 + 0.58);
      } catch (_) {}
    }

    function playWarningChime(severity) {
      var level = severity === 'crit' ? 'crit' : 'warn';
      var nowMs = Date.now();
      if (level === 'crit') {
        if (nowMs - lastCritAt < 2500) return;
      } else {
        if (nowMs - lastWarnAt < 4000) return;
      }

      var audioCtx = readyContext();
      if (!audioCtx) return;

      if (level === 'crit') lastCritAt = nowMs;
      else lastWarnAt = nowMs;

      try {
        var t0 = audioCtx.currentTime;
        if (level === 'crit') {
          [0, 0.14].forEach(function (offset, idx) {
            var osc = audioCtx.createOscillator();
            var gain = audioCtx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(idx === 0 ? 920 : 740, t0 + offset);

            var filter = audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(2200, t0 + offset);

            gain.gain.setValueAtTime(0.0001, t0 + offset);
            gain.gain.linearRampToValueAtTime(0.18, t0 + offset + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.11);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(t0 + offset);
            osc.stop(t0 + offset + 0.12);
          });
        } else {
          var osc = audioCtx.createOscillator();
          var gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(620, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.16, t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.17);
        }
      } catch (_) {}
    }

    function playCountdownBeep(isGo) {
      var go = Boolean(isGo);
      var audioCtx = readyContext();
      if (!audioCtx) return;

      try {
        var t0 = audioCtx.currentTime;
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();

        if (go) {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1320, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.24, t0 + 0.008);
          gain.gain.setValueAtTime(0.22, t0 + 0.34);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.43);
        } else {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(660, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.2, t0 + 0.006);
          gain.gain.setValueAtTime(0.18, t0 + 0.1);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.15);
        }
      } catch (_) {}
    }

    return {
      unlock: unlock,
      playShiftBeep: playShiftBeep,
      playBlowOff: playBlowOff,
      playWarningChime: playWarningChime,
      playCountdownBeep: playCountdownBeep,
      setAutoBov: function (enabled) { autoBovEnabled = Boolean(enabled); },
      isAutoBovEnabled: function () { return autoBovEnabled; },
      setMuted: function (nextMuted) { muted = Boolean(nextMuted); },
      isMuted: function () { return muted; }
    };
  })();

  // ---------------------------------------------------------------------------
  // 2) window.E46.Core - Multi-Adapter BLE ELM327 + OBD Discovery
  // ---------------------------------------------------------------------------
  var CoreEngine = (function () {
    var telemetryListeners = new Set();
    var statusListeners = new Set();

    var connectionState = {
      status: 'demo', // 'demo' | 'connecting' | 'connected' | 'error'
      deviceName: 'Demo simulátor',
      message: 'Demo režim aktivní (offline simulátor)',
      wakeLockActive: false,
      ecuConnected: false,
      protocolName: '',
      adapterVersion: '',
      isKLine: false,
      preferredProtocol: 'auto',
      elmLog: []
    };

    var KEY_OBD_PROTO = 'e46_m47n_obd_proto_v1';
    var VALID_OBD_PROTOS = new Set(['auto', '6', '7', '5', '3', '4', 'bmw-dde']);
    function loadPreferredProtocol() {
      try {
        if (typeof global.localStorage === 'undefined') return 'auto';
        var v = String(global.localStorage.getItem(KEY_OBD_PROTO) || 'auto').trim();
        return VALID_OBD_PROTOS.has(v) ? v : 'auto';
      } catch (_) {
        return 'auto';
      }
    }
    function savePreferredProtocol(val) {
      try {
        if (typeof global.localStorage !== 'undefined') global.localStorage.setItem(KEY_OBD_PROTO, val);
      } catch (_) {}
    }

    var preferredProtocol = loadPreferredProtocol();
    var activeProtocolCmd = 'ATSP0';
    var activeProtocolHeader = null;
    var activeProtocolWakeup = null;
    var customHeaderDirty = false;
    var isKLineProtocol = false;
    var ecuConnected = false;
    var adapterVersion = '';
    var activeProtocolName = '';
    var activeProtocolNum = '';
    var ambientBaroKpa = ATMOSPHERIC_KPA;
    var baroCalibrated = false;
    var elmLog = [];
    var elmLogDirty = false;
    connectionState.preferredProtocol = preferredProtocol;

    function pushElmLog(line) {
      var d = new Date();
      var ts = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
      var entry = ts + ' ' + String(line || '').replace(/\s+/g, ' ').trim();
      elmLog.push(entry);
      if (elmLog.length > 24) elmLog.shift();
      elmLogDirty = true;
    }

    var running = false;
    var demoMode = true;

    // BLE handles
    var bleDevice = null;
    var lastConnectedDevice = null;
    var bleServer = null;
    var notifyChar = null;
    var writeChar = null;
    var rxBuffer = '';
    var connectInProgress = false;
    var manualDisconnect = false;
    var reconnectAttempts = 0;
    var reconnectTimer = null;
    var textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
    var textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

    // Async command queue mutex
    var commandQueue = Promise.resolve();
    var pendingCommand = null;
    var rawPauseCount = 0;
    var pollTimer = null;
    var pollCycleCount = 0;
    var consecutiveBusErrors = 0;
    var bleLoopActive = false;
    var pid0142FailCount = 0;
    var pid0142Unsupported = false;
    var useSingleRespSuffix = false;
    var turboAutoSignaled = false;
    var discoveredSupportedPids = null; // Set<string> | null

    // Tab-aware PID prioritization
    var VALID_TABS = new Set(['cockpit', 'alldata', 'drag', 'telemetry', 'diagnostics']);
    var PID_COMMAND_MAP = {
      rpm: ['010C'],
      speed: ['010D'],
      boostBar: ['010B'],
      coolantC: ['0105'],
      mafGs: ['0110'],
      voltageV: ['0142'],
      gear: ['010C', '010D'],
      kw: ['010C', '0110', '010B'],
      nm: ['010C', '0110', '010B'],
      fuelL100: ['010C', '010D', '0110', '010B']
    };
    var activeTab = 'cockpit';
    var activePids = ['rpm', 'coolantC', 'gear', 'boostBar', 'voltageV'];

    // Wake Lock
    var wakeLockDesired = false;
    var wakeLockSentinel = null;
    var visibilityListenerBound = false;

    // Live BLE telemetry cache
    var bleData = {
      rpm: 780,
      speed: 0,
      mapKpa: 101.3,
      boostBar: 0,
      coolantC: 60,
      mafGs: 0,
      voltageV: 13.8,
      loadEst: 18
    };
    var prevBleBoostBar = 0;
    var lastAutoBovTriggerMs = 0;

    function getConnectionState() {
      return {
        status: connectionState.status,
        deviceName: connectionState.deviceName,
        message: connectionState.message,
        wakeLockActive: connectionState.wakeLockActive,
        ecuConnected: ecuConnected,
        protocolName: activeProtocolName,
        protocolNum: activeProtocolNum,
        adapterVersion: adapterVersion,
        isKLine: isKLineProtocol,
        preferredProtocol: preferredProtocol,
        baroKpa: ambientBaroKpa,
        elmLog: elmLog.slice()
      };
    }

    function updateStatus(patch) {
      connectionState = Object.assign({}, connectionState, patch || {});
      var snapshot = getConnectionState();
      statusListeners.forEach(function (cb) {
        try { cb(snapshot); } catch (_) {}
      });
    }

    function emitTelemetry(frame) {
      telemetryListeners.forEach(function (cb) {
        try { cb(frame); } catch (_) {}
      });
    }

    function onTelemetry(cb) {
      if (typeof cb !== 'function') return function () {};
      telemetryListeners.add(cb);
      return function () { telemetryListeners.delete(cb); };
    }

    function onStatus(cb) {
      if (typeof cb !== 'function') return function () {};
      statusListeners.add(cb);
      return function () { statusListeners.delete(cb); };
    }

    // Wake Lock API + visibilitychange re-acquire
    async function acquireWakeLockInternal() {
      if (typeof navigator === 'undefined' || !navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
        updateStatus({ wakeLockActive: false });
        return false;
      }
      try {
        if (wakeLockSentinel && !wakeLockSentinel.released) {
          updateStatus({ wakeLockActive: true });
          return true;
        }
        var sentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel = sentinel;
        sentinel.addEventListener('release', function () {
          if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
          if (!wakeLockDesired || (typeof document !== 'undefined' && document.visibilityState !== 'visible')) {
            updateStatus({ wakeLockActive: false });
          }
        });
        updateStatus({ wakeLockActive: true });
        return true;
      } catch (_) {
        wakeLockSentinel = null;
        updateStatus({ wakeLockActive: false });
        return false;
      }
    }

    function handleVisibilityChange() {
      if (wakeLockDesired && typeof document !== 'undefined' && document.visibilityState === 'visible') {
        acquireWakeLockInternal();
      }
    }

    async function setWakeLock(enabled) {
      wakeLockDesired = Boolean(enabled);
      if (typeof document !== 'undefined' && !visibilityListenerBound) {
        document.addEventListener('visibilitychange', handleVisibilityChange);
        visibilityListenerBound = true;
      }
      if (wakeLockDesired) return acquireWakeLockInternal();
      if (wakeLockSentinel) {
        try { await wakeLockSentinel.release(); } catch (_) {}
        wakeLockSentinel = null;
      }
      updateStatus({ wakeLockActive: false });
      return false;
    }

    // BLE Encode / Decode
    function decodeBytes(dataView) {
      if (!dataView) return '';
      var bytes = new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength);
      if (textDecoder) return textDecoder.decode(bytes);
      var out = '';
      for (var i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
      return out;
    }

    function encodeAscii(str) {
      if (textEncoder) return textEncoder.encode(str);
      var arr = new Uint8Array(str.length);
      for (var i = 0; i < str.length; i++) arr[i] = str.charCodeAt(i) & 0xff;
      return arr;
    }

    function cleanElmResponse(rawText, sentCmd) {
      var normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      var cmdUpper = String(sentCmd || '').trim().toUpperCase();
      return normalized
        .split('\n')
        .map(function (line) { return line.trim(); })
        .filter(function (line) {
          if (!line) return false;
          if (cmdUpper && line.toUpperCase() === cmdUpper) return false;
          return true;
        })
        .join('\n');
    }

    function handleBleCharacteristicChanged(event) {
      var value = event && event.target && event.target.value;
      if (!value) return;
      var chunk = decodeBytes(value);
      if (!chunk) return;
      rxBuffer += chunk;

      while (pendingCommand) {
        var promptIndex = rxBuffer.indexOf('>');
        if (promptIndex === -1) break;
        var rawResponse = rxBuffer.slice(0, promptIndex);
        rxBuffer = rxBuffer.slice(promptIndex + 1);
        var active = pendingCommand;
        pendingCommand = null;
        clearTimeout(active.timer);
        active.resolve(cleanElmResponse(rawResponse, active.cmd));
      }

      if (!pendingCommand && rxBuffer.length > 2048) {
        rxBuffer = rxBuffer.slice(-512);
      }
    }

    function abortPendingCommand(reason) {
      if (!pendingCommand) return;
      var active = pendingCommand;
      pendingCommand = null;
      clearTimeout(active.timer);
      active.reject(new Error(reason || 'BLE command aborted'));
    }

    function enqueueMutex(fn) {
      var run = function () { return fn(); };
      var next = commandQueue.then(run, run);
      commandQueue = next.catch(function () {});
      return next;
    }

    async function writeBleBytes(payload) {
      if (!writeChar) throw new Error('BLE write characteristic unavailable');
      var chunkSize = 20;
      for (var offset = 0; offset < payload.length; offset += chunkSize) {
        var slice = payload.slice(offset, offset + chunkSize);
        if (typeof writeChar.writeValueWithoutResponse === 'function') {
          try {
            await writeChar.writeValueWithoutResponse(slice);
            continue;
          } catch (_) {}
        }
        if (typeof writeChar.writeValueWithResponse === 'function') {
          await writeChar.writeValueWithResponse(slice);
        } else {
          await writeChar.writeValue(slice);
        }
      }
    }

    function sendCommandUnlocked(cmd, timeoutMs) {
      return new Promise(function (resolve, reject) {
        if (!bleServer || !bleServer.connected || !writeChar) {
          reject(new Error('OBD-II adaptér není připojen'));
          return;
        }
        if (pendingCommand) {
          reject(new Error('ELM327 command collision'));
          return;
        }
        var cleanCmd = String(cmd || '').trim();
        rxBuffer = '';
        var cmdEntry = { cmd: cleanCmd, resolve: resolve, reject: reject, timer: null };

        cmdEntry.timer = setTimeout(function () {
          if (pendingCommand === cmdEntry) {
            var partial = cleanElmResponse(rxBuffer, cleanCmd);
            rxBuffer = '';
            pendingCommand = null;
            reject(new Error('Timeout příkazu ' + cleanCmd + (partial ? ' (' + partial + ')' : '')));
          }
        }, timeoutMs || 3500);

        pendingCommand = cmdEntry;
        writeBleBytes(encodeAscii(cleanCmd + '\r')).catch(function (err) {
          if (pendingCommand === cmdEntry) {
            clearTimeout(cmdEntry.timer);
            pendingCommand = null;
            rxBuffer = '';
          }
          reject(err);
        });
      });
    }

    function sendRawCommand(cmd, timeoutMs) {
      rawPauseCount += 1;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      return enqueueMutex(function () {
        return sendCommandUnlocked(cmd, timeoutMs || 4000);
      }).finally(function () {
        rawPauseCount = Math.max(0, rawPauseCount - 1);
        if (rawPauseCount === 0 && bleLoopActive && isConnected()) {
          scheduleNextPoll(40);
        }
      });
    }

    // ELM327 Response Parsers
    function isElmErrorLine(response) {
      var upper = String(response || '').toUpperCase();
      var hasBusInitFail = upper.indexOf('BUS INIT') !== -1 && (upper.indexOf('ERROR') !== -1 || upper.indexOf('OK') === -1);
      return (
        upper.indexOf('UNABLE TO CONNECT') !== -1 ||
        hasBusInitFail ||
        upper.indexOf('BUS BUSY') !== -1 ||
        upper.indexOf('BUS ERROR') !== -1 ||
        upper.indexOf('FB ERROR') !== -1 ||
        upper.indexOf('DATA ERROR') !== -1 ||
        upper.indexOf('BUFFER FULL') !== -1 ||
        upper.indexOf('CAN ERROR') !== -1 ||
        upper.indexOf('STOPPED') !== -1 ||
        upper.indexOf('ERROR') !== -1 ||
        upper.trim() === '?'
      );
    }

    function extractCompactHexLines(response) {
      return String(response || '')
        .split('\n')
        .map(function (l) { return l.trim().toUpperCase(); })
        .filter(function (l) {
          return l &&
            l.indexOf('SEARCHING') === -1 &&
            l.indexOf('BUS INIT') === -1 &&
            l.indexOf('NO DATA') === -1 &&
            l.indexOf('ERROR') === -1 &&
            l.indexOf('STOPPED') === -1 &&
            l.indexOf('UNABLE') === -1 &&
            l.indexOf('ELM327') === -1 &&
            l !== 'OK' &&
            l !== '?';
        })
        .map(function (l) { return l.replace(/^[0-9A-F]{1,2}\s*:/, '').replace(/[^0-9A-F]/g, ''); })
        .filter(Boolean);
    }

    function parseElmPidResponse(pidPrefix, response) {
      var lines = extractCompactHexLines(response);
      var target = pidPrefix.toUpperCase();
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (line.indexOf(target) === 0) return line.slice(target.length);
        // CAN single-frame with length byte (e.g. 06 41 00 ...)
        if (line.length >= 2 + target.length && line.slice(2, 2 + target.length) === target) {
          return line.slice(2 + target.length);
        }
        // 3-byte ISO/KWP header (e.g. 48 6B 10 41 0C ... or 83 F1 12 41 0C ...)
        if (line.length >= 6 + target.length && line.slice(6, 6 + target.length) === target) {
          return line.slice(6 + target.length);
        }
        // 4-byte KWP length header (e.g. 80 F1 12 04 41 0C ...)
        if (line.length >= 8 + target.length && line.slice(8, 8 + target.length) === target) {
          return line.slice(8 + target.length);
        }
      }
      return null;
    }

    function parseSupportedPidBitmask(basePidHex, responseHex) {
      var prefix = '41' + basePidHex.slice(2, 4).toUpperCase();
      var hexPayload = parseElmPidResponse(prefix, responseHex);
      if (!hexPayload || hexPayload.length < 8) return null;
      var val = parseInt(hexPayload.slice(0, 8), 16);
      if (!Number.isFinite(val)) return null;
      var baseNum = parseInt(basePidHex.slice(2, 4), 16);
      var supported = [];
      for (var bit = 0; bit < 32; bit++) {
        if ((val >>> (31 - bit)) & 1) {
          var pidNum = baseNum + bit + 1;
          supported.push('01' + pidNum.toString(16).toUpperCase().padStart(2, '0'));
        }
      }
      return supported;
    }

    function parseVoltageResponse(response) {
      var match = String(response || '').match(/(\d+(?:[.,]\d+)?)\s*V?/i);
      if (!match) return null;
      var val = parseFloat(match[1].replace(',', '.'));
      if (!Number.isFinite(val) || val < 5 || val > 20) return null;
      return roundTo(val, 2);
    }

    function computeLoadEstimate(rpm, mafGs, boostBar, mapKpa) {
      if (mafGs > 0.5) {
        var mafComp = clamp((mafGs / 110) * 70, 0, 75);
        var boostComp = boostBar > 0 ? clamp((boostBar / 1.35) * 26, 0, 30) : 0;
        var rpmBonus = rpm > 1200 ? clamp(((rpm - 1200) / 3600) * 10, 0, 10) : 0;
        return roundTo(clamp(mafComp + boostComp + rpmBonus, 0, 100), 1);
      }
      // Speed-density load approximation when MAF is absent (e.g., Jimny)
      var mapLoad = clamp(((mapKpa - 25) / 76) * 88, 5, 98);
      return roundTo(mapLoad, 1);
    }

    async function recoverBus() {
      try {
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        updateStatus({ message: 'OBD timeout — pokus o obnovení sběrnice...' });
        pushElmLog('Obnova sběrnice (' + activeProtocolCmd + ')...');
        await sendCommandUnlocked('ATPC', 1200).catch(function () {});
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        await new Promise(function (r) { setTimeout(r, 180); });
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        await sendCommandUnlocked(activeProtocolCmd || 'ATSP0', 2200).catch(function () {});
        if (isKLineProtocol || activeProtocolHeader) {
          await sendCommandUnlocked('ATKW0', 1200).catch(function () {});
        }
        if (activeProtocolWakeup) {
          await sendCommandUnlocked('ATWM ' + activeProtocolWakeup, 1500).catch(function () {});
        }
        if (activeProtocolHeader) {
          await sendCommandUnlocked('ATSH ' + activeProtocolHeader, 1500).catch(function () {});
        }
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        await sendCommandUnlocked('0100', 8000).catch(function () {});
        consecutiveBusErrors = 0;
        if (isConnected()) {
          updateStatus({ message: 'OBD-II adaptér připojen (sběrnice aktivní)' });
        }
      } catch (_) {}
    }

    function isPidSupported(baseCmd) {
      if (!discoveredSupportedPids || discoveredSupportedPids.size === 0) return true;
      return discoveredSupportedPids.has(baseCmd.toUpperCase());
    }

    function formatCmd(baseCmd) {
      return useSingleRespSuffix ? baseCmd + '1' : baseCmd;
    }

    function setActiveTab(tab) {
      var normalized = typeof tab === 'string' ? tab.trim().toLowerCase() : '';
      activeTab = VALID_TABS.has(normalized) ? normalized : 'cockpit';
    }

    function setActivePids(pidIds) {
      if (!Array.isArray(pidIds)) return;
      var unique = [];
      for (var i = 0; i < pidIds.length; i++) {
        var id = typeof pidIds[i] === 'string' ? pidIds[i].trim() : '';
        if (id && PID_COMMAND_MAP[id] && unique.indexOf(id) === -1) {
          unique.push(id);
        }
      }
      activePids = unique;
    }

    function resolveCommandsForPids(pidIds) {
      var cmds = [];
      for (var i = 0; i < pidIds.length; i++) {
        var mapped = PID_COMMAND_MAP[pidIds[i]];
        if (!mapped) continue;
        for (var j = 0; j < mapped.length; j++) {
          if (cmds.indexOf(mapped[j]) === -1) cmds.push(mapped[j]);
        }
      }
      return cmds;
    }

    function buildCycleCommands(tab, cycleCount, pidIds) {
      var cmds = [];
      function pushIfSupported(baseCmd) {
        if (baseCmd !== '0142' && !isPidSupported(baseCmd)) return;
        if (cmds.indexOf(baseCmd) === -1) cmds.push(baseCmd);
      }

      if (tab === 'drag') {
        pushIfSupported('010C');
        pushIfSupported('010D');
        if (cycleCount % 12 === 0) pushIfSupported('0105');
      } else if (tab === 'alldata') {
        if (cycleCount === 0) {
          ['010C', '010D', '010B', '0105', '0110', '0142'].forEach(pushIfSupported);
        } else {
          pushIfSupported('010C');
          pushIfSupported('010D');
          pushIfSupported('010B');
          if (cycleCount % 2 === 0) pushIfSupported('0110');
          else {
            pushIfSupported('0105');
            pushIfSupported('0142');
          }
        }
      } else if (tab === 'telemetry') {
        pushIfSupported('010B');
        pushIfSupported('010C');
        pushIfSupported('0110');
        pushIfSupported('010D');
        if (cycleCount % 6 === 0) {
          pushIfSupported('0105');
          pushIfSupported('0142');
        }
      } else if (tab === 'diagnostics') {
        pushIfSupported('010C');
        pushIfSupported('010B');
        if (cycleCount % 6 === 0) {
          pushIfSupported('0105');
          pushIfSupported('0142');
        }
      } else {
        var cockpitCmds = resolveCommandsForPids(pidIds);
        if (cockpitCmds.length === 0) {
          ['010C', '010D', '010B'].forEach(pushIfSupported);
        } else {
          cockpitCmds.forEach(pushIfSupported);
        }
        if (cycleCount % 6 === 0) {
          pushIfSupported('0105');
          pushIfSupported('0142');
        }
      }

      // Ensure at least RPM/Coolant if bitmask filtered everything
      if (cmds.length === 0) cmds.push('010C');
      return cmds;
    }

    async function runPollCycle() {
      if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;

      await enqueueMutex(async function () {
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;

        var hadCycleData = false;
        var hadBusError = false;

        async function queryPid(cmd, timeoutMs) {
          if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return null;
          try {
            var resp = await sendCommandUnlocked(cmd, timeoutMs);
            if (isElmErrorLine(resp)) {
              hadBusError = true;
              return null;
            }
            return resp;
          } catch (_) {
            hadBusError = true;
            return null;
          }
        }

        async function queryVoltage(timeoutMs) {
          if (!pid0142Unsupported) {
            var vBusErr = false;
            var vResp = null;
            if (bleLoopActive && isConnected() && rawPauseCount === 0) {
              try {
                var raw = await sendCommandUnlocked(formatCmd('0142'), Math.max(timeoutMs || 1600, 1800));
                if (isElmErrorLine(raw)) {
                  vBusErr = true;
                  hadBusError = true;
                } else {
                  vResp = raw;
                }
              } catch (_) {
                vBusErr = true;
                hadBusError = true;
              }
            }
            var vHex = parseElmPidResponse('4142', vResp);
            if (vHex && vHex.length >= 4) {
              var a = parseInt(vHex.slice(0, 2), 16);
              var b = parseInt(vHex.slice(2, 4), 16);
              if (Number.isFinite(a) && Number.isFinite(b)) {
                bleData.voltageV = roundTo(clamp((a * 256 + b) / 1000, 5, 20), 2);
                pid0142FailCount = 0;
                return true;
              }
            }
            if (vResp !== null && !vBusErr) {
              pid0142FailCount += 1;
              if (pid0142FailCount >= 2) pid0142Unsupported = true;
            }
          }

          var atrvResp = await queryPid('ATRV', 1400);
          var parsedVolt = parseVoltageResponse(atrvResp);
          if (parsedVolt !== null) {
            bleData.voltageV = parsedVolt;
            return true;
          }
          return false;
        }

        var cycleCmds = buildCycleCommands(activeTab, pollCycleCount, activePids);
        var firstTimeout = isKLineProtocol ? 2800 : (pollCycleCount === 0 ? 4000 : 2200);

        for (var i = 0; i < cycleCmds.length; i++) {
          if (!bleLoopActive || !isConnected() || rawPauseCount > 0) break;
          var base = cycleCmds[i];
          var cmd = formatCmd(base);
          var tMs = isKLineProtocol ? 2800 : (i === 0 ? firstTimeout : 2000);

          if (base === '010C') {
            var rpmResp = await queryPid(cmd, tMs);
            var rpmHex = parseElmPidResponse('410C', rpmResp);
            if (rpmHex && rpmHex.length >= 4) {
              var a = parseInt(rpmHex.slice(0, 2), 16);
              var b = parseInt(rpmHex.slice(2, 4), 16);
              if (Number.isFinite(a) && Number.isFinite(b)) {
                bleData.rpm = Math.round(clamp((a * 256 + b) / 4, 0, 9500));
                hadCycleData = true;
              }
            }
          } else if (base === '010D') {
            var spdResp = await queryPid(cmd, tMs);
            var spdHex = parseElmPidResponse('410D', spdResp);
            if (spdHex && spdHex.length >= 2) {
              var sa = parseInt(spdHex.slice(0, 2), 16);
              if (Number.isFinite(sa)) {
                bleData.speed = clamp(sa, 0, 280);
                hadCycleData = true;
              }
            }
          } else if (base === '010B') {
            var mapResp = await queryPid(cmd, tMs);
            var mapHex = parseElmPidResponse('410B', mapResp);
            if (mapHex && mapHex.length >= 2) {
              var mapKpa = parseInt(mapHex.slice(0, 2), 16);
              if (Number.isFinite(mapKpa)) {
                bleData.mapKpa = clamp(mapKpa, 15, 340);
                if (!baroCalibrated && bleData.speed === 0 && bleData.rpm < 950 && mapKpa >= 85 && mapKpa <= 105) {
                  var isDiesel = !E46.Garage || E46.Garage.getCapabilities().fuelType === 'diesel';
                  if (isDiesel || bleData.rpm === 0) {
                    ambientBaroKpa = mapKpa;
                    baroCalibrated = true;
                    pushElmLog('Baro auto-zero (MAP) -> ' + mapKpa + ' kPa');
                  }
                }
                bleData.boostBar = roundTo((bleData.mapKpa - ambientBaroKpa) / 100, 3);
                hadCycleData = true;

                if (!turboAutoSignaled && bleData.mapKpa >= 118 && E46.Garage && E46.Garage.applyObdDiscovery) {
                  turboAutoSignaled = true;
                  E46.Garage.applyObdDiscovery({ detectedTurbo: true }).catch(function () {});
                }

                var hasTurbo = !E46.Garage || E46.Garage.getCapabilities().hasTurbo;
                if (
                  hasTurbo &&
                  AudioEngine.isAutoBovEnabled() &&
                  prevBleBoostBar >= 0.72 &&
                  prevBleBoostBar - bleData.boostBar >= 0.42
                ) {
                  var now = Date.now();
                  if (now - lastAutoBovTriggerMs > 900) {
                    lastAutoBovTriggerMs = now;
                    AudioEngine.playBlowOff();
                  }
                }
                prevBleBoostBar = bleData.boostBar;
              }
            }
          } else if (base === '0110') {
            var mafResp = await queryPid(cmd, isKLineProtocol ? tMs : Math.min(tMs, 1800));
            var mafHex = parseElmPidResponse('4110', mafResp);
            if (mafHex && mafHex.length >= 4) {
              var ma = parseInt(mafHex.slice(0, 2), 16);
              var mb = parseInt(mafHex.slice(2, 4), 16);
              if (Number.isFinite(ma) && Number.isFinite(mb)) {
                bleData.mafGs = roundTo(clamp((ma * 256 + mb) / 100, 0, 350), 1);
                hadCycleData = true;
              }
            }
          } else if (base === '0105') {
            var ectResp = await queryPid(cmd, isKLineProtocol ? tMs : Math.min(tMs, 1800));
            var ectHex = parseElmPidResponse('4105', ectResp);
            if (ectHex && ectHex.length >= 2) {
              var ea = parseInt(ectHex.slice(0, 2), 16);
              if (Number.isFinite(ea)) {
                bleData.coolantC = clamp(ea - 40, -40, 160);
                hadCycleData = true;
              }
            }
          } else if (base === '0142') {
            var ok = await queryVoltage(tMs);
            if (ok) hadCycleData = true;
          }
        }

        pollCycleCount += 1;

        if (hadCycleData) {
          consecutiveBusErrors = 0;
          bleData.loadEst = computeLoadEstimate(bleData.rpm, bleData.mafGs, bleData.boostBar, bleData.mapKpa);
          emitTelemetry({
            timestamp: Date.now(),
            rpm: bleData.rpm,
            speed: bleData.speed,
            boostBar: bleData.boostBar,
            mapKpa: bleData.mapKpa,
            coolantC: bleData.coolantC,
            mafGs: bleData.mafGs,
            voltageV: bleData.voltageV,
            loadEst: bleData.loadEst,
            source: 'ble',
            demoFaults: { boostLeak: false }
          });
        } else if (hadBusError) {
          consecutiveBusErrors += 1;
          if (consecutiveBusErrors >= 3) {
            await recoverBus();
          }
        }
      });

      if (bleLoopActive && isConnected() && rawPauseCount === 0) {
        var baseDelay = activeTab === 'drag' ? 15 : 30;
        scheduleNextPoll(isKLineProtocol ? Math.max(baseDelay, 80) : baseDelay);
      }
    }

    function scheduleNextPoll(delayMs) {
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
      pollTimer = setTimeout(function () {
        pollTimer = null;
        runPollCycle();
      }, delayMs);
    }

    function cleanupBleHandles(keepReconnectDevice) {
      bleLoopActive = false;
      pid0142FailCount = 0;
      pid0142Unsupported = false;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      abortPendingCommand('BLE disconnected');
      rxBuffer = '';

      if (notifyChar) {
        try {
          notifyChar.removeEventListener('characteristicvaluechanged', handleBleCharacteristicChanged);
          if (typeof notifyChar.stopNotifications === 'function') {
            notifyChar.stopNotifications().catch(function () {});
          }
        } catch (_) {}
        notifyChar = null;
      }
      writeChar = null;

      if (bleDevice) {
        try {
          bleDevice.removeEventListener('gattserverdisconnected', onGattDisconnected);
        } catch (_) {}
        if (!keepReconnectDevice) {
          bleDevice = null;
        }
      }

      if (bleServer && bleServer.connected) {
        try { bleServer.disconnect(); } catch (_) {}
      }
      bleServer = null;
    }

    async function attemptReconnect() {
      if (manualDisconnect || demoMode || !lastConnectedDevice) return;
      if (reconnectAttempts >= 3) {
        updateStatus({
          status: 'error',
          message: 'Spojení s OBD adaptérem ztraceno (zkuste Připojit znovu)'
        });
        return;
      }
      reconnectAttempts += 1;
      var delayMs = reconnectAttempts * 2000;
      updateStatus({
        status: 'connecting',
        message: 'Výpadek BLE — automatický reconnect (' + reconnectAttempts + '/3)...'
      });

      reconnectTimer = setTimeout(async function () {
        reconnectTimer = null;
        if (manualDisconnect || demoMode || !lastConnectedDevice) return;
        try {
          await setupGattSession(lastConnectedDevice, true);
          reconnectAttempts = 0;
        } catch (_) {
          attemptReconnect();
        }
      }, delayMs);
    }

    function onGattDisconnected() {
      var wasConnected = connectionState.status === 'connected';
      cleanupBleHandles(true);
      if (wasConnected && !demoMode && !manualDisconnect) {
        attemptReconnect();
      }
    }

    function buildProtocolCandidates(pref) {
      var cAuto = { label: 'Auto (ATSP0)', protoCmd: 'ATSP0', header: null, wakeup: null, setupCmds: ['ATSP0'], timeoutMs: 10000, needsReset: false };
      var cCan11 = { label: 'CAN 11-bit 500k (ATSP6)', protoCmd: 'ATSP6', header: null, wakeup: null, setupCmds: ['ATSP6'], timeoutMs: 4500, needsReset: false };
      var cCan11Phys = { label: 'CAN 11-bit fyzický (ATSP6 · 7E0)', protoCmd: 'ATSP6', header: '7E0', wakeup: null, setupCmds: ['ATSP6', 'ATSH 7E0'], timeoutMs: 4500, needsReset: true };
      var cCan29 = { label: 'CAN 29-bit 500k (ATSP7)', protoCmd: 'ATSP7', header: null, wakeup: null, setupCmds: ['ATSP7'], timeoutMs: 4500, needsReset: false };
      var cKwpFast = { label: 'KWP2000 Fast (ATSP5 · BMW E46/PSA)', protoCmd: 'ATSP5', header: null, wakeup: null, setupCmds: ['ATAL', 'ATKW0', 'ATST96', 'ATSP5'], timeoutMs: 8500, needsReset: true };
      var cIso9141 = { label: 'ISO 9141-2 5-baud (ATSP3 · Suzuki/VW/BMW)', protoCmd: 'ATSP3', header: null, wakeup: null, setupCmds: ['ATST96', 'ATSP3'], timeoutMs: 9500, needsReset: true };
      var cKwp5 = { label: 'KWP2000 5-baud (ATSP4 · starší VW/PSA)', protoCmd: 'ATSP4', header: null, wakeup: null, setupCmds: ['ATAL', 'ATKW0', 'ATST96', 'ATSP4'], timeoutMs: 9500, needsReset: true };
      var cBmwDde = {
        label: 'BMW E46 DDE 5.0 fyzický (ATSP5 · 81 12 F1)',
        protoCmd: 'ATSP5',
        header: '81 12 F1',
        wakeup: '81 12 F1 3E',
        setupCmds: ['ATAL', 'ATKW0', 'ATST96', 'ATSP5', 'ATWM 81 12 F1 3E', 'ATSH 81 12 F1', 'ATIIA 12'],
        timeoutMs: 8500,
        needsReset: true
      };

      if (pref === '6') return [cCan11, cCan11Phys, cCan29, Object.assign({}, cAuto, { timeoutMs: 8000 })];
      if (pref === '7') return [cCan29, cCan11, Object.assign({}, cAuto, { timeoutMs: 8000 })];
      if (pref === '5') return [Object.assign({}, cKwpFast, { timeoutMs: 9000 }), cBmwDde, cIso9141];
      if (pref === '3') return [Object.assign({}, cIso9141, { timeoutMs: 10000 }), cKwp5, cKwpFast];
      if (pref === '4') return [Object.assign({}, cKwp5, { timeoutMs: 10000 }), cKwpFast, cIso9141];
      if (pref === 'bmw-dde') return [Object.assign({}, cBmwDde, { timeoutMs: 9000 }), cKwpFast, cIso9141];
      return [Object.assign({}, cKwpFast, { timeoutMs: 6500 }), cAuto, cCan11, cCan29, cIso9141, cKwp5, cCan11Phys, cBmwDde];
    }

    async function resetElmToStandardMode() {
      await sendCommandUnlocked('ATD', 1500).catch(function () {});
      await sendCommandUnlocked('ATE0', 1500).catch(function () {});
      await sendCommandUnlocked('ATL0', 1500).catch(function () {});
      await sendCommandUnlocked('ATS0', 1500).catch(function () {});
      await sendCommandUnlocked('ATH0', 1500).catch(function () {});
      await sendCommandUnlocked('ATAT1', 1500).catch(function () {});
      await sendCommandUnlocked('ATST64', 1500).catch(function () {});
      customHeaderDirty = false;
    }

    async function runElmInitSequence() {
      elmLog = [];
      ecuConnected = false;
      adapterVersion = '';
      activeProtocolName = '';
      activeProtocolNum = '';
      activeProtocolCmd = 'ATSP0';
      activeProtocolHeader = null;
      activeProtocolWakeup = null;
      customHeaderDirty = false;
      isKLineProtocol = false;
      useSingleRespSuffix = false;
      ambientBaroKpa = ATMOSPHERIC_KPA;
      baroCalibrated = false;

      await enqueueMutex(async function () {
        updateStatus({ message: 'Inicializace ELM327 (ATZ)...' });
        var rZ = await sendCommandUnlocked('ATZ', 3500).catch(function (e) { return 'ERR: ' + (e && e.message || e); });
        pushElmLog('ATZ -> ' + (rZ || 'prázdná'));
        var rZUpper = String(rZ || '').toUpperCase();
        if (!rZUpper || rZUpper.indexOf('STOPPED') !== -1 || rZUpper.indexOf('ERR:') === 0) {
          await new Promise(function (r) { setTimeout(r, 350); });
          var rZ2 = await sendCommandUnlocked('ATZ', 3500).catch(function (e) { return 'ERR: ' + (e && e.message || e); });
          pushElmLog('ATZ (retry) -> ' + (rZ2 || 'prázdná'));
        }
        await new Promise(function (r) { setTimeout(r, 550); });

        var rI = await sendCommandUnlocked('ATI', 1800).catch(function () { return ''; });
        if (rI) {
          adapterVersion = String(rI).split('\n')[0].trim().slice(0, 32);
          pushElmLog('ATI -> ' + adapterVersion);
        }

        var coreSteps = [
          ['ATE0', 1500],
          ['ATL0', 1500],
          ['ATS0', 1500],
          ['ATH0', 1500]
        ];
        for (var i = 0; i < coreSteps.length; i++) {
          updateStatus({ message: 'Konfigurace ELM327 (' + coreSteps[i][0] + ')...' });
          var rc = await sendCommandUnlocked(coreSteps[i][0], coreSteps[i][1]).catch(function (e) { return 'ERR: ' + (e && e.message || e); });
          if (rc && rc !== 'OK') pushElmLog(coreSteps[i][0] + ' -> ' + rc);
        }

        // Best-effort adaptive timing without KWP-only commands so CAN auto-search stays clean
        await sendCommandUnlocked('ATAT1', 1500).catch(function () { return ''; });
        await sendCommandUnlocked('ATST64', 1500).catch(function () { return ''; });

        var rV = await sendCommandUnlocked('ATRV', 1500).catch(function () { return ''; });
        var parsedV = parseVoltageResponse(rV);
        if (parsedV !== null) {
          bleData.voltageV = parsedV;
          pushElmLog('ATRV -> ' + parsedV.toFixed(1) + ' V');
        } else if (rV) {
          pushElmLog('ATRV -> ' + rV);
        }
      });
    }

    async function probeProtocolCandidate(cand) {
      updateStatus({ message: 'Zkouším protokol: ' + cand.label + '...' });
      if (customHeaderDirty) {
        await resetElmToStandardMode();
      }
      await sendCommandUnlocked('ATPC', 1200).catch(function () { return ''; });
      await new Promise(function (r) { setTimeout(r, 120); });

      for (var i = 0; i < cand.setupCmds.length; i++) {
        await sendCommandUnlocked(cand.setupCmds[i], 2000).catch(function () { return ''; });
      }
      if (cand.needsReset || cand.header) {
        customHeaderDirty = true;
      }

      var resp0100 = await sendCommandUnlocked('0100', cand.timeoutMs).catch(function (e) {
        return 'ERR: ' + (e && e.message || 'timeout');
      });
      pushElmLog(cand.label + ' 0100 -> ' + (resp0100 || 'prázdná'));

      var list00 = parseSupportedPidBitmask('0100', resp0100);
      if (list00) {
        return { ok: true, list00: list00, resp0100: resp0100, cand: cand };
      }

      var upper = String(resp0100 || '').toUpperCase();
      var hardFail =
        !upper ||
        upper.indexOf('ERR:') === 0 ||
        upper.indexOf('UNABLE TO CONNECT') !== -1 ||
        upper.indexOf('CAN ERROR') !== -1 ||
        (upper.indexOf('BUS INIT') !== -1 && (upper.indexOf('ERROR') !== -1 || upper.indexOf('OK') === -1));

      // Some older K-Line / Euro 3 ECUs return NO DATA or 7F on 0100 but still answer live RPM (010C) or coolant (0105)
      if (!hardFail) {
        var resp010C = await sendCommandUnlocked('010C', 3500).catch(function () { return ''; });
        pushElmLog(cand.label + ' 010C -> ' + (resp010C || 'prázdná'));
        if (parseElmPidResponse('410C', resp010C)) {
          return { ok: true, list00: null, resp0100: '', cand: cand };
        }
        var resp0105 = await sendCommandUnlocked('0105', 3500).catch(function () { return ''; });
        pushElmLog(cand.label + ' 0105 -> ' + (resp0105 || 'prázdná'));
        if (parseElmPidResponse('4105', resp0105)) {
          return { ok: true, list00: null, resp0100: '', cand: cand };
        }
      }
      return { ok: false, list00: null, resp0100: resp0100, cand: cand };
    }

    async function runObdDiscovery() {
      var supportedSet = new Set();
      var vin = null;
      var fuelType = null;
      useSingleRespSuffix = false;
      ecuConnected = false;
      activeProtocolName = '';
      activeProtocolNum = '';
      isKLineProtocol = false;

      var candidates = buildProtocolCandidates(preferredProtocol);
      var hit = null;

      await enqueueMutex(async function () {
        for (var i = 0; i < candidates.length; i++) {
          var res = await probeProtocolCandidate(candidates[i]);
          if (res.ok) {
            hit = res;
            break;
          }
        }

        if (!hit) {
          // Reset custom header cleanly so adapter stays in default auto state
          await resetElmToStandardMode();
          await sendCommandUnlocked('ATSP0', 1500).catch(function () {});
          activeProtocolCmd = 'ATSP0';
          activeProtocolHeader = null;
          activeProtocolWakeup = null;
          activeProtocolName = 'Bez odpovědi ECU';
          pushElmLog('ECU neodpověděla na žádný zkoušený protokol.');
          return;
        }

        ecuConnected = true;
        activeProtocolCmd = hit.cand.protoCmd;
        activeProtocolHeader = hit.cand.header;
        activeProtocolWakeup = hit.cand.wakeup || null;

        var dpnRaw = await sendCommandUnlocked('ATDPN', 1500).catch(function () { return ''; });
        var dpRaw = await sendCommandUnlocked('ATDP', 1500).catch(function () { return ''; });
        activeProtocolNum = String(dpnRaw || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(-1);
        activeProtocolName = String(dpRaw || hit.cand.label).split('\n')[0].trim().slice(0, 42);
        pushElmLog('Protokol: ' + (activeProtocolNum ? activeProtocolNum + ' · ' : '') + activeProtocolName);

        var numIsCan = /^[6789ABC]$/.test(activeProtocolNum);
        var numIsKLine = /^[345]$/.test(activeProtocolNum);
        isKLineProtocol = numIsKLine || (!numIsCan && (activeProtocolCmd === 'ATSP3' || activeProtocolCmd === 'ATSP4' || activeProtocolCmd === 'ATSP5'));

        // Enable single-response suffix '1' ONLY on CAN adapters that explicitly support it
        if (!isKLineProtocol) {
          var testResp = await sendCommandUnlocked('01001', 2000).catch(function () { return ''; });
          if (parseSupportedPidBitmask('0100', testResp)) {
            useSingleRespSuffix = true;
            pushElmLog('CAN suffix 01001: OK');
          }
        } else {
          useSingleRespSuffix = false;
        }

        if (hit.list00 && hit.list00.length > 0) {
          hit.list00.forEach(function (p) { supportedSet.add(p); });
          if (supportedSet.has('0120')) {
            var r20 = await sendCommandUnlocked(formatCmd('0120'), isKLineProtocol ? 3000 : 2400).catch(function () { return ''; });
            var l20 = parseSupportedPidBitmask('0120', r20);
            if (l20) l20.forEach(function (p) { supportedSet.add(p); });
          }
          if (supportedSet.has('0140')) {
            var r40 = await sendCommandUnlocked(formatCmd('0140'), isKLineProtocol ? 3000 : 2400).catch(function () { return ''; });
            var l40 = parseSupportedPidBitmask('0140', r40);
            if (l40) l40.forEach(function (p) { supportedSet.add(p); });
          }
        }

        // Ambient barometric pressure (Mode 01 PID 33) for accurate boost pressure
        if (supportedSet.size === 0 || supportedSet.has('0133')) {
          var r33 = await sendCommandUnlocked(formatCmd('0133'), 2600).catch(function () { return ''; });
          var hex33 = parseElmPidResponse('4133', r33);
          if (hex33 && hex33.length >= 2) {
            var baroKpa = parseInt(hex33.slice(0, 2), 16);
            if (Number.isFinite(baroKpa) && baroKpa >= 80 && baroKpa <= 108) {
              ambientBaroKpa = baroKpa;
              baroCalibrated = true;
              pushElmLog('Baro (0133) -> ' + baroKpa + ' kPa');
            }
          }
        }

        // Fuel type (Mode 01 PID 51)
        if (supportedSet.has('0151')) {
          var r51 = await sendCommandUnlocked(formatCmd('0151'), 2600).catch(function () { return ''; });
          var hex51 = parseElmPidResponse('4151', r51);
          if (hex51 && hex51.length >= 2) {
            var code = parseInt(hex51.slice(0, 2), 16);
            if (code === 1 || code === 17 || code === 20) fuelType = 'gasoline';
            else if (code === 4 || code === 19 || code === 21) fuelType = 'diesel';
          }
        }

        // VIN (Mode 09 PID 02)
        var rVin = await sendCommandUnlocked('0902', isKLineProtocol ? 4500 : 3500).catch(function () { return ''; });
        if (E46.Garage && typeof E46.Garage.parseObdVinResponse === 'function') {
          vin = E46.Garage.parseObdVinResponse(rVin);
        }
      });

      discoveredSupportedPids = supportedSet.size > 0 ? supportedSet : null;

      if (ecuConnected && E46.Garage && typeof E46.Garage.applyObdDiscovery === 'function') {
        await E46.Garage.applyObdDiscovery({
          supportedPids: discoveredSupportedPids ? Array.from(discoveredSupportedPids) : null,
          fuelType: fuelType,
          vin: vin
        });
      }
    }

    async function retryProtocolHandshake() {
      if (!isConnected()) {
        throw new Error('Nejprve připojte OBD-II BLE adaptér.');
      }
      rawPauseCount += 1;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      try {
        updateStatus({ status: 'connected', message: 'Opakuji hledání protokolu ECU...' });
        await runObdDiscovery();
        pollCycleCount = 0;
        consecutiveBusErrors = 0;
        pid0142FailCount = 0;
        pid0142Unsupported = false;
        if (ecuConnected) {
          if (E46.Telemetry && E46.Telemetry.resetPeaks) E46.Telemetry.resetPeaks();
          if (E46.GForce && E46.GForce.resetForSession) E46.GForce.resetForSession(); else if (E46.GForce && E46.GForce.resetPeaks) E46.GForce.resetPeaks();
          bleLoopActive = running;
          updateStatus({
            status: 'connected',
            message: 'Připojeno · ' + (adapterVersion || connectionState.deviceName) + (activeProtocolName ? ' · ' + activeProtocolName : '')
          });
        } else {
          bleLoopActive = false;
          updateStatus({
            status: 'connected',
            message: 'Adaptér připojen (' + (adapterVersion || connectionState.deviceName) + ', ' + bleData.voltageV.toFixed(1) + ' V), ale ECU neodpověděla na CAN ani K-Line. Zkontrolujte polohu klíčku 2 / motor a ELM log níže.'
          });
        }
      } finally {
        rawPauseCount = Math.max(0, rawPauseCount - 1);
        if (rawPauseCount === 0 && ecuConnected && bleLoopActive && isConnected()) {
          scheduleNextPoll(60);
        }
      }
    }

    function setPreferredProtocol(proto) {
      var val = typeof proto === 'string' && VALID_OBD_PROTOS.has(proto) ? proto : 'auto';
      preferredProtocol = val;
      savePreferredProtocol(val);
      updateStatus({ preferredProtocol: val });
    }

    function getPreferredProtocol() {
      return preferredProtocol;
    }

    function getProtocolInfo() {
      return {
        ecuConnected: ecuConnected,
        protocolCmd: activeProtocolCmd,
        protocolNum: activeProtocolNum,
        protocolName: activeProtocolName,
        protocolNum: activeProtocolNum,
        adapterVersion: adapterVersion,
        isKLine: isKLineProtocol,
        preferredProtocol: preferredProtocol,
        baroKpa: ambientBaroKpa,
        elmLog: elmLog.slice()
      };
    }

    async function readObdVinManual() {
      if (!isConnected()) {
        throw new Error('Nejprve připojte OBD-II BLE adaptér.');
      }
      var raw = await sendRawCommand('0902', 4500);
      var vin = E46.Garage && E46.Garage.parseObdVinResponse ? E46.Garage.parseObdVinResponse(raw) : null;
      if (!vin) {
        throw new Error('Jednotka auta nevrátila VIN přes Mode 0902 (starší vozy zadejte ručně).');
      }
      return vin;
    }

    async function setupGattSession(device, isReconnect) {
      bleData = {
        rpm: 0,
        speed: 0,
        mapKpa: ATMOSPHERIC_KPA,
        boostBar: 0,
        coolantC: 0,
        mafGs: 0,
        voltageV: bleData.voltageV || 12.6,
        loadEst: 0
      };
      prevBleBoostBar = 0;
      if (E46.Telemetry && E46.Telemetry.resetPeaks) E46.Telemetry.resetPeaks();
      if (E46.GForce && E46.GForce.resetForSession) E46.GForce.resetForSession(); else if (E46.GForce && E46.GForce.resetPeaks) E46.GForce.resetPeaks();

      bleDevice = device;
      lastConnectedDevice = device;
      bleDevice.addEventListener('gattserverdisconnected', onGattDisconnected);
      var deviceName = device.name || 'OBD-II BLE';
      updateStatus({
        status: 'connecting',
        deviceName: deviceName,
        message: (isReconnect ? 'Obnovuji GATT (' : 'Připojování GATT (') + deviceName + ')...'
      });

      bleServer = await device.gatt.connect();

      var matchedService = null;
      var matchedProfile = null;
      for (var i = 0; i < BLE_PROFILES.length; i++) {
        try {
          matchedService = await bleServer.getPrimaryService(BLE_PROFILES[i].service);
          matchedProfile = BLE_PROFILES[i];
          break;
        } catch (_) {}
      }

      if (!matchedService || !matchedProfile) {
        throw new Error('Nepodporovaný GATT profil BLE adaptéru.');
      }

      notifyChar = await matchedService.getCharacteristic(matchedProfile.notify);
      writeChar = matchedProfile.write === matchedProfile.notify
        ? notifyChar
        : await matchedService.getCharacteristic(matchedProfile.write);

      notifyChar.addEventListener('characteristicvaluechanged', handleBleCharacteristicChanged);
      await notifyChar.startNotifications();

      await runElmInitSequence();
      await runObdDiscovery();

      pollCycleCount = 0;
      consecutiveBusErrors = 0;
      pid0142FailCount = 0;
      pid0142Unsupported = false;
      turboAutoSignaled = false;
      bleLoopActive = running && ecuConnected;

      if (ecuConnected) {
        if (E46.Telemetry && E46.Telemetry.resetPeaks) E46.Telemetry.resetPeaks();
        if (E46.GForce && E46.GForce.resetForSession) E46.GForce.resetForSession(); else if (E46.GForce && E46.GForce.resetPeaks) E46.GForce.resetPeaks();
        updateStatus({
          status: 'connected',
          deviceName: deviceName,
          message: 'Připojeno · ' + (adapterVersion || deviceName) + (activeProtocolName ? ' · ' + activeProtocolName : '')
        });
        if (running && rawPauseCount === 0) {
          scheduleNextPoll(isKLineProtocol ? 80 : 40);
        }
      } else {
        updateStatus({
          status: 'connected',
          deviceName: deviceName,
          message: 'Adaptér připojen (' + (adapterVersion || deviceName) + ', ' + bleData.voltageV.toFixed(1) + ' V), ale ECU neodpověděla na CAN ani K-Line. Zkontrolujte polohu klíčku 2 / motor a ELM log níže.'
        });
        emitTelemetry({
          timestamp: Date.now(),
          rpm: 0,
          speed: 0,
          boostBar: 0,
          mapKpa: ATMOSPHERIC_KPA,
          coolantC: bleData.coolantC,
          mafGs: 0,
          voltageV: bleData.voltageV,
          loadEst: 0,
          source: 'ble',
          demoFaults: { boostLeak: false }
        });
      }
    }

    async function connectBLE() {
      if (connectInProgress) throw new Error('Připojování k OBD adaptéru již probíhá.');
      if (typeof navigator === 'undefined' || !navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== 'function') {
        var msg = 'Web Bluetooth není dostupné (na iPhonu použijte prohlížeč Bluefy nebo WebBLE).';
        updateStatus({ status: 'error', message: msg });
        throw new Error(msg);
      }

      manualDisconnect = false;
      reconnectAttempts = 0;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }

      connectInProgress = true;
      var wasDemo = demoMode;
      cleanupBleHandles(false);
      updateStatus({
        status: 'connecting',
        deviceName: 'OBD-II BLE',
        message: 'Vyberte OBD-II BLE adaptér...'
      });

      var optionalServices = BLE_PROFILES.map(function (p) { return p.service; });
      var device;
      try {
        try {
          device = await navigator.bluetooth.requestDevice({
            filters: [
              { services: [BLE_PROFILES[0].service] },
              { services: [BLE_PROFILES[1].service] },
              { services: [BLE_PROFILES[2].service] },
              { namePrefix: 'Veepeak' },
              { namePrefix: 'OBD' },
              { namePrefix: 'Vgate' },
              { namePrefix: 'iCar' },
              { namePrefix: 'ELM' }
            ],
            optionalServices: optionalServices
          });
        } catch (err) {
          if (err && err.name === 'TypeError') {
            device = await navigator.bluetooth.requestDevice({
              acceptAllDevices: true,
              optionalServices: optionalServices
            });
          } else {
            throw err;
          }
        }
      } catch (err) {
        connectInProgress = false;
        if (err && (err.name === 'NotFoundError' || err.name === 'AbortError')) {
          if (wasDemo && E46.DemoSim) {
            demoMode = true;
            updateStatus({
              status: 'demo',
              deviceName: 'Demo simulátor',
              message: 'Výběr BLE zrušen — pokračuje Demo režim'
            });
            if (running) E46.DemoSim.start();
          } else {
            updateStatus({ status: 'error', message: 'Výběr Bluetooth adaptéru zrušen' });
          }
        } else {
          if (wasDemo && E46.DemoSim) {
            demoMode = false;
            E46.DemoSim.stop();
          }
          updateStatus({
            status: 'error',
            message: 'BLE chyba: ' + (err && err.message ? err.message : 'nepodařilo se otevřít výběr zařízení')
          });
        }
        throw err;
      }

      try {
        if (E46.DemoSim) E46.DemoSim.stop();
        demoMode = false;
        await setupGattSession(device, false);
      } catch (err) {
        cleanupBleHandles(false);
        demoMode = false;
        updateStatus({
          status: 'error',
          message: 'Chyba inicializace OBD BLE: ' + (err && err.message ? err.message : 'neznámá chyba')
        });
        throw err;
      } finally {
        connectInProgress = false;
      }
    }

    function disconnectBLE() {
      manualDisconnect = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      discoveredSupportedPids = null;
      cleanupBleHandles(false);

      if (E46.DemoSim) {
        demoMode = true;
        updateStatus({
          status: 'demo',
          deviceName: 'Demo simulátor',
          message: 'BLE odpojeno — aktivní Demo režim'
        });
        if (running) E46.DemoSim.start();
      } else {
        demoMode = false;
        updateStatus({
          status: 'error',
          deviceName: 'OBD-II BLE',
          message: 'BLE odpojeno'
        });
      }
    }

    function isConnected() {
      return Boolean(bleServer && bleServer.connected && writeChar && notifyChar && connectionState.status === 'connected');
    }

    function setDemoMode(enabled) {
      var next = Boolean(enabled);
      if (next && !E46.DemoSim) return;
      if (next && isConnected()) {
        disconnectBLE();
        return;
      }
      demoMode = next;
      if (demoMode) {
        updateStatus({
          status: 'demo',
          deviceName: 'Demo simulátor',
          message: 'Demo režim aktivní (offline simulátor)'
        });
        if (running && E46.DemoSim) E46.DemoSim.start();
      } else {
        if (E46.DemoSim) E46.DemoSim.stop();
        if (!isConnected()) {
          updateStatus({
            status: 'error',
            deviceName: 'OBD-II BLE',
            message: 'Demo vypnuto — připojte OBD-II BLE adaptér'
          });
        }
      }
    }

    function emitExternalFrame(frame) {
      if (!running || !demoMode || isConnected()) return;
      emitTelemetry(frame);
    }

    function start() {
      if (running) return;
      running = true;
      if (!E46.DemoSim && demoMode) {
        demoMode = false;
        updateStatus({ status: 'error', deviceName: 'OBD-II BLE', message: 'Připojte OBD-II BLE adaptér' });
      } else {
        updateStatus({});
      }
      if (isConnected()) {
        bleLoopActive = true;
        scheduleNextPoll(30);
      } else if (demoMode && E46.DemoSim) {
        E46.DemoSim.start();
      }
    }

    function stop() {
      running = false;
      bleLoopActive = false;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (E46.DemoSim) E46.DemoSim.stop();
    }

    function simCall(method, arg) {
      if (E46.DemoSim && typeof E46.DemoSim[method] === 'function') {
        return E46.DemoSim[method](arg);
      }
      return undefined;
    }

    return {
      connectBLE: connectBLE,
      disconnectBLE: disconnectBLE,
      sendRawCommand: sendRawCommand,
      readObdVinManual: readObdVinManual,
      retryProtocolHandshake: retryProtocolHandshake,
      setPreferredProtocol: setPreferredProtocol,
      getPreferredProtocol: getPreferredProtocol,
      getProtocolInfo: getProtocolInfo,
      isConnected: isConnected,
      getConnectionState: getConnectionState,
      setWakeLock: setWakeLock,
      setDemoMode: setDemoMode,
      isDemoMode: function () { return demoMode && Boolean(E46.DemoSim); },
      isRunning: function () { return running; },
      emitExternalFrame: emitExternalFrame,
      updateStatus: updateStatus,
      setDemoControlMode: function (m) { return simCall('setControlMode', m); },
      setDemoManualValues: function (v) { return simCall('setManualValues', v); },
      startDemoLaunch: function () { return simCall('startLaunch'); },
      stopDemoLaunch: function () { return simCall('stopLaunch'); },
      triggerShiftLightTest: function () { return simCall('triggerShiftLightTest'); },
      triggerBlowOffTest: function () { return simCall('triggerBlowOffTest'); },
      triggerTempTest: function (m) { return simCall('triggerTempTest', m); },
      triggerBoostLeakTest: function (a) { return simCall('triggerBoostLeakTest', a); },
      triggerDtcSimulation: function () { return simCall('triggerDtcSimulation'); },
      getDemoDtcs: function () { return simCall('getDemoDtcs') || []; },
      clearDemoDtcs: function () { return simCall('clearDemoDtcs'); },
      onTelemetry: onTelemetry,
      onStatus: onStatus,
      setActiveTab: setActiveTab,
      setActivePids: setActivePids,
      start: start,
      stop: stop
    };
  })();

  E46.Audio = AudioEngine;
  E46.Core = CoreEngine;
})(window);
