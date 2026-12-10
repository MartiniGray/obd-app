(function (global) {
  'use strict';

  const E46 = (global.E46 = global.E46 || {});

  // ---------------------------------------------------------------------------
  // Constants & BMW E46 318d M47N Hardware / BLE Specs
  // ---------------------------------------------------------------------------
  const BLE_SERVICE_UUID = '0000fff0-0000-1000-8000-00805f9b34fb';
  const BLE_NOTIFY_UUID = '0000fff1-0000-1000-8000-00805f9b34fb';
  const BLE_WRITE_UUID = '0000fff2-0000-1000-8000-00805f9b34fb';

  const GEAR_RATIOS = [5.09, 2.80, 1.76, 1.25, 1.00];
  const FINAL_DRIVE = 2.56;
  const TIRE_CIRCUMFERENCE_M = 1.98; // 205/55 R16
  const ATMOSPHERIC_KPA = 101.325;

  function clamp(val, min, max) {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
  }

  function roundTo(val, decimals) {
    const f = Math.pow(10, decimals);
    return Math.round(val * f) / f;
  }

  // ---------------------------------------------------------------------------
  // 1) window.E46.Audio - Web Audio API Engine (iOS Safari safe)
  // ---------------------------------------------------------------------------
  const AudioEngine = (function () {
    let ctx = null;
    let noiseBuffer = null;
    let muted = false;
    let autoBovEnabled = true;

    let lastShiftBeepAt = 0;
    let lastBovAt = 0;
    let lastWarnAt = 0;
    let lastCritAt = 0;

    function getOrCreateContext() {
      if (ctx) return ctx;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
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
      const durationSec = 0.85;
      const length = Math.floor(audioCtx.sampleRate * durationSec);
      const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      noiseBuffer = buffer;
      return noiseBuffer;
    }

    function unlock() {
      try {
        const audioCtx = getOrCreateContext();
        if (!audioCtx || audioCtx.state === 'closed') return false;

        if (audioCtx.state !== 'running' && typeof audioCtx.resume === 'function') {
          audioCtx.resume().catch(() => {});
        }

        // Silent 1-sample pulse unlocks iOS Safari hardware audio path safely
        const buffer = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
        const source = audioCtx.createBufferSource();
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
      const audioCtx = getOrCreateContext();
      if (!audioCtx || audioCtx.state === 'closed') return null;
      if (audioCtx.state !== 'running' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function playShiftBeep() {
      const nowMs = Date.now();
      if (nowMs - lastShiftBeepAt < 450) return;
      const audioCtx = readyContext();
      if (!audioCtx) return;
      lastShiftBeepAt = nowMs;

      try {
        const t0 = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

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
      } catch (_) {
        // Ignore Safari interrupted audio node errors
      }
    }

    function playBlowOff() {
      const nowMs = Date.now();
      if (nowMs - lastBovAt < 350) return;
      const audioCtx = readyContext();
      if (!audioCtx) return;
      lastBovAt = nowMs;

      try {
        const t0 = audioCtx.currentTime;
        const buf = ensureNoiseBuffer(audioCtx);

        // Layer 1: Turbo compressor flutter + modulated bandpass sweep
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;

        const bandpass = audioCtx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.Q.setValueAtTime(6.2, t0);
        bandpass.frequency.setValueAtTime(2950, t0);
        bandpass.frequency.exponentialRampToValueAtTime(880, t0 + 0.52);

        // LFO modulating bandpass center frequency for authentic BOV flutter
        const lfoFreq = audioCtx.createOscillator();
        const lfoFreqGain = audioCtx.createGain();
        lfoFreq.type = 'triangle';
        lfoFreq.frequency.setValueAtTime(27, t0);
        lfoFreq.frequency.linearRampToValueAtTime(16, t0 + 0.52);
        lfoFreqGain.gain.setValueAtTime(620, t0);
        lfoFreqGain.gain.exponentialRampToValueAtTime(140, t0 + 0.52);
        lfoFreq.connect(lfoFreqGain);
        lfoFreqGain.connect(bandpass.frequency);

        // Secondary amplitude flutter modulation isolated from master envelope
        const tremoloGain = audioCtx.createGain();
        tremoloGain.gain.setValueAtTime(0.84, t0);

        const lfoAmp = audioCtx.createOscillator();
        const lfoAmpDepth = audioCtx.createGain();
        lfoAmp.type = 'sine';
        lfoAmp.frequency.setValueAtTime(24, t0);
        lfoAmpDepth.gain.setValueAtTime(0.16, t0);
        lfoAmpDepth.gain.exponentialRampToValueAtTime(0.001, t0 + 0.54);
        lfoAmp.connect(lfoAmpDepth);
        lfoAmpDepth.connect(tremoloGain.gain);

        const ampGain = audioCtx.createGain();
        ampGain.gain.setValueAtTime(0.0001, t0);
        ampGain.gain.linearRampToValueAtTime(0.45, t0 + 0.018);
        ampGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.56);

        noise.connect(bandpass);
        bandpass.connect(tremoloGain);
        tremoloGain.connect(ampGain);
        ampGain.connect(audioCtx.destination);

        // Layer 2: Crisp initial valve crack / high-frequency air burst
        const hiss = audioCtx.createBufferSource();
        hiss.buffer = buf;
        const highpass = audioCtx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.setValueAtTime(3600, t0);
        const hissGain = audioCtx.createGain();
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
      } catch (_) {
        // Ignore audio scheduling errors
      }
    }

    function playWarningChime(severity) {
      const level = severity === 'crit' ? 'crit' : 'warn';
      const nowMs = Date.now();
      if (level === 'crit') {
        if (nowMs - lastCritAt < 2500) return;
      } else {
        if (nowMs - lastWarnAt < 4000) return;
      }

      const audioCtx = readyContext();
      if (!audioCtx) return;

      if (level === 'crit') {
        lastCritAt = nowMs;
      } else {
        lastWarnAt = nowMs;
      }

      try {
        const t0 = audioCtx.currentTime;
        if (level === 'crit') {
          [0, 0.14].forEach((offset, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(idx === 0 ? 920 : 740, t0 + offset);

            const filter = audioCtx.createBiquadFilter();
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
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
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
      } catch (_) {
        // Ignore audio scheduling errors
      }
    }

    function playCountdownBeep(isGo) {
      const go = Boolean(isGo);
      const audioCtx = readyContext();
      if (!audioCtx) return;

      try {
        const t0 = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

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
      } catch (_) {
        // Ignore audio scheduling errors
      }
    }

    function setAutoBov(enabled) {
      autoBovEnabled = Boolean(enabled);
    }

    function isAutoBovEnabled() {
      return autoBovEnabled;
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
    }

    function isMuted() {
      return muted;
    }

    return {
      unlock,
      playShiftBeep,
      playBlowOff,
      playWarningChime,
      playCountdownBeep,
      setAutoBov,
      isAutoBovEnabled,
      setMuted,
      isMuted
    };
  })();

  // ---------------------------------------------------------------------------
  // 2) window.E46.Core - Veepeak BLE ELM327 + M47N Demo Simulation Engine
  // ---------------------------------------------------------------------------
  const CoreEngine = (function () {
    const telemetryListeners = new Set();
    const statusListeners = new Set();

    // Connection & Wake Lock state
    let connectionState = {
      status: 'demo',
      deviceName: 'E46 M47N Demo',
      message: 'Demo režim aktivní (offline simulátor)',
      wakeLockActive: false
    };

    let running = false;
    let demoMode = true;
    let demoControlMode = 'auto'; // 'auto' | 'manual'

    // BLE handles
    let bleDevice = null;
    let bleServer = null;
    let notifyChar = null;
    let writeChar = null;
    let rxBuffer = '';
    let connectInProgress = false;
    const textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
    const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

    // Async command queue mutex
    let commandQueue = Promise.resolve();
    let pendingCommand = null; // { cmd, resolve, reject, timer }
    let rawPauseCount = 0;
    let pollTimer = null;
    let pollCycleCount = 0;
    let consecutiveKLineErrors = 0;
    let bleLoopActive = false;
    let pid0142FailCount = 0;
    let pid0142Unsupported = false;

    // Tab-aware PID prioritization state
    const VALID_TABS = new Set(['cockpit', 'alldata', 'drag', 'telemetry', 'diagnostics']);
    const PID_COMMAND_MAP = {
      rpm: ['010C1'],
      speed: ['010D1'],
      boostBar: ['010B1'],
      coolantC: ['01051'],
      mafGs: ['01101'],
      voltageV: ['01421'],
      gear: ['010C1', '010D1'],
      kw: ['010C1', '01101', '010B1'],
      nm: ['010C1', '01101', '010B1'],
      fuelL100: ['010C1', '010D1', '01101', '010B1']
    };
    let activeTab = 'cockpit';
    let activePids = ['rpm', 'gear', 'coolantC', 'boostBar', 'voltageV'];

    // Screen Wake Lock
    let wakeLockDesired = false;
    let wakeLockSentinel = null;
    let visibilityListenerBound = false;

    // Live BLE telemetry cache
    const bleData = {
      rpm: 780,
      speed: 0,
      mapKpa: 102,
      boostBar: 0.01,
      coolantC: 88,
      mafGs: 11.4,
      voltageV: 14.1,
      loadEst: 18
    };
    let prevBleBoostBar = 0.01;
    let lastAutoBovTriggerMs = 0;

    // Demo state & simulation timers
    let demoTimer = null;
    let demoTickLastMs = 0;
    let demoPhaseSec = 0;
    let demoDtcs = [];
    const demoFaults = {
      boostLeak: false
    };

    const demoData = {
      rpm: 820,
      speed: 0,
      boostBar: 0.02,
      mapKpa: 103.3,
      coolantC: 88,
      mafGs: 12.2,
      voltageV: 14.1,
      loadEst: 20
    };

    const manualValues = {
      rpm: 1800,
      speed: 62,
      boostBar: 0.55,
      coolantC: 88,
      mafGs: 36,
      voltageV: 14.1
    };

    // Active demo overrides / test sequences
    const launchState = {
      active: false,
      elapsedSec: 0,
      distanceM: 0,
      gearIndex: 0,
      speedKmh: 0,
      rpm: 950,
      shiftCutRemainingSec: 0,
      lastGearShifted: -1
    };

    const testOverrides = {
      shiftUntilMs: 0,
      bovUntilMs: 0,
      tempMode: 'normal', // 'normal' | 'cold' | 'overheat'
      coldRpmUntilMs: 0
    };

    // -------------------------------------------------------------------------
    // Status & Telemetry Emission
    // -------------------------------------------------------------------------
    function getConnectionState() {
      return {
        status: connectionState.status,
        deviceName: connectionState.deviceName,
        message: connectionState.message,
        wakeLockActive: connectionState.wakeLockActive
      };
    }

    function updateStatus(patch) {
      connectionState = {
        ...connectionState,
        ...patch
      };
      const snapshot = getConnectionState();
      statusListeners.forEach((cb) => {
        try {
          cb(snapshot);
        } catch (_) {
          // Isolate listener errors
        }
      });
    }

    function emitTelemetry(frame) {
      telemetryListeners.forEach((cb) => {
        try {
          cb(frame);
        } catch (_) {
          // Isolate listener errors
        }
      });
    }

    function onTelemetry(cb) {
      if (typeof cb !== 'function') return function () {};
      telemetryListeners.add(cb);
      return function unsubscribe() {
        telemetryListeners.delete(cb);
      };
    }

    function onStatus(cb) {
      if (typeof cb !== 'function') return function () {};
      statusListeners.add(cb);
      return function unsubscribe() {
        statusListeners.delete(cb);
      };
    }

    // -------------------------------------------------------------------------
    // Wake Lock API + visibilitychange re-acquire
    // -------------------------------------------------------------------------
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
        const sentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel = sentinel;
        sentinel.addEventListener('release', () => {
          if (wakeLockSentinel === sentinel) {
            wakeLockSentinel = null;
          }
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
      if (!wakeLockDesired) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        acquireWakeLockInternal();
      }
    }

    async function setWakeLock(enabled) {
      wakeLockDesired = Boolean(enabled);
      if (typeof document !== 'undefined' && !visibilityListenerBound) {
        document.addEventListener('visibilitychange', handleVisibilityChange);
        visibilityListenerBound = true;
      }

      if (wakeLockDesired) {
        return acquireWakeLockInternal();
      }

      if (wakeLockSentinel) {
        try {
          await wakeLockSentinel.release();
        } catch (_) {
          // Ignore release failures
        }
        wakeLockSentinel = null;
      }
      updateStatus({ wakeLockActive: false });
      return false;
    }

    // -------------------------------------------------------------------------
    // ELM327 / Veepeak BLE Transport & Command Queue Mutex
    // -------------------------------------------------------------------------
    function decodeBytes(dataView) {
      if (!dataView) return '';
      const bytes = new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength);
      if (textDecoder) {
        return textDecoder.decode(bytes);
      }
      let out = '';
      for (let i = 0; i < bytes.length; i++) {
        out += String.fromCharCode(bytes[i]);
      }
      return out;
    }

    function encodeAscii(str) {
      if (textEncoder) {
        return textEncoder.encode(str);
      }
      const arr = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) {
        arr[i] = str.charCodeAt(i) & 0xff;
      }
      return arr;
    }

    function cleanElmResponse(rawText, sentCmd) {
      const normalized = String(rawText || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n');
      const cmdUpper = String(sentCmd || '').trim().toUpperCase();
      const lines = normalized
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => {
          if (!line) return false;
          if (cmdUpper && line.toUpperCase() === cmdUpper) return false;
          return true;
        });
      return lines.join('\n');
    }

    function handleBleCharacteristicChanged(event) {
      const value = event && event.target && event.target.value;
      if (!value) return;

      const chunk = decodeBytes(value);
      if (!chunk) return;

      rxBuffer += chunk;

      // Split strictly on ELM327 '>' ready prompt
      while (pendingCommand) {
        const promptIndex = rxBuffer.indexOf('>');
        if (promptIndex === -1) break;

        const rawResponse = rxBuffer.slice(0, promptIndex);
        rxBuffer = rxBuffer.slice(promptIndex + 1);

        const active = pendingCommand;
        pendingCommand = null;
        clearTimeout(active.timer);
        active.resolve(cleanElmResponse(rawResponse, active.cmd));
      }

      // Guard against unbounded buffer growth if disconnected/noise arrives
      if (!pendingCommand && rxBuffer.length > 2048) {
        rxBuffer = rxBuffer.slice(-512);
      }
    }

    function abortPendingCommand(reason) {
      if (!pendingCommand) return;
      const active = pendingCommand;
      pendingCommand = null;
      clearTimeout(active.timer);
      active.reject(new Error(reason || 'BLE command aborted'));
    }

    function enqueueMutex(fn) {
      const run = () => fn();
      const next = commandQueue.then(run, run);
      commandQueue = next.catch(() => {});
      return next;
    }

    async function writeBleBytes(payload) {
      if (!writeChar) {
        throw new Error('BLE write characteristic unavailable');
      }
      // Chunk into 20-byte frames for universal BLE / iOS WebBLE MTU safety
      const chunkSize = 20;
      for (let offset = 0; offset < payload.length; offset += chunkSize) {
        const slice = payload.slice(offset, offset + chunkSize);
        if (typeof writeChar.writeValueWithoutResponse === 'function') {
          try {
            await writeChar.writeValueWithoutResponse(slice);
            continue;
          } catch (_) {
            // Fall through to writeValue
          }
        }
        if (typeof writeChar.writeValueWithResponse === 'function') {
          await writeChar.writeValueWithResponse(slice);
        } else {
          await writeChar.writeValue(slice);
        }
      }
    }

    function sendCommandUnlocked(cmd, timeoutMs) {
      return new Promise((resolve, reject) => {
        if (!bleServer || !bleServer.connected || !writeChar) {
          reject(new Error('Veepeak OBDCheck není připojen'));
          return;
        }
        if (pendingCommand) {
          reject(new Error('ELM327 command collision'));
          return;
        }

        const cleanCmd = String(cmd || '').trim();
        // Flush any orphaned trailing prompt fragments before issuing a new command
        rxBuffer = '';

        const cmdEntry = {
          cmd: cleanCmd,
          resolve,
          reject,
          timer: null
        };

        cmdEntry.timer = setTimeout(() => {
          if (pendingCommand === cmdEntry) {
            const partial = cleanElmResponse(rxBuffer, cleanCmd);
            rxBuffer = '';
            pendingCommand = null;
            reject(new Error(`Timeout příkazu ${cleanCmd}${partial ? ` (${partial})` : ''}`));
          }
        }, timeoutMs || 3500);

        pendingCommand = cmdEntry;

        const bytes = encodeAscii(cleanCmd + '\r');
        writeBleBytes(bytes).catch((err) => {
          if (pendingCommand === cmdEntry) {
            clearTimeout(cmdEntry.timer);
            pendingCommand = null;
            rxBuffer = '';
          }
          reject(err);
        });
      });
    }

    function sendRawCommand(cmd, timeoutMs = 4000) {
      rawPauseCount += 1;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }

      return enqueueMutex(async () => {
        return sendCommandUnlocked(cmd, timeoutMs);
      }).finally(() => {
        rawPauseCount = Math.max(0, rawPauseCount - 1);
        if (rawPauseCount === 0 && bleLoopActive && isConnected()) {
          scheduleNextPoll(40);
        }
      });
    }

    // -------------------------------------------------------------------------
    // ELM327 Response Parsers (M47N K-Line)
    // -------------------------------------------------------------------------
    function isElmErrorLine(response) {
      const upper = String(response || '').toUpperCase();
      return (
        upper.includes('UNABLE TO CONNECT') ||
        upper.includes('BUS INIT') ||
        upper.includes('BUS BUSY') ||
        upper.includes('FB ERROR') ||
        upper.includes('DATA ERROR') ||
        upper.includes('BUFFER FULL') ||
        upper.includes('CAN ERROR') ||
        upper.includes('STOPPED') ||
        upper.includes('ERROR') ||
        upper.trim() === '?'
      );
    }

    function extractCompactHexLines(response) {
      return String(response || '')
        .split('\n')
        .map((l) => l.trim().toUpperCase())
        .filter((l) => (
          l &&
          !l.includes('SEARCHING') &&
          !l.includes('NO DATA') &&
          !l.includes('ERROR') &&
          !l.includes('STOPPED') &&
          !l.includes('UNABLE')
        ))
        .map((l) => l.replace(/^[0-9A-F]{1,2}\s*:/, '').replace(/[^0-9A-F]/g, ''))
        .filter(Boolean);
    }

    function parseElmPidResponse(pidPrefix, response) {
      const lines = extractCompactHexLines(response);
      const target = pidPrefix.toUpperCase();
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.startsWith(target)) {
          return line.slice(target.length);
        }
        // Handle optional 3-byte K-Line header (e.g. 486B10 + 410C...) if headers leaked on
        if (line.length >= 6 + target.length && line.slice(6, 6 + target.length) === target) {
          return line.slice(6 + target.length);
        }
      }
      return null;
    }

    function parseVoltageResponse(response) {
      const text = String(response || '');
      const match = text.match(/(\d+(?:[.,]\d+)?)\s*V?/i);
      if (!match) return null;
      const val = parseFloat(match[1].replace(',', '.'));
      if (!Number.isFinite(val) || val < 5 || val > 20) return null;
      return roundTo(val, 2);
    }

    function computeLoadEstimate(rpm, mafGs, boostBar) {
      // M47N 2.0d rough volumetric/air-mass load estimate (0-100%)
      const mafComponent = clamp((mafGs / 115) * 68, 0, 75);
      const boostComponent = clamp((boostBar / 1.35) * 28, 0, 32);
      const rpmBonus = rpm > 1200 ? clamp(((rpm - 1200) / 3200) * 10, 0, 10) : 0;
      return roundTo(clamp(mafComponent + boostComponent + rpmBonus, 0, 100), 1);
    }

    async function recoverKLine() {
      try {
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        updateStatus({ message: 'K-Line timeout — pokus o obnovení sběrnice...' });
        await sendCommandUnlocked('ATPC', 1200).catch(() => {});
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        await new Promise((r) => setTimeout(r, 150));
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        await sendCommandUnlocked('ATSP0', 2200).catch(() => {});
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
        await sendCommandUnlocked('01001', 4200).catch(() => {});
        consecutiveKLineErrors = 0;
        if (isConnected()) {
          updateStatus({ message: 'Veepeak OBDCheck připojen (K-Line aktivní)' });
        }
      } catch (_) {
        // Leave connection status handled by caller
      }
    }

    function setActiveTab(tab) {
      const normalized = typeof tab === 'string' ? tab.trim().toLowerCase() : '';
      activeTab = VALID_TABS.has(normalized) ? normalized : 'cockpit';
    }

    function setActivePids(pidIds) {
      if (!Array.isArray(pidIds)) return;
      const unique = [];
      for (let i = 0; i < pidIds.length; i++) {
        const id = typeof pidIds[i] === 'string' ? pidIds[i].trim() : '';
        if (id && PID_COMMAND_MAP[id] && unique.indexOf(id) === -1) {
          unique.push(id);
        }
      }
      activePids = unique;
    }

    function resolveCommandsForPids(pidIds) {
      const cmds = [];
      for (let i = 0; i < pidIds.length; i++) {
        const mapped = PID_COMMAND_MAP[pidIds[i]];
        if (!mapped) continue;
        for (let j = 0; j < mapped.length; j++) {
          if (cmds.indexOf(mapped[j]) === -1) {
            cmds.push(mapped[j]);
          }
        }
      }
      return cmds;
    }

    function buildCycleCommands(tab, cycleCount, pidIds) {
      const cmds = [];
      function pushUnique(cmd) {
        if (cmds.indexOf(cmd) === -1) cmds.push(cmd);
      }

      if (tab === 'drag') {
        pushUnique('010C1');
        pushUnique('010D1');
        if (cycleCount % 12 === 0) {
          pushUnique('01051');
        }
        return cmds;
      }

      if (tab === 'alldata') {
        if (cycleCount === 0) {
          return ['010C1', '010D1', '010B1', '01051', '01101', '01421'];
        }
        pushUnique('010C1');
        pushUnique('010D1');
        pushUnique('010B1');
        if (cycleCount % 2 === 0) {
          pushUnique('01101');
        } else {
          pushUnique('01051');
          pushUnique('01421');
        }
        return cmds;
      }

      if (tab === 'telemetry') {
        pushUnique('010B1');
        pushUnique('010C1');
        pushUnique('01101');
        pushUnique('010D1');
        if (cycleCount % 6 === 0) {
          pushUnique('01051');
          pushUnique('01421');
        }
        return cmds;
      }

      if (tab === 'diagnostics') {
        pushUnique('010C1');
        pushUnique('010B1');
        if (cycleCount % 6 === 0) {
          pushUnique('01051');
          pushUnique('01421');
        }
        return cmds;
      }

      // Default: 'cockpit' — prioritize active widget PIDs + periodic safety coolant/voltage
      const cockpitCmds = resolveCommandsForPids(pidIds);
      if (cockpitCmds.length === 0) {
        pushUnique('010C1');
        pushUnique('010D1');
        pushUnique('010B1');
      } else {
        cockpitCmds.forEach(pushUnique);
      }
      if (cycleCount % 6 === 0) {
        pushUnique('01051');
        pushUnique('01421');
      }
      return cmds;
    }

    async function runPollCycle() {
      if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;

      await enqueueMutex(async () => {
        if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;

        let hadCycleData = false;
        let hadBusError = false;

        async function queryPid(cmd, timeoutMs) {
          if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return null;
          try {
            const resp = await sendCommandUnlocked(cmd, timeoutMs);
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
            let vBusErr = false;
            let vResp = null;
            if (bleLoopActive && isConnected() && rawPauseCount === 0) {
              try {
                const raw = await sendCommandUnlocked('01421', Math.max(timeoutMs || 1600, 1800));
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
            const vHex = parseElmPidResponse('4142', vResp);
            if (vHex && vHex.length >= 4) {
              const a = parseInt(vHex.slice(0, 2), 16);
              const b = parseInt(vHex.slice(2, 4), 16);
              if (Number.isFinite(a) && Number.isFinite(b)) {
                const volts = roundTo(clamp((a * 256 + b) / 1000, 5, 20), 2);
                bleData.voltageV = volts;
                pid0142FailCount = 0;
                return true;
              }
            }
            if (vResp !== null && !vBusErr) {
              pid0142FailCount += 1;
              if (pid0142FailCount >= 2) {
                pid0142Unsupported = true;
              }
            }
          }

          const atrvResp = await queryPid('ATRV', 1400);
          const parsedVolt = parseVoltageResponse(atrvResp);
          if (parsedVolt !== null) {
            bleData.voltageV = parsedVolt;
            return true;
          }
          return false;
        }

        const cycleCmds = buildCycleCommands(activeTab, pollCycleCount, activePids);
        const firstTimeout = pollCycleCount === 0 ? 4000 : 2200;

        for (let i = 0; i < cycleCmds.length; i++) {
          if (!bleLoopActive || !isConnected() || rawPauseCount > 0) break;
          const cmd = cycleCmds[i];
          const tMs = i === 0 ? firstTimeout : 2000;

          if (cmd === '010C1') {
            const rpmResp = await queryPid('010C1', tMs);
            const rpmHex = parseElmPidResponse('410C', rpmResp);
            if (rpmHex && rpmHex.length >= 4) {
              const a = parseInt(rpmHex.slice(0, 2), 16);
              const b = parseInt(rpmHex.slice(2, 4), 16);
              if (Number.isFinite(a) && Number.isFinite(b)) {
                bleData.rpm = Math.round(clamp((a * 256 + b) / 4, 0, 6500));
                hadCycleData = true;
              }
            }
          } else if (cmd === '010D1') {
            const spdResp = await queryPid('010D1', tMs);
            const spdHex = parseElmPidResponse('410D', spdResp);
            if (spdHex && spdHex.length >= 2) {
              const a = parseInt(spdHex.slice(0, 2), 16);
              if (Number.isFinite(a)) {
                bleData.speed = clamp(a, 0, 260);
                hadCycleData = true;
              }
            }
          } else if (cmd === '010B1') {
            const mapResp = await queryPid('010B1', tMs);
            const mapHex = parseElmPidResponse('410B', mapResp);
            if (mapHex && mapHex.length >= 2) {
              const mapKpa = parseInt(mapHex.slice(0, 2), 16);
              if (Number.isFinite(mapKpa)) {
                bleData.mapKpa = clamp(mapKpa, 20, 320);
                bleData.boostBar = roundTo((bleData.mapKpa - ATMOSPHERIC_KPA) / 100, 3);
                hadCycleData = true;

                if (
                  AudioEngine.isAutoBovEnabled() &&
                  prevBleBoostBar >= 0.72 &&
                  prevBleBoostBar - bleData.boostBar >= 0.42
                ) {
                  const now = Date.now();
                  if (now - lastAutoBovTriggerMs > 900) {
                    lastAutoBovTriggerMs = now;
                    AudioEngine.playBlowOff();
                  }
                }
                prevBleBoostBar = bleData.boostBar;
              }
            }
          } else if (cmd === '01101') {
            const mafResp = await queryPid('01101', Math.min(tMs, 1800));
            const mafHex = parseElmPidResponse('4110', mafResp);
            if (mafHex && mafHex.length >= 4) {
              const a = parseInt(mafHex.slice(0, 2), 16);
              const b = parseInt(mafHex.slice(2, 4), 16);
              if (Number.isFinite(a) && Number.isFinite(b)) {
                bleData.mafGs = roundTo(clamp((a * 256 + b) / 100, 0, 300), 1);
                hadCycleData = true;
              }
            }
          } else if (cmd === '01051') {
            const ectResp = await queryPid('01051', Math.min(tMs, 1800));
            const ectHex = parseElmPidResponse('4105', ectResp);
            if (ectHex && ectHex.length >= 2) {
              const a = parseInt(ectHex.slice(0, 2), 16);
              if (Number.isFinite(a)) {
                bleData.coolantC = clamp(a - 40, -40, 160);
                hadCycleData = true;
              }
            }
          } else if (cmd === '01421') {
            const ok = await queryVoltage(tMs);
            if (ok) hadCycleData = true;
          }
        }

        pollCycleCount += 1;

        if (hadCycleData) {
          consecutiveKLineErrors = 0;
          bleData.loadEst = computeLoadEstimate(bleData.rpm, bleData.mafGs, bleData.boostBar);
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
          consecutiveKLineErrors += 1;
          if (consecutiveKLineErrors >= 3) {
            await recoverKLine();
          }
        }
      });

      if (bleLoopActive && isConnected() && rawPauseCount === 0) {
        scheduleNextPoll(activeTab === 'drag' ? 15 : 30);
      }
    }

    function scheduleNextPoll(delayMs) {
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (!bleLoopActive || !isConnected() || rawPauseCount > 0) return;
      pollTimer = setTimeout(() => {
        pollTimer = null;
        runPollCycle();
      }, delayMs);
    }

    function cleanupBleHandles() {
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
            notifyChar.stopNotifications().catch(() => {});
          }
        } catch (_) {}
        notifyChar = null;
      }
      writeChar = null;

      if (bleDevice) {
        try {
          bleDevice.removeEventListener('gattserverdisconnected', onGattDisconnected);
        } catch (_) {}
        bleDevice = null;
      }

      if (bleServer && bleServer.connected) {
        try {
          bleServer.disconnect();
        } catch (_) {}
      }
      bleServer = null;
    }

    function onGattDisconnected() {
      const wasConnected = connectionState.status === 'connected';
      cleanupBleHandles();
      if (wasConnected && !demoMode) {
        updateStatus({
          status: 'error',
          message: 'Spojení s Veepeak OBDCheck bylo přerušeno'
        });
      }
    }

    async function runElmInitSequence() {
      await enqueueMutex(async () => {
        updateStatus({ message: 'Inicializace ELM327 (ATZ)...' });
        await sendCommandUnlocked('ATZ', 3000);
        await new Promise((r) => setTimeout(r, 150));

        const steps = [
          ['ATE0', 1500],
          ['ATL0', 1500],
          ['ATS0', 1500],
          ['ATSP0', 2200]
        ];
        for (let i = 0; i < steps.length; i++) {
          const [cmd, timeout] = steps[i];
          updateStatus({ message: `Konfigurace ELM327 (${cmd})...` });
          await sendCommandUnlocked(cmd, timeout);
        }
      });
    }

    async function connectBLE() {
      if (connectInProgress) {
        throw new Error('Připojování k Veepeak již probíhá.');
      }
      if (typeof navigator === 'undefined' || !navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== 'function') {
        const msg = 'Web Bluetooth není dostupné (na iOS použijte prohlížeč Bluefy nebo WebBLE).';
        updateStatus({ status: 'error', message: msg });
        throw new Error(msg);
      }

      connectInProgress = true;
      const wasDemo = demoMode;
      cleanupBleHandles();
      updateStatus({
        status: 'connecting',
        deviceName: 'Veepeak OBDCheck BLE',
        message: 'Vyberte adaptér Veepeak OBDCheck BLE...'
      });

      let device;
      try {
        try {
          device = await navigator.bluetooth.requestDevice({
            filters: [
              { services: [BLE_SERVICE_UUID] },
              { namePrefix: 'Veepeak' },
              { namePrefix: 'OBD' }
            ],
            optionalServices: [BLE_SERVICE_UUID]
          });
        } catch (err) {
          if (err && err.name === 'TypeError') {
            device = await navigator.bluetooth.requestDevice({
              filters: [{ services: [BLE_SERVICE_UUID] }],
              optionalServices: [BLE_SERVICE_UUID]
            });
          } else {
            throw err;
          }
        }
      } catch (err) {
        connectInProgress = false;
        // User cancelled device picker
        if (err && (err.name === 'NotFoundError' || err.name === 'AbortError')) {
          if (wasDemo) {
            demoMode = true;
            updateStatus({
              status: 'demo',
              deviceName: 'E46 M47N Demo',
              message: 'Výběr BLE zrušen — pokračuje Demo režim'
            });
            if (running) startDemoTimer();
          } else {
            updateStatus({
              status: 'error',
              message: 'Výběr Bluetooth adaptéru zrušen'
            });
          }
        } else {
          if (wasDemo) {
            demoMode = false;
            stopDemoTimer();
          }
          updateStatus({
            status: 'error',
            message: `BLE chyba: ${err && err.message ? err.message : 'nepodařilo se otevřít výběr zařízení'}`
          });
        }
        throw err;
      }

      try {
        stopDemoTimer();
        demoMode = false;
        bleDevice = device;
        bleDevice.addEventListener('gattserverdisconnected', onGattDisconnected);
        const deviceName = device.name || 'Veepeak OBDCheck BLE';
        updateStatus({
          status: 'connecting',
          deviceName,
          message: `Připojování GATT (${deviceName})...`
        });

        bleServer = await device.gatt.connect();
        const service = await bleServer.getPrimaryService(BLE_SERVICE_UUID);
        notifyChar = await service.getCharacteristic(BLE_NOTIFY_UUID);
        writeChar = await service.getCharacteristic(BLE_WRITE_UUID);

        notifyChar.addEventListener('characteristicvaluechanged', handleBleCharacteristicChanged);
        await notifyChar.startNotifications();

        await runElmInitSequence();

        pollCycleCount = 0;
        consecutiveKLineErrors = 0;
        pid0142FailCount = 0;
        pid0142Unsupported = false;
        bleLoopActive = running;

        updateStatus({
          status: 'connected',
          deviceName,
          message: `Připojeno k ${deviceName} (M47N K-Line)`
        });

        if (running && rawPauseCount === 0) {
          scheduleNextPoll(40);
        }
      } catch (err) {
        cleanupBleHandles();
        demoMode = false;
        stopDemoTimer();
        updateStatus({
          status: 'error',
          message: `Chyba inicializace Veepeak: ${err && err.message ? err.message : 'neznámá chyba'}`
        });
        throw err;
      } finally {
        connectInProgress = false;
      }
    }

    function disconnectBLE() {
      cleanupBleHandles();
      demoMode = true;
      updateStatus({
        status: 'demo',
        deviceName: 'E46 M47N Demo',
        message: 'BLE odpojeno — aktivní Demo režim'
      });
      if (running) {
        startDemoTimer();
      }
    }

    function isConnected() {
      return Boolean(bleServer && bleServer.connected && writeChar && notifyChar && connectionState.status === 'connected');
    }

    // -------------------------------------------------------------------------
    // BMW E46 318d M47N Demo Physics & Test Triggers
    // -------------------------------------------------------------------------
    function gearSpeedFromRpm(rpm, gearIdx) {
      const ratio = GEAR_RATIOS[clamp(gearIdx, 0, GEAR_RATIOS.length - 1)];
      return (rpm / (ratio * FINAL_DRIVE)) * TIRE_CIRCUMFERENCE_M * 0.06;
    }

    function rpmFromGearSpeed(speedKmh, gearIdx) {
      const ratio = GEAR_RATIOS[clamp(gearIdx, 0, GEAR_RATIOS.length - 1)];
      return (speedKmh * ratio * FINAL_DRIVE) / (TIRE_CIRCUMFERENCE_M * 0.06);
    }

    function stepLaunchPhysics(dtSec) {
      launchState.elapsedSec += dtSec;

      // 0.35s launch staging hold at 0 km/h before clutch release
      if (launchState.elapsedSec < 0.35) {
        launchState.speedKmh = 0;
        launchState.distanceM = 0;
        launchState.rpm = 980 + (launchState.elapsedSec / 0.35) * 420;
        demoData.speed = 0;
        demoData.rpm = Math.round(launchState.rpm);
        demoData.boostBar = roundTo(0.08 + (launchState.elapsedSec / 0.35) * 0.14, 3);
        demoData.mafGs = roundTo(18 + (launchState.elapsedSec / 0.35) * 14, 1);
        demoData.loadEst = 45;
        return;
      }

      if (launchState.shiftCutRemainingSec > 0) {
        launchState.shiftCutRemainingSec = Math.max(0, launchState.shiftCutRemainingSec - dtSec);
        launchState.distanceM += (launchState.speedKmh / 3.6) * dtSec;
        const targetRpm = Math.max(1900, rpmFromGearSpeed(launchState.speedKmh, launchState.gearIndex));
        launchState.rpm += (targetRpm - launchState.rpm) * Math.min(1, dtSec * 18);
        demoData.speed = roundTo(launchState.speedKmh, 1);
        demoData.rpm = Math.round(launchState.rpm);
        demoData.boostBar = roundTo(Math.max(0.08, demoData.boostBar * 0.55), 3);
        demoData.mafGs = roundTo(26, 1);
        demoData.loadEst = 22;
        return;
      }

      // M47N diesel torque curve (strongest 1750 - 3800 RPM)
      const g = launchState.gearIndex;
      const shiftRpmTarget = g === 0 ? 4480 : 4520;
      const accelByGear = [6.4, 4.3, 3.0, 2.1, 1.4]; // m/s^2 peak scaled by torque curve
      const rpmNorm = launchState.rpm;
      let torqueFactor = 0.78;
      if (rpmNorm >= 1750 && rpmNorm <= 3600) torqueFactor = 1.0;
      else if (rpmNorm > 3600) torqueFactor = 0.88;

      const prevSpeedMs = launchState.speedKmh / 3.6;
      const accelMs2 = accelByGear[g] * torqueFactor;
      const nextSpeedMs = Math.min(172 / 3.6, prevSpeedMs + accelMs2 * dtSec);
      launchState.speedKmh = nextSpeedMs * 3.6;
      launchState.distanceM += ((prevSpeedMs + nextSpeedMs) / 2) * dtSec;

      const coupledRpm = rpmFromGearSpeed(launchState.speedKmh, g);
      launchState.rpm = Math.max(1350, coupledRpm);

      // Spool GT1749V VNT turbo up to ~1.28 bar (unless boostLeak fault is active)
      const targetBoost = demoFaults.boostLeak
        ? 0.44
        : clamp(((launchState.rpm - 1250) / 1450) * 1.28, 0.12, 1.32);
      demoData.boostBar = roundTo(
        demoData.boostBar + (targetBoost - demoData.boostBar) * Math.min(1, dtSec * 8.5),
        3
      );

      demoData.speed = roundTo(launchState.speedKmh, 1);
      demoData.rpm = Math.round(launchState.rpm);
      demoData.mafGs = roundTo(clamp(16 + (launchState.rpm / 4500) * 68 + demoData.boostBar * 24, 10, 138), 1);
      demoData.loadEst = roundTo(clamp(68 + demoData.boostBar * 24, 20, 99), 1);

      // Shift check
      if (launchState.rpm >= shiftRpmTarget && launchState.gearIndex < 4) {
        if (launchState.lastGearShifted !== launchState.gearIndex) {
          launchState.lastGearShifted = launchState.gearIndex;
          AudioEngine.playShiftBeep();
          if (AudioEngine.isAutoBovEnabled()) {
            setTimeout(() => AudioEngine.playBlowOff(), 85);
          }
        }
        launchState.gearIndex += 1;
        launchState.shiftCutRemainingSec = 0.22;
      }

      // Finish run cleanly only AFTER clearing 402.336m 1/4-mile trap
      if (launchState.distanceM >= 435 || launchState.elapsedSec >= 22.0) {
        launchState.active = false;
      }
    }

    function stepAutoCruisePhysics(dtSec) {
      demoPhaseSec += dtSec;
      // Smooth realistic driving wave: 3rd/4th gear pull & cruise
      const wave = 0.5 + 0.5 * Math.sin(demoPhaseSec * 0.42 - Math.PI / 2);
      const speedTarget = 52 + wave * 46; // 52..98 km/h
      const gearIdx = speedTarget < 72 ? 2 : 3;
      const rpmTarget = clamp(rpmFromGearSpeed(speedTarget, gearIdx), 1550, 3200);

      const prevBoost = demoData.boostBar;
      const boostTarget = demoFaults.boostLeak
        ? 0.45
        : roundTo(clamp(0.18 + wave * 0.92, 0.1, 1.18), 3);

      demoData.speed = roundTo(demoData.speed + (speedTarget - demoData.speed) * Math.min(1, dtSec * 3.5), 1);
      demoData.rpm = Math.round(demoData.rpm + (rpmTarget - demoData.rpm) * Math.min(1, dtSec * 4.5));
      demoData.boostBar = roundTo(demoData.boostBar + (boostTarget - demoData.boostBar) * Math.min(1, dtSec * 4.0), 3);
      demoData.mafGs = roundTo(clamp(14 + (demoData.rpm / 4500) * 56 + demoData.boostBar * 22, 10, 128), 1);
      demoData.loadEst = roundTo(clamp(28 + wave * 54, 15, 92), 1);

      // Gentle auto-BOV if boost drops rapidly at high spool during wave lift-off
      if (AudioEngine.isAutoBovEnabled() && prevBoost > 0.95 && prevBoost - demoData.boostBar > 0.35) {
        const now = Date.now();
        if (now - lastAutoBovTriggerMs > 4000) {
          lastAutoBovTriggerMs = now;
          AudioEngine.playBlowOff();
        }
      }
    }

    function stepDemoTick() {
      if (!running || !demoMode) return;
      const nowMs = Date.now();
      const dtSec = demoTickLastMs > 0 ? clamp((nowMs - demoTickLastMs) / 1000, 0.02, 0.25) : 0.1;
      demoTickLastMs = nowMs;

      if (demoControlMode === 'manual') {
        demoData.rpm = Math.round(clamp(manualValues.rpm, 0, 5600));
        demoData.speed = roundTo(clamp(manualValues.speed, 0, 240), 1);
        demoData.boostBar = roundTo(clamp(manualValues.boostBar, -0.3, 2.0), 3);
        demoData.coolantC = roundTo(clamp(manualValues.coolantC, -20, 130), 1);
        demoData.mafGs = roundTo(clamp(manualValues.mafGs, 0, 160), 1);
        demoData.voltageV = roundTo(clamp(manualValues.voltageV, 9, 16.5), 2);
        demoData.loadEst = computeLoadEstimate(demoData.rpm, demoData.mafGs, demoData.boostBar);
      } else if (launchState.active) {
        stepLaunchPhysics(dtSec);
      } else {
        stepAutoCruisePhysics(dtSec);
      }

      // Apply active test sequence overrides cleanly
      if (demoFaults.boostLeak && !launchState.active && demoControlMode !== 'manual') {
        demoData.rpm = Math.max(demoData.rpm, 2850);
        demoData.speed = Math.max(demoData.speed, 76);
        demoData.mafGs = Math.max(demoData.mafGs, 74);
        demoData.boostBar = 0.45;
        demoData.loadEst = 84;
      }

      if (nowMs < testOverrides.coldRpmUntilMs && testOverrides.tempMode === 'cold') {
        demoData.rpm = 2900;
        demoData.coolantC = 48;
      } else if (testOverrides.tempMode === 'cold') {
        demoData.coolantC = 48;
      } else if (testOverrides.tempMode === 'overheat') {
        demoData.coolantC = 102;
      } else if (demoControlMode !== 'manual') {
        demoData.coolantC = 88;
      }

      if (nowMs < testOverrides.shiftUntilMs) {
        demoData.rpm = 4560;
        if (!demoFaults.boostLeak) {
          demoData.boostBar = 1.28;
        }
        demoData.mafGs = 112;
        demoData.loadEst = 94;
      }

      if (nowMs < testOverrides.bovUntilMs) {
        demoData.boostBar = 0.04;
      }

      demoData.mapKpa = roundTo(ATMOSPHERIC_KPA + demoData.boostBar * 100, 1);
      demoData.voltageV = demoControlMode === 'manual' ? demoData.voltageV : 14.1;

      emitTelemetry({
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
        demoFaults: { boostLeak: demoFaults.boostLeak }
      });
    }

    function startDemoTimer() {
      if (demoTimer) return;
      demoTickLastMs = Date.now();
      demoTimer = setInterval(stepDemoTick, 100);
      stepDemoTick();
    }

    function stopDemoTimer() {
      if (demoTimer) {
        clearInterval(demoTimer);
        demoTimer = null;
      }
      demoTickLastMs = 0;
    }

    function setDemoMode(enabled) {
      const next = Boolean(enabled);
      if (next && isConnected()) {
        disconnectBLE();
        return;
      }
      demoMode = next;
      if (demoMode) {
        updateStatus({
          status: 'demo',
          deviceName: 'E46 M47N Demo',
          message: 'Demo režim aktivní (offline simulátor)'
        });
        if (running) startDemoTimer();
      } else {
        stopDemoTimer();
        if (!isConnected()) {
          updateStatus({
            status: 'error',
            deviceName: 'Veepeak OBDCheck BLE',
            message: 'Demo vypnuto — připojte Veepeak OBDCheck BLE'
          });
        }
      }
    }

    function isDemoMode() {
      return demoMode;
    }

    function setDemoControlMode(mode) {
      demoControlMode = mode === 'manual' ? 'manual' : 'auto';
      if (demoControlMode === 'manual') {
        launchState.active = false;
        testOverrides.tempMode = 'normal';
        testOverrides.coldRpmUntilMs = 0;
      }
    }

    function setDemoManualValues(values) {
      if (!values || typeof values !== 'object') return;
      const prevBoost = manualValues.boostBar;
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
        demoControlMode === 'manual' &&
        AudioEngine.isAutoBovEnabled() &&
        prevBoost >= 0.8 &&
        prevBoost - manualValues.boostBar >= 0.45
      ) {
        AudioEngine.playBlowOff();
      }
    }

    function startDemoLaunch() {
      if (isConnected()) {
        disconnectBLE();
      }
      demoMode = true;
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

      updateStatus({
        status: 'demo',
        deviceName: 'E46 M47N Demo',
        message: 'Drag Launch simulace 0–100+ km/h & 402 m'
      });

      if (running) {
        startDemoTimer();
      }
    }

    function stopDemoLaunch() {
      launchState.active = false;
    }

    function triggerShiftLightTest() {
      AudioEngine.unlock();
      testOverrides.shiftUntilMs = Date.now() + 1500;
      AudioEngine.playShiftBeep();
      if (running && demoMode) stepDemoTick();
    }

    function triggerBlowOffTest() {
      AudioEngine.unlock();
      testOverrides.bovUntilMs = Date.now() + 900;
      AudioEngine.playBlowOff();
      if (running && demoMode) stepDemoTick();
    }

    function triggerTempTest(mode) {
      const m = mode === 'cold' || mode === 'overheat' ? mode : 'normal';
      testOverrides.tempMode = m;
      if (m === 'cold') {
        testOverrides.coldRpmUntilMs = Date.now() + 6000;
        manualValues.coolantC = 48;
        manualValues.rpm = 2900;
      } else if (m === 'overheat') {
        testOverrides.coldRpmUntilMs = 0;
        manualValues.coolantC = 102;
      } else {
        testOverrides.coldRpmUntilMs = 0;
        manualValues.coolantC = 88;
        if (demoControlMode === 'manual') {
          manualValues.rpm = 1800;
        }
      }
      if (running && demoMode) stepDemoTick();
    }

    function triggerBoostLeakTest(active) {
      demoFaults.boostLeak = Boolean(active);
      if (demoFaults.boostLeak && demoControlMode === 'manual') {
        manualValues.rpm = Math.max(manualValues.rpm, 2850);
        manualValues.mafGs = Math.max(manualValues.mafGs, 74);
        manualValues.boostBar = 0.45;
      }
      if (running && demoMode) stepDemoTick();
    }

    function triggerDtcSimulation() {
      demoDtcs = ['P0101', 'P0234'];
      return getDemoDtcs();
    }

    function getDemoDtcs() {
      return demoDtcs.slice();
    }

    function clearDemoDtcs() {
      demoDtcs = [];
    }

    // -------------------------------------------------------------------------
    // Lifecycle start() / stop()
    // -------------------------------------------------------------------------
    function start() {
      if (running) return;
      running = true;
      updateStatus({});
      if (isConnected()) {
        bleLoopActive = true;
        scheduleNextPoll(30);
      } else if (demoMode) {
        startDemoTimer();
      }
    }

    function stop() {
      running = false;
      bleLoopActive = false;
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      stopDemoTimer();
    }

    return {
      connectBLE,
      disconnectBLE,
      sendRawCommand,
      isConnected,
      getConnectionState,
      setWakeLock,
      setDemoMode,
      isDemoMode,
      setDemoControlMode,
      setDemoManualValues,
      startDemoLaunch,
      stopDemoLaunch,
      triggerShiftLightTest,
      triggerBlowOffTest,
      triggerTempTest,
      triggerBoostLeakTest,
      triggerDtcSimulation,
      getDemoDtcs,
      clearDemoDtcs,
      onTelemetry,
      onStatus,
      setActiveTab,
      setActivePids,
      start,
      stop
    };
  })();

  E46.Audio = AudioEngine;
  E46.Core = CoreEngine;
})(window);
