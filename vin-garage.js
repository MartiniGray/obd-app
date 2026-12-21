/**
 * VIN Hybrid Decoder (NHTSA vPIC API + ISO 3780 WMI/Year Offline Fallback + IndexedDB Cache)
 * & Multi-Car Garage + Dynamic OBD Capabilities Manager
 * Exports: window.E46.Garage, window.decodeVin
 */
(function (global) {
  'use strict';

  var E46 = (global.E46 = global.E46 || {});
  var ACTIVE_VEHICLE_KEY = 'obd2_active_vehicle_id_v1';

  var WMI_DB = {
    // CZ
    'TMB': 'Škoda', 'TMP': 'Škoda',
    // DE
    'WBA': 'BMW', 'WBS': 'BMW M', 'WBX': 'BMW', 'WBY': 'BMW i', 'WMW': 'MINI',
    'WDB': 'Mercedes-Benz', 'WDC': 'Mercedes-Benz', 'WDD': 'Mercedes-Benz', 'W1K': 'Mercedes-Benz', 'W1N': 'Mercedes-Benz',
    'WVW': 'Volkswagen', 'WVG': 'Volkswagen', 'WV1': 'Volkswagen', 'WV2': 'Volkswagen',
    'WAU': 'Audi', 'WUA': 'Audi Sport', 'TRU': 'Audi',
    'WP0': 'Porsche', 'WP1': 'Porsche',
    'W0L': 'Opel', 'W0V': 'Opel',
    'WF0': 'Ford',
    // ES
    'VSS': 'SEAT / Cupra',
    // FR
    'VF7': 'Citroën', 'VR7': 'Citroën',
    'VF3': 'Peugeot', 'VR3': 'Peugeot',
    'VF1': 'Renault', 'VF2': 'Renault', 'VF6': 'Renault Trucks',
    // IT
    'ZFA': 'Fiat', 'ZFF': 'Ferrari', 'ZHW': 'Lamborghini',
    'ZAM': 'Maserati', 'ZAR': 'Alfa Romeo', 'ZLA': 'Lancia',
    // UK
    'SAJ': 'Jaguar', 'SAL': 'Land Rover', 'SAR': 'Rover',
    'SCC': 'Lotus', 'SCF': 'Aston Martin', 'SBM': 'McLaren',
    // SE
    'YV1': 'Volvo', 'YV4': 'Volvo', 'YS3': 'Saab',
    // RO
    'UU1': 'Dacia',
    // JP
    'JT1': 'Toyota', 'JT2': 'Toyota', 'JT3': 'Toyota', 'JT7': 'Toyota', 'JTE': 'Toyota', 'SB1': 'Toyota', 'VNK': 'Toyota',
    'JHM': 'Honda', 'JHL': 'Honda', 'SHH': 'Honda', '1HG': 'Honda', '2HK': 'Honda',
    'JMZ': 'Mazda', 'JM1': 'Mazda', 'MMV': 'Mazda',
    'SJN': 'Nissan', 'JN1': 'Nissan', 'VSK': 'Nissan',
    'TSM': 'Suzuki', 'JSA': 'Suzuki', 'JS3': 'Suzuki', 'JS2': 'Suzuki',
    'JF1': 'Subaru', 'JF2': 'Subaru',
    'JMB': 'Mitsubishi', 'JA3': 'Mitsubishi',
    // KR
    'KMH': 'Hyundai', 'KM8': 'Hyundai', 'TMA': 'Hyundai', 'NLH': 'Hyundai',
    'KNA': 'Kia', 'KND': 'Kia', 'KNM': 'Kia', 'U5Y': 'Kia',
    // US
    '1FA': 'Ford', '1FM': 'Ford', '1FT': 'Ford', '2FM': 'Ford', '3FA': 'Ford',
    '1G1': 'Chevrolet', '1GC': 'Chevrolet', '1G6': 'Cadillac',
    '1C3': 'Chrysler', '1C4': 'Jeep', '1C6': 'RAM', '1B3': 'Dodge',
    '5YJ': 'Tesla', 'XP7': 'Tesla', 'LRW': 'Tesla'
  };

  var YEAR_CODES = {
    'S': 1995, 'T': 1996, 'V': 1997, 'W': 1998, 'X': 1999,
    'Y': 2000, '1': 2001, '2': 2002, '3': 2003, '4': 2004,
    '5': 2005, '6': 2006, '7': 2007, '8': 2008, '9': 2009,
    'A': 2010, 'B': 2011, 'C': 2012, 'D': 2013, 'E': 2014,
    'F': 2015, 'G': 2016, 'H': 2017, 'J': 2018, 'K': 2019,
    'L': 2020, 'M': 2021, 'N': 2022, 'P': 2023, 'R': 2024
  };

  var DEFAULT_PRESETS = [
    {
      id: 'preset_bmw_e46',
      vin: 'WBAEU71070FM62471',
      name: 'BMW E46 318d',
      subtitle: 'M47N · DDE 5.0',
      make: 'BMW',
      model: '318d (E46)',
      year: 2003,
      fuelType: 'diesel',
      hasTurbo: true,
      displacementL: 2.0,
      rpmMax: 5200,
      redlineRpm: 4600,
      shiftRpm: 4450,
      boostMax: 1.8,
      gearRatios: [5.09, 2.80, 1.76, 1.25, 1.00],
      finalDrive: 2.56,
      tireCircM: 1.985,
      demoSupportedPids: ['0105', '010B', '010C', '010D', '0110', '0142'],
      source: 'preset',
      isPreset: true
    },
    {
      id: 'preset_suzuki_jimny',
      vin: 'JSAFJB43V00123456',
      name: 'Suzuki Jimny 1.3',
      subtitle: 'M13A · Atmosféra Benzín',
      make: 'Suzuki',
      model: 'Jimny 1.3 (JB43)',
      year: 2005,
      fuelType: 'gasoline',
      hasTurbo: false,
      displacementL: 1.3,
      rpmMax: 7500,
      redlineRpm: 6500,
      shiftRpm: 6100,
      boostMax: 0,
      gearRatios: [3.65, 1.95, 1.42, 1.00, 0.79],
      finalDrive: 3.91,
      tireCircM: 2.08,
      demoSupportedPids: ['0105', '010B', '010C', '010D', '0142'],
      source: 'preset',
      isPreset: true
    },
    {
      id: 'preset_vw_passat_b6',
      vin: '',
      name: 'VW Passat 2.0 TDI',
      subtitle: 'B6 · CAN 6M',
      make: 'Volkswagen',
      model: 'Passat 2.0 TDI',
      year: 2010,
      fuelType: 'diesel',
      hasTurbo: true,
      displacementL: 2.0,
      rpmMax: 5200,
      redlineRpm: 4600,
      shiftRpm: 4300,
      boostMax: 1.8,
      gearRatios: [3.77, 2.09, 1.32, 0.91, 0.71, 0.59],
      finalDrive: 3.65,
      tireCircM: 2.02,
      demoSupportedPids: ['0105', '010B', '010C', '010D', '0110', '0133', '0142'],
      source: 'preset',
      isPreset: true
    },
    {
      id: 'preset_citroen_hdi',
      vin: '',
      name: 'Citroën 1.6 HDi',
      subtitle: 'PSA · Turbo Nafta',
      make: 'Citroën',
      model: '1.6 HDi',
      year: 2008,
      fuelType: 'diesel',
      hasTurbo: true,
      displacementL: 1.6,
      rpmMax: 5200,
      redlineRpm: 4600,
      shiftRpm: 4300,
      boostMax: 1.6,
      gearRatios: [3.42, 1.81, 1.15, 0.82, 0.65],
      finalDrive: 3.79,
      tireCircM: 1.97,
      demoSupportedPids: ['0105', '010B', '010C', '010D', '0110', '0133', '0142'],
      source: 'preset',
      isPreset: true
    }
  ];

  var vehicles = DEFAULT_PRESETS.map(cloneObj);
  var activeVehicleId = loadActiveVehicleId();
  var runtimeSupportedPids = null;
  var listeners = new Set();

  function cloneObj(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function loadActiveVehicleId() {
    try {
      var saved = global.localStorage && global.localStorage.getItem(ACTIVE_VEHICLE_KEY);
      if (saved) return saved;
    } catch (_) {}
    return 'preset_bmw_e46';
  }

  function saveActiveVehicleId(id) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(ACTIVE_VEHICLE_KEY, id);
      }
    } catch (_) {}
  }

  function normalizeVin(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '').slice(0, 17);
  }

  function decodeVinLocal(rawVin) {
    var vin = normalizeVin(rawVin);
    if (vin.length < 3) {
      return {
        vin: vin || '',
        make: 'Neznámé vozidlo',
        model: '',
        year: null,
        fullName: 'Neplatné VIN'
      };
    }
    var wmi = vin.substring(0, 3);
    var make = WMI_DB[wmi] || ('Vozidlo (' + wmi + ')');
    var yearChar = vin.length >= 10 ? vin.charAt(9) : '';
    var year = YEAR_CODES[yearChar] || null;
    return {
      vin: vin,
      wmi: wmi,
      make: make,
      model: '',
      year: year,
      fullName: make + (year ? ' (' + year + ')' : '')
    };
  }

  function parseObdVinResponse(rawHex) {
    if (!rawHex || typeof rawHex !== 'string') return null;
    var upper = rawHex.toUpperCase();
    if (upper.indexOf('NO DATA') !== -1 && upper.indexOf('49') === -1) return null;

    var lines = upper
      .replace(/\r/g, '\n')
      .split('\n')
      .map(function (l) { return l.replace(/>/g, '').trim(); })
      .filter(function (l) {
        if (!l) return false;
        if (l === '0902' || l.indexOf('SEARCHING') !== -1 || l.indexOf('NO DATA') !== -1 || l.indexOf('ERROR') !== -1) {
          return false;
        }
        return true;
      });

    if (lines.length === 0) return null;

    var hasIsoTp = lines.some(function (l) { return /^[0-9A-F]{1,2}\s*:/.test(l); });
    var rawBytes = [];

    if (hasIsoTp) {
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (/^[0-9A-F]{3}$/.test(line)) continue;
        var stripped = line.replace(/^[0-9A-F]{1,2}\s*:\s*/, '').replace(/[^0-9A-F]/g, '');
        for (var b = 0; b + 1 < stripped.length; b += 2) {
          rawBytes.push(parseInt(stripped.slice(b, b + 2), 16));
        }
      }
      var startIdx = -1;
      for (var k = 0; k + 2 < rawBytes.length; k++) {
        if (rawBytes[k] === 0x49 && rawBytes[k + 1] === 0x02) {
          startIdx = k + 3;
          break;
        }
      }
      if (startIdx !== -1) {
        rawBytes = rawBytes.slice(startIdx);
      }
    } else {
      for (var j = 0; j < lines.length; j++) {
        var clean = lines[j].replace(/[^0-9A-F]/g, '');
        var idx49 = clean.indexOf('4902');
        if (idx49 === -1) continue;
        var payloadHex = clean.slice(idx49 + 6);
        for (var p = 0; p + 1 < payloadHex.length; p += 2) {
          rawBytes.push(parseInt(payloadHex.slice(p, p + 2), 16));
        }
      }
    }

    var ascii = '';
    for (var c = 0; c < rawBytes.length; c++) {
      var code = rawBytes[c];
      if (code >= 0x30 && code <= 0x5A) {
        ascii += String.fromCharCode(code);
      }
    }

    var vin = normalizeVin(ascii);
    return vin.length === 17 ? vin : null;
  }

  function sanitizeVehicle(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var fuel = raw.fuelType === 'gasoline' ? 'gasoline' : 'diesel';
    var hasTurbo = raw.hasTurbo !== undefined ? Boolean(raw.hasTurbo) : (fuel === 'diesel');
    var defaultRpmMax = fuel === 'gasoline' ? 7500 : 5200;
    var defaultRedline = fuel === 'gasoline' ? 6500 : 4600;
    var defaultShift = fuel === 'gasoline' ? 6100 : 4450;

    var rpmMax = Number.isFinite(Number(raw.rpmMax)) ? Math.max(4000, Math.min(9500, Math.round(Number(raw.rpmMax)))) : defaultRpmMax;
    var redlineRpm = Number.isFinite(Number(raw.redlineRpm)) ? Math.max(3000, Math.min(rpmMax - 200, Math.round(Number(raw.redlineRpm)))) : defaultRedline;
    var shiftRpm = Number.isFinite(Number(raw.shiftRpm)) ? Math.max(2500, Math.min(rpmMax - 100, Math.round(Number(raw.shiftRpm)))) : defaultShift;

    var disp = parseFloat(String(raw.displacementL == null ? '' : raw.displacementL).replace(',', '.'));
    if (!Number.isFinite(disp) || disp < 0.5 || disp > 8.5) disp = fuel === 'gasoline' ? 1.6 : 2.0;

    var gears = Array.isArray(raw.gearRatios) && raw.gearRatios.length >= 4
      ? raw.gearRatios.map(Number).filter(function (n) { return Number.isFinite(n) && n > 0.3 && n < 8; })
      : (fuel === 'gasoline' ? [3.65, 1.95, 1.42, 1.00, 0.79] : [5.09, 2.80, 1.76, 1.25, 1.00]);

    var fd = Number(raw.finalDrive);
    if (!Number.isFinite(fd) || fd < 1.5 || fd > 6.5) fd = fuel === 'gasoline' ? 3.91 : 2.56;

    var circ = Number(raw.tireCircM);
    if (!Number.isFinite(circ) || circ < 1.3 || circ > 2.9) circ = 2.00;

    var vin = normalizeVin(raw.vin || '');
    var id = typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : (vin ? 'vin_' + vin : 'veh_' + Date.now().toString(36));

    var make = String(raw.make || '').trim() || 'Vozidlo';
    var model = String(raw.model || '').trim();
    var name = String(raw.name || '').trim() || (model ? (make + ' ' + model) : make);
    var subtitle = String(raw.subtitle || '').trim() || (
      (disp.toFixed(1) + 'L · ') +
      (hasTurbo ? 'Turbo ' : 'Atmosféra ') +
      (fuel === 'diesel' ? 'Diesel' : 'Benzín')
    );

    return {
      id: id,
      vin: vin,
      name: name.slice(0, 32),
      subtitle: subtitle.slice(0, 36),
      make: make.slice(0, 28),
      model: model.slice(0, 28),
      year: Number.isFinite(Number(raw.year)) && Number(raw.year) >= 1980 ? Math.round(Number(raw.year)) : null,
      fuelType: fuel,
      hasTurbo: hasTurbo,
      displacementL: Number(disp.toFixed(1)),
      rpmMax: rpmMax,
      redlineRpm: redlineRpm,
      shiftRpm: shiftRpm,
      boostMax: hasTurbo ? (Number.isFinite(Number(raw.boostMax)) && Number(raw.boostMax) > 0.5 ? Number(raw.boostMax) : 1.8) : 0,
      gearRatios: gears,
      finalDrive: fd,
      tireCircM: circ,
      demoSupportedPids: Array.isArray(raw.demoSupportedPids) ? raw.demoSupportedPids.slice() : null,
      source: raw.source || 'manual',
      isPreset: Boolean(raw.isPreset),
      updatedAt: raw.updatedAt || Date.now()
    };
  }

  function findVehicleById(id) {
    for (var i = 0; i < vehicles.length; i++) {
      if (vehicles[i].id === id) return vehicles[i];
    }
    return null;
  }

  function findVehicleByVin(vin) {
    var clean = normalizeVin(vin);
    if (clean.length < 11) return null;
    for (var i = 0; i < vehicles.length; i++) {
      if (vehicles[i].vin && vehicles[i].vin === clean) return vehicles[i];
    }
    return null;
  }

  function getActiveVehicle() {
    return cloneObj(findVehicleById(activeVehicleId) || vehicles[0] || DEFAULT_PRESETS[0]);
  }

  function getVehicles() {
    return vehicles.map(cloneObj);
  }

  function getCapabilities() {
    var veh = getActiveVehicle();
    var pidSet = null;
    if (runtimeSupportedPids instanceof Set && runtimeSupportedPids.size > 0) {
      pidSet = runtimeSupportedPids;
    } else if (Array.isArray(veh.demoSupportedPids) && veh.demoSupportedPids.length > 0) {
      pidSet = new Set(veh.demoSupportedPids);
    }

    function hasPid(code) {
      if (!pidSet) return true;
      return pidSet.has(code.toUpperCase());
    }

    var hasRpm = hasPid('010C');
    var hasSpeed = hasPid('010D');
    var hasCoolant = hasPid('0105');
    var hasMap = hasPid('010B');
    var hasMaf = hasPid('0110');
    var hasVoltage = true;
    var hasTurbo = Boolean(veh.hasTurbo && hasMap);
    var hasPower = Boolean(hasRpm && (hasMaf || hasMap));
    var hasFuel = Boolean(hasRpm && (hasMaf || hasMap));
    var hasGear = Boolean(hasRpm && hasSpeed);

    return {
      supportedPids: pidSet ? Array.from(pidSet) : null,
      hasRpm: hasRpm,
      hasSpeed: hasSpeed,
      hasCoolant: hasCoolant,
      hasMap: hasMap,
      hasMaf: hasMaf,
      hasVoltage: hasVoltage,
      hasTurbo: hasTurbo,
      hasPower: hasPower,
      hasFuel: hasFuel,
      hasGear: hasGear,
      fuelType: veh.fuelType,
      vehicle: veh
    };
  }

  function isPidAvailable(pidId) {
    var cap = getCapabilities();
    switch (pidId) {
      case 'rpm': return cap.hasRpm;
      case 'speed': return cap.hasSpeed;
      case 'coolantC': return cap.hasCoolant;
      case 'boostBar': return cap.hasTurbo;
      case 'mafGs': return cap.hasMaf;
      case 'voltageV': return cap.hasVoltage;
      case 'kw': return cap.hasPower;
      case 'nm': return cap.hasPower;
      case 'fuelL100': return cap.hasFuel;
      case 'gear': return cap.hasGear;
      case 'gForce': return true;
      default: return true;
    }
  }

  function notifyListeners() {
    var veh = getActiveVehicle();
    var cap = getCapabilities();
    listeners.forEach(function (cb) {
      try {
        cb(veh, cap);
      } catch (_) {}
    });
  }

  function onVehicleChange(cb) {
    if (typeof cb !== 'function') return function () {};
    listeners.add(cb);
    return function () { listeners.delete(cb); };
  }

  async function init() {
    try {
      if (E46.DB && typeof E46.DB.getVehicles === 'function') {
        var stored = await E46.DB.getVehicles();
        var byId = Object.create(null);
        DEFAULT_PRESETS.forEach(function (p) {
          byId[p.id] = cloneObj(p);
        });
        stored.forEach(function (item) {
          var clean = sanitizeVehicle(item);
          if (clean) {
            byId[clean.id] = clean;
          }
        });
        vehicles = Object.keys(byId).map(function (k) { return byId[k]; });
        for (var i = 0; i < DEFAULT_PRESETS.length; i++) {
          if (!stored.some(function (s) { return s.id === DEFAULT_PRESETS[i].id; })) {
            E46.DB.saveVehicle(DEFAULT_PRESETS[i]).catch(function () {});
          }
        }
      }
    } catch (_) {}

    if (!findVehicleById(activeVehicleId)) {
      activeVehicleId = vehicles[0] ? vehicles[0].id : 'preset_bmw_e46';
    }
    notifyListeners();
    return getActiveVehicle();
  }

  async function addOrUpdateVehicle(raw, setActive) {
    var clean = sanitizeVehicle(raw);
    if (!clean) return null;
    var idx = -1;
    for (var i = 0; i < vehicles.length; i++) {
      if (vehicles[i].id === clean.id) {
        idx = i;
        break;
      }
    }
    if (idx !== -1) {
      vehicles[idx] = clean;
    } else {
      vehicles.push(clean);
    }
    if (E46.DB && E46.DB.saveVehicle) {
      await E46.DB.saveVehicle(clean);
    }
    if (setActive !== false) {
      activeVehicleId = clean.id;
      saveActiveVehicleId(activeVehicleId);
      runtimeSupportedPids = null;
    }
    notifyListeners();
    return cloneObj(clean);
  }

  function setActiveVehicle(id) {
    var found = findVehicleById(id);
    if (!found) return getActiveVehicle();
    activeVehicleId = found.id;
    saveActiveVehicleId(activeVehicleId);
    runtimeSupportedPids = null;
    notifyListeners();
    return cloneObj(found);
  }

  async function updateActiveVehicle(patch) {
    var cur = getActiveVehicle();
    var merged = Object.assign({}, cur, patch || {}, { id: cur.id });
    return addOrUpdateVehicle(merged, true);
  }

  async function removeVehicle(id) {
    if (vehicles.length <= 1) return false;
    var target = findVehicleById(id);
    if (!target || target.isPreset) return false;
    vehicles = vehicles.filter(function (v) { return v.id !== id; });
    if (E46.DB && E46.DB.deleteVehicle) {
      await E46.DB.deleteVehicle(id);
    }
    if (activeVehicleId === id) {
      activeVehicleId = vehicles[0].id;
      saveActiveVehicleId(activeVehicleId);
      runtimeSupportedPids = null;
    }
    notifyListeners();
    return true;
  }

  async function decodeVinHybrid(rawVin, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var vin = normalizeVin(rawVin);
    if (vin.length < 11) {
      throw new Error('Zadejte prosím platné VIN (17 znaků, min. 11 znaků).');
    }

    var cached = findVehicleByVin(vin);
    if (cached && !opts.forceOnline) {
      if (opts.activate !== false) {
        setActiveVehicle(cached.id);
      }
      return {
        vehicle: cloneObj(cached),
        fromCache: true,
        nhtsaHit: cached.source === 'nhtsa',
        note: 'Načteno okamžitě z offline cache (IndexedDB).'
      };
    }

    var local = decodeVinLocal(vin);
    var make = local.make;
    var model = '';
    var year = local.year;
    var displacementL = null;
    var fuelType = 'gasoline';
    var hasTurbo = false;
    var nhtsaHit = false;
    var note = 'Dekódováno offline z lokální WMI databáze.';

    var isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (isOnline && typeof fetch === 'function') {
      try {
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = controller ? setTimeout(function () { controller.abort(); }, 5000) : null;
        var url = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/' + encodeURIComponent(vin) + '?format=json';
        var resp = await fetch(url, controller ? { signal: controller.signal } : undefined);
        if (timer) clearTimeout(timer);

        if (resp && resp.ok) {
          var json = await resp.json();
          var r = json && Array.isArray(json.Results) && json.Results[0] ? json.Results[0] : null;
          if (r) {
            if (r.Make && r.Make.trim()) make = r.Make.trim();
            if (r.Model && r.Model.trim()) model = r.Model.trim();
            if (r.ModelYear && Number.isFinite(Number(r.ModelYear))) year = Number(r.ModelYear);
            if (r.DisplacementL && Number.isFinite(Number(r.DisplacementL)) && Number(r.DisplacementL) > 0) {
              displacementL = Number(Number(r.DisplacementL).toFixed(1));
            }
            var fuelStr = String(r.FuelTypePrimary || '').toLowerCase();
            if (fuelStr.indexOf('diesel') !== -1) {
              fuelType = 'diesel';
              hasTurbo = true;
            } else if (fuelStr.indexOf('gasoline') !== -1 || fuelStr.indexOf('petrol') !== -1) {
              fuelType = 'gasoline';
            }
            var turboStr = String(r.Turbo || '').toLowerCase();
            if (turboStr === 'yes' || turboStr.indexOf('turbo') !== -1) {
              hasTurbo = true;
            }
            if (model || displacementL || fuelStr) {
              nhtsaHit = true;
              note = 'Dekódováno přes bezplatné NHTSA vPIC API a uloženo pro offline režim.';
            } else {
              note = 'NHTSA vPIC nemá detail EU specifikace — použita lokální WMI databáze (profil lze doladit).';
            }
          }
        }
      } catch (_) {
        note = 'Offline / bez odezvy NHTSA — použita lokální WMI databáze.';
      }
    }

    if (!nhtsaHit && make === 'BMW' && vin.indexOf('WBAEU7') === 0) {
      model = '318d (E46)';
      fuelType = 'diesel';
      hasTurbo = true;
      displacementL = 2.0;
    } else if (!nhtsaHit && make === 'Suzuki' && vin.indexOf('JSAFJB') === 0) {
      model = 'Jimny 1.3';
      fuelType = 'gasoline';
      hasTurbo = false;
      displacementL = 1.3;
    }

    var built = sanitizeVehicle({
      id: cached ? cached.id : ('vin_' + vin),
      vin: vin,
      make: make,
      model: model,
      year: year,
      name: (make + (model ? ' ' + model : '')).trim(),
      subtitle: (displacementL ? displacementL.toFixed(1) + 'L · ' : '') +
        (hasTurbo ? 'Turbo ' : 'Atmosféra ') +
        (fuelType === 'diesel' ? 'Diesel' : 'Benzín') +
        (year ? ' · ' + year : ''),
      fuelType: fuelType,
      hasTurbo: hasTurbo,
      displacementL: displacementL || (cached && cached.displacementL ? cached.displacementL : (fuelType === 'diesel' ? 2.0 : 1.6)),
      source: nhtsaHit ? 'nhtsa' : 'wmi'
    });

    await addOrUpdateVehicle(built, opts.activate !== false);
    return {
      vehicle: cloneObj(built),
      fromCache: false,
      nhtsaHit: nhtsaHit,
      note: note
    };
  }

  async function applyObdDiscovery(info) {
    if (!info || typeof info !== 'object') return;

    if (Array.isArray(info.supportedPids) && info.supportedPids.length > 0) {
      runtimeSupportedPids = new Set(info.supportedPids.map(function (p) { return String(p).toUpperCase(); }));
    } else if (info.supportedPids === null) {
      runtimeSupportedPids = null;
    }

    if (info.vin && normalizeVin(info.vin).length === 17) {
      try {
        var existingByVin = findVehicleByVin(info.vin);
        if (existingByVin) {
          setActiveVehicle(existingByVin.id);
          if (info.fuelType && !existingByVin.isPreset && existingByVin.fuelType !== info.fuelType) {
            await updateActiveVehicle({
              fuelType: info.fuelType,
              hasTurbo: info.fuelType === 'diesel' ? true : existingByVin.hasTurbo,
              displacementL: existingByVin.displacementL
            });
          }
        } else {
          var res = await decodeVinHybrid(info.vin, { activate: true });
          if (info.fuelType && res && res.vehicle && res.vehicle.fuelType !== info.fuelType) {
            await updateActiveVehicle({
              fuelType: info.fuelType,
              hasTurbo: info.fuelType === 'diesel' ? true : res.vehicle.hasTurbo,
              displacementL: res.vehicle.displacementL
            });
          }
        }
      } catch (_) {}
    } else if (info.fuelType === 'diesel' || info.fuelType === 'gasoline') {
      var cur = getActiveVehicle();
      if (cur.fuelType !== info.fuelType && !cur.isPreset) {
        await updateActiveVehicle({ fuelType: info.fuelType, displacementL: cur.displacementL });
      }
    }

    if (info.detectedTurbo === true) {
      var curVeh = getActiveVehicle();
      if (!curVeh.hasTurbo && !curVeh.isPreset) {
        await updateActiveVehicle({ hasTurbo: true });
      }
    }

    notifyListeners();
  }

  function setRuntimeSupportedPids(pidList) {
    if (Array.isArray(pidList) && pidList.length > 0) {
      runtimeSupportedPids = new Set(pidList.map(function (p) { return String(p).toUpperCase(); }));
    } else {
      runtimeSupportedPids = null;
    }
    notifyListeners();
  }

  E46.Garage = {
    WMI_DB: WMI_DB,
    DEFAULT_PRESETS: DEFAULT_PRESETS,
    init: init,
    normalizeVin: normalizeVin,
    decodeVinLocal: decodeVinLocal,
    parseObdVinResponse: parseObdVinResponse,
    decodeVinHybrid: decodeVinHybrid,
    getVehicles: getVehicles,
    getActiveVehicle: getActiveVehicle,
    setActiveVehicle: setActiveVehicle,
    addOrUpdateVehicle: addOrUpdateVehicle,
    updateActiveVehicle: updateActiveVehicle,
    removeVehicle: removeVehicle,
    getCapabilities: getCapabilities,
    isPidAvailable: isPidAvailable,
    applyObdDiscovery: applyObdDiscovery,
    setRuntimeSupportedPids: setRuntimeSupportedPids,
    onVehicleChange: onVehicleChange
  };

  global.decodeVin = decodeVinLocal;
})(typeof window !== 'undefined' ? window : globalThis);
