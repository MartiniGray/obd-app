/**
 * Touge Trip Recorder, Lazy Leaflet Heatmap Viewer, Open-Meteo Elevation Refiner & GPX/CSV Exporter
 * 100% Free & Offline-Capable (IndexedDB + Local Leaflet 1.9.4 + CARTO/OSM/OpenTopo + Open-Meteo CORS)
 * Exports: window.E46.Trips
 */
(function (global, document) {
  'use strict';

  var E46 = (global.E46 = global.E46 || {});

  var recState = {
    active: false,
    tripId: null,
    startedAt: 0,
    watchId: null,
    saveTimer: null,
    points: [],
    latestTelemetry: null,
    vehicle: null,
    distanceKm: 0,
    maxSpeed: 0,
    maxG: 0,
    lastGpsAccuracy: null
  };

  var leafletLoadPromise = null;
  var mapInstance = null;
  var mapLayerGroup = null;
  var tileLayerRef = null;
  var hoverMarkerRef = null;
  var currentTileStyle = 'dark';
  var currentMetric = 'speed';
  var recordingListeners = new Set();

  var TILE_PROVIDERS = {
    dark: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      darkFilter: true
    },
    osm: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      darkFilter: false
    },
    topo: {
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap, SRTM | OpenTopoMap',
      maxZoom: 17,
      darkFilter: false
    }
  };

  function haversineKm(lat1, lon1, lat2, lon2) {
    var R = 6371;
    var dLat = ((lat2 - lat1) * Math.PI) / 180;
    var dLon = ((lon2 - lon1) * Math.PI) / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function notifyRecordingState() {
    var snap = getRecordingSnapshot();
    recordingListeners.forEach(function (cb) {
      try { cb(snap); } catch (_) {}
    });
  }

  function onRecordingChange(cb) {
    if (typeof cb !== 'function') return function () {};
    recordingListeners.add(cb);
    return function () { recordingListeners.delete(cb); };
  }

  function feedTelemetryFrame(enriched) {
    if (!enriched) return;
    recState.latestTelemetry = enriched;
  }

  function handleGpsPosition(pos) {
    if (!recState.active || !pos || !pos.coords) return;
    var c = pos.coords;
    var acc = Number.isFinite(c.accuracy) ? Math.round(c.accuracy) : 99;
    recState.lastGpsAccuracy = acc;

    // Ignore very noisy fixes unless we have zero points
    if (acc > 45 && recState.points.length > 0) {
      notifyRecordingState();
      return;
    }

    var lat = Number(c.latitude.toFixed(6));
    var lng = Number(c.longitude.toFixed(6));
    var alt = Number.isFinite(c.altitude) ? Math.round(c.altitude) : null;
    var tel = recState.latestTelemetry || {};
    var gpsSpeedKmh = Number.isFinite(c.speed) && c.speed >= 0 ? Math.round(c.speed * 3.6) : 0;
    var speed = Number.isFinite(Number(tel.speed)) ? Math.round(Number(tel.speed)) : gpsSpeedKmh;

    var gf = E46.GForce && E46.GForce.getSnapshot ? E46.GForce.getSnapshot() : { latG: 0, lonG: 0, totalG: 0 };

    if (recState.points.length > 0) {
      var prev = recState.points[recState.points.length - 1];
      var segKm = haversineKm(prev.lat, prev.lng, lat, lng);
      // Filter impossible GPS teleport jumps (> 1.5 km in < 3s)
      if (segKm > 1.5 && (Date.now() - prev.ts) < 3000) return;
      if (segKm >= 0.002) {
        recState.distanceKm += segKm;
      }
    }

    if (speed > recState.maxSpeed) recState.maxSpeed = speed;
    if (gf.totalG > recState.maxG) recState.maxG = gf.totalG;

    recState.points.push({
      ts: Date.now(),
      lat: lat,
      lng: lng,
      alt: alt,
      accuracy: acc,
      speed: speed,
      rpm: Math.round(Number(tel.rpm || 0)),
      boostBar: Number(Number(tel.boostBar || 0).toFixed(2)),
      fuelL100: Number(Number(tel.fuelL100 || 0).toFixed(1)),
      kw: Math.round(Number(tel.kw || 0)),
      coolantC: Math.round(Number(tel.coolantC || 0)),
      gTotal: gf.totalG,
      gLat: gf.latG,
      gLon: gf.lonG
    });

    notifyRecordingState();
  }

  function startRecording() {
    if (recState.active) return true;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      throw new Error('Prohlížeč nepodporuje GPS (Geolocation API).');
    }

    var veh = E46.Garage ? E46.Garage.getActiveVehicle() : { id: 'default', name: 'Vozidlo', hasTurbo: true, fuelType: 'diesel' };
    recState.active = true;
    recState.tripId = 'trip_' + Date.now().toString(36);
    recState.startedAt = Date.now();
    recState.points = [];
    recState.vehicle = veh;
    recState.distanceKm = 0;
    recState.maxSpeed = 0;
    recState.maxG = 0;
    recState.lastGpsAccuracy = null;

    if (E46.Core && typeof E46.Core.setWakeLock === 'function') {
      E46.Core.setWakeLock(true).catch(function () {});
    }

    recState.watchId = navigator.geolocation.watchPosition(
      handleGpsPosition,
      function () { notifyRecordingState(); },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );

    // Periodic batch checkpoint to IndexedDB every 5s
    recState.saveTimer = setInterval(function () {
      if (!recState.active || recState.points.length === 0 || !E46.DB) return;
      var draft = computeTripSummary({
        id: recState.tripId,
        title: veh.name + ' · Záznam',
        startedAt: recState.startedAt,
        endedAt: Date.now(),
        vehicle: veh
      }, recState.points);
      E46.DB.saveTrip(draft, recState.points).catch(function () {});
    }, 5000);

    notifyRecordingState();
    return true;
  }

  async function stopRecording() {
    if (!recState.active) return null;
    recState.active = false;

    if (recState.watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(recState.watchId);
      recState.watchId = null;
    }
    if (recState.saveTimer) {
      clearInterval(recState.saveTimer);
      recState.saveTimer = null;
    }

    var pts = recState.points.slice();
    var veh = recState.vehicle || (E46.Garage ? E46.Garage.getActiveVehicle() : { name: 'Vozidlo', hasTurbo: true });
    var tripId = recState.tripId;
    var startedAt = recState.startedAt;

    notifyRecordingState();

    if (pts.length < 2) {
      if (E46.DB && tripId) {
        await E46.DB.deleteTrip(tripId).catch(function () {});
      }
      return { saved: false, reason: 'Příliš málo GPS bodů (méně než 2) — zkuste jízdu venku pod širým nebem.' };
    }

    var summary = computeTripSummary({
      id: tripId,
      title: veh.name + ' · ' + new Date(startedAt).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }),
      startedAt: startedAt,
      endedAt: Date.now(),
      vehicle: veh
    }, pts);

    if (E46.DB && E46.DB.saveTrip) {
      await E46.DB.saveTrip(summary, pts);
    }

    return { saved: true, trip: summary, points: pts };
  }

  function getRecordingSnapshot() {
    return {
      active: recState.active,
      pointsCount: recState.points.length,
      distanceKm: Number(recState.distanceKm.toFixed(2)),
      elapsedSec: recState.active ? Math.max(0, Math.round((Date.now() - recState.startedAt) / 1000)) : 0,
      maxSpeed: recState.maxSpeed,
      maxG: Number(recState.maxG.toFixed(2)),
      accuracy: recState.lastGpsAccuracy
    };
  }

  function computeTripSummary(meta, points) {
    var pts = Array.isArray(points) ? points : [];
    var veh = meta.vehicle || {};
    var hasTurbo = veh.hasTurbo !== undefined ? Boolean(veh.hasTurbo) : true;

    var distKm = 0;
    var sumSpeed = 0, sumFuel = 0, fuelCount = 0;
    var maxSpeed = -1, maxSpeedIdx = 0;
    var maxBoost = -99, maxBoostIdx = 0;
    var maxFuel = -1, maxFuelIdx = 0;
    var maxG = -1, maxGIdx = 0;
    var maxRpm = 0;
    var minAlt = Infinity, maxAlt = -Infinity, maxAltIdx = 0;
    var elevGain = 0, elevLoss = 0, lastSmoothedAlt = null;

    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (i > 0) {
        distKm += haversineKm(pts[i - 1].lat, pts[i - 1].lng, p.lat, p.lng);
      }
      var spd = Number(p.speed || 0);
      sumSpeed += spd;
      if (spd > maxSpeed) { maxSpeed = spd; maxSpeedIdx = i; }
      if (Number(p.rpm || 0) > maxRpm) maxRpm = Number(p.rpm || 0);

      var bst = Number(p.boostBar || 0);
      if (bst > maxBoost) { maxBoost = bst; maxBoostIdx = i; }

      var fuel = Number(p.fuelL100 || 0);
      if (spd >= 5 && fuel > 0) {
        sumFuel += fuel;
        fuelCount += 1;
      }
      if (fuel > maxFuel) { maxFuel = fuel; maxFuelIdx = i; }

      var g = Number(p.gTotal || 0);
      if (g > maxG) { maxG = g; maxGIdx = i; }

      if (p.alt !== null && p.alt !== undefined && Number.isFinite(Number(p.alt))) {
        var alt = Number(p.alt);
        if (alt < minAlt) minAlt = alt;
        if (alt > maxAlt) { maxAlt = alt; maxAltIdx = i; }
        if (lastSmoothedAlt === null) {
          lastSmoothedAlt = alt;
        } else {
          var diff = alt - lastSmoothedAlt;
          if (Math.abs(diff) >= 2.5) {
            if (diff > 0) elevGain += diff;
            else elevLoss += Math.abs(diff);
            lastSmoothedAlt = alt;
          }
        }
      }
    }

    var startTs = meta.startedAt || (pts[0] ? pts[0].ts : Date.now());
    var endTs = meta.endedAt || (pts[pts.length - 1] ? pts[pts.length - 1].ts : startTs);
    var durationSec = Math.max(1, Math.round((endTs - startTs) / 1000));

    var pois = [];
    if (pts.length > 0) {
      pois.push({ type: 'start', label: 'Start', value: '', lat: pts[0].lat, lng: pts[0].lng, idx: 0 });
      var last = pts[pts.length - 1];
      pois.push({ type: 'end', label: 'Cíl', value: distKm.toFixed(2) + ' km', lat: last.lat, lng: last.lng, idx: pts.length - 1 });

      pois.push({ type: 'maxSpeed', label: 'Max rychlost', value: Math.round(maxSpeed) + ' km/h', lat: pts[maxSpeedIdx].lat, lng: pts[maxSpeedIdx].lng, idx: maxSpeedIdx });
      if (hasTurbo && maxBoost > -10) {
        pois.push({ type: 'maxBoost', label: 'Max tlak turba', value: maxBoost.toFixed(2) + ' bar', lat: pts[maxBoostIdx].lat, lng: pts[maxBoostIdx].lng, idx: maxBoostIdx });
      }
      if (maxFuel > 0) {
        pois.push({ type: 'maxFuel', label: 'Max spotřeba', value: maxFuel.toFixed(1) + ' l/100', lat: pts[maxFuelIdx].lat, lng: pts[maxFuelIdx].lng, idx: maxFuelIdx });
      }
      if (maxG > 0.05) {
        pois.push({ type: 'maxG', label: 'Max G-Force', value: maxG.toFixed(2) + ' G', lat: pts[maxGIdx].lat, lng: pts[maxGIdx].lng, idx: maxGIdx });
      }
      if (maxAlt > -Infinity) {
        pois.push({ type: 'maxAlt', label: 'Nejvyšší bod', value: Math.round(maxAlt) + ' m n.m.', lat: pts[maxAltIdx].lat, lng: pts[maxAltIdx].lng, idx: maxAltIdx });
      }
    }

    return {
      id: meta.id || ('trip_' + startTs.toString(36)),
      title: meta.title || (veh.name || 'Jízda'),
      startedAt: startTs,
      endedAt: endTs,
      durationSec: durationSec,
      vehicleId: veh.id || '',
      vehicleName: veh.name || 'Vozidlo',
      hasTurbo: hasTurbo,
      fuelType: veh.fuelType || 'diesel',
      isDemo: Boolean(meta.isDemo),
      elevationRefined: Boolean(meta.elevationRefined),
      pointsCount: pts.length,
      distanceKm: Number(distKm.toFixed(2)),
      avgSpeed: pts.length ? Math.round(sumSpeed / pts.length) : 0,
      maxSpeed: Math.max(0, Math.round(maxSpeed)),
      maxRpm: Math.round(maxRpm),
      maxBoost: hasTurbo && maxBoost > -10 ? Number(maxBoost.toFixed(2)) : 0,
      avgFuel: fuelCount > 0 ? Number((sumFuel / fuelCount).toFixed(1)) : 0,
      maxFuel: maxFuel > 0 ? Number(maxFuel.toFixed(1)) : 0,
      maxG: maxG > 0 ? Number(maxG.toFixed(2)) : 0,
      minAltM: minAlt < Infinity ? Math.round(minAlt) : null,
      maxAltM: maxAlt > -Infinity ? Math.round(maxAlt) : null,
      elevGainM: Math.round(elevGain),
      elevLossM: Math.round(elevLoss),
      pois: pois
    };
  }

  async function saveComputedTrip(cfg) {
    var pts = cfg.points || [];
    var summary = computeTripSummary({
      id: cfg.id || ('trip_' + Date.now().toString(36)),
      title: cfg.title,
      startedAt: pts[0] ? pts[0].ts : Date.now(),
      endedAt: pts[pts.length - 1] ? pts[pts.length - 1].ts : Date.now(),
      vehicle: cfg.vehicle,
      isDemo: Boolean(cfg.isDemo)
    }, pts);
    if (E46.DB && E46.DB.saveTrip) {
      await E46.DB.saveTrip(summary, pts);
    }
    return { trip: summary, points: pts };
  }

  async function listTrips() {
    if (!E46.DB || !E46.DB.getTrips) return [];
    return E46.DB.getTrips();
  }

  async function loadTrip(tripId) {
    var trips = await listTrips();
    var summary = null;
    for (var i = 0; i < trips.length; i++) {
      if (trips[i].id === tripId) { summary = trips[i]; break; }
    }
    if (!summary) return null;
    var points = E46.DB && E46.DB.getTripPoints ? await E46.DB.getTripPoints(tripId) : [];
    return { trip: summary, points: points };
  }

  async function removeTrip(tripId) {
    if (!E46.DB || !E46.DB.deleteTrip) return false;
    return E46.DB.deleteTrip(tripId);
  }

  /**
   * 100% Free Open-Meteo Elevation API (CORS, no API key, up to 100 coords per request)
   */
  async function refineTripElevation(tripId) {
    var data = await loadTrip(tripId);
    if (!data || !data.points || data.points.length < 2) {
      throw new Error('Jízda neobsahuje GPS body.');
    }
    var pts = data.points;
    var maxSamples = 90;
    var sampleIndices = [];
    if (pts.length <= maxSamples) {
      for (var i = 0; i < pts.length; i++) sampleIndices.push(i);
    } else {
      var step = (pts.length - 1) / (maxSamples - 1);
      for (var k = 0; k < maxSamples; k++) {
        sampleIndices.push(k === maxSamples - 1 ? pts.length - 1 : Math.round(k * step));
      }
    }

    var lats = sampleIndices.map(function (idx) { return pts[idx].lat; }).join(',');
    var lngs = sampleIndices.map(function (idx) { return pts[idx].lng; }).join(',');
    var url = 'https://api.open-meteo.com/v1/elevation?latitude=' + lats + '&longitude=' + lngs;

    var resp = await fetch(url);
    if (!resp || !resp.ok) throw new Error('Open-Meteo Elevation API neodpovědělo.');
    var json = await resp.json();
    var elevs = json && Array.isArray(json.elevation) ? json.elevation : null;
    if (!elevs || elevs.length !== sampleIndices.length) {
      throw new Error('Neplatná odpověď výškového profilu.');
    }

    // Interpolate sampled elevations smoothly onto all track points
    for (var s = 0; s < sampleIndices.length - 1; s++) {
      var i0 = sampleIndices[s];
      var i1 = sampleIndices[s + 1];
      var e0 = Number(elevs[s]);
      var e1 = Number(elevs[s + 1]);
      for (var idx = i0; idx <= i1; idx++) {
        var frac = i1 === i0 ? 0 : (idx - i0) / (i1 - i0);
        pts[idx].alt = Math.round(e0 + (e1 - e0) * frac);
      }
    }

    var updated = computeTripSummary(Object.assign({}, data.trip, {
      vehicle: { id: data.trip.vehicleId, name: data.trip.vehicleName, hasTurbo: data.trip.hasTurbo, fuelType: data.trip.fuelType },
      elevationRefined: true
    }), pts);

    if (E46.DB && E46.DB.saveTrip) {
      await E46.DB.saveTrip(updated, pts);
    }
    return { trip: updated, points: pts };
  }

  // --- Lazy Load Local Leaflet 1.9.4 ---
  function ensureLeafletLoaded() {
    if (global.L) return Promise.resolve(global.L);
    if (leafletLoadPromise) return leafletLoadPromise;

    leafletLoadPromise = new Promise(function (resolve, reject) {
      if (!document.querySelector('link[data-leaflet-css]')) {
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = './lib/leaflet/leaflet.css';
        link.setAttribute('data-leaflet-css', '1');
        document.head.appendChild(link);
      }

      var script = document.createElement('script');
      script.src = './lib/leaflet/leaflet.js';
      script.async = true;
      script.onload = function () {
        if (global.L) resolve(global.L);
        else reject(new Error('Leaflet se nenačetl.'));
      };
      script.onerror = function () {
        leafletLoadPromise = null;
        reject(new Error('Nepodařilo se načíst lokální Leaflet.js.'));
      };
      document.body.appendChild(script);
    });

    return leafletLoadPromise;
  }

  function valueToHeatColor(val, minV, maxV) {
    var span = Math.max(0.0001, maxV - minV);
    var t = Math.min(1, Math.max(0, (val - minV) / span));
    // Green (#22C55E) -> Amber (#FF9500) -> Red (#FF1E00)
    var r, g, b;
    if (t < 0.5) {
      var u = t * 2;
      r = Math.round(34 + (255 - 34) * u);
      g = Math.round(197 + (149 - 197) * u);
      b = Math.round(94 * (1 - u));
    } else {
      var v = (t - 0.5) * 2;
      r = 255;
      g = Math.round(149 + (30 - 149) * v);
      b = 0;
    }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function getMetricRange(points, metric, hasTurbo) {
    var key = metric;
    if (metric === 'boost' && !hasTurbo) key = 'speed';
    var minV = Infinity, maxV = -Infinity;
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      var val = key === 'boost' ? Number(p.boostBar || 0)
        : (key === 'fuel' ? Number(p.fuelL100 || 0)
        : (key === 'gforce' ? Number(p.gTotal || 0) : Number(p.speed || 0)));
      if (val < minV) minV = val;
      if (val > maxV) maxV = val;
    }
    if (!Number.isFinite(minV)) { minV = 0; maxV = 100; }
    if (maxV - minV < 0.01) maxV = minV + 1;
    return { key: key, min: minV, max: maxV };
  }

  function poiColor(type) {
    switch (type) {
      case 'start': return '#22C55E';
      case 'end': return '#F8FAFC';
      case 'maxSpeed': return '#FF7B00';
      case 'maxBoost': return '#38BDF8';
      case 'maxFuel': return '#F59E0B';
      case 'maxG': return '#EF4444';
      case 'maxAlt': return '#A855F7';
      default: return '#FF7B00';
    }
  }

  function poiShortTag(type) {
    switch (type) {
      case 'start': return 'S';
      case 'end': return 'C';
      case 'maxSpeed': return 'MAX';
      case 'maxBoost': return 'BAR';
      case 'maxFuel': return 'L';
      case 'maxG': return 'G';
      case 'maxAlt': return 'ALT';
      default: return '•';
    }
  }

  function destroyMap() {
    if (mapInstance) {
      try { mapInstance.remove(); } catch (_) {}
      mapInstance = null;
      mapLayerGroup = null;
      tileLayerRef = null;
      hoverMarkerRef = null;
    }
  }

  function highlightMapPoint(point) {
    if (!mapInstance || !global.L || !point) return;
    if (!hoverMarkerRef) {
      hoverMarkerRef = global.L.circleMarker([point.lat, point.lng], {
        radius: 7,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#FF7B00',
        fillOpacity: 1
      }).addTo(mapInstance);
    } else {
      hoverMarkerRef.setLatLng([point.lat, point.lng]);
    }
  }

  async function renderTripMap(containerEl, trip, points, opts) {
    if (!containerEl) return;
    var options = opts && typeof opts === 'object' ? opts : {};
    if (options.tileStyle && TILE_PROVIDERS[options.tileStyle]) currentTileStyle = options.tileStyle;
    if (options.metric) currentMetric = options.metric;

    var L = await ensureLeafletLoaded();

    if (!mapInstance || mapInstance.getContainer() !== containerEl) {
      destroyMap();
      containerEl.innerHTML = '';
      mapInstance = L.map(containerEl, {
        zoomControl: true,
        attributionControl: true
      });
      mapLayerGroup = L.layerGroup().addTo(mapInstance);
    }

    // Update Tile Layer
    var prov = TILE_PROVIDERS[currentTileStyle] || TILE_PROVIDERS.dark;
    containerEl.classList.toggle('is-dark-tiles', Boolean(prov.darkFilter));
    if (tileLayerRef) {
      mapInstance.removeLayer(tileLayerRef);
    }
    tileLayerRef = L.tileLayer(prov.url, {
      attribution: prov.attribution,
      maxZoom: prov.maxZoom
    }).addTo(mapInstance);

    mapLayerGroup.clearLayers();
    hoverMarkerRef = null;

    if (!Array.isArray(points) || points.length < 2) {
      mapInstance.setView([49.8, 15.5], 7);
      return;
    }

    var range = getMetricRange(points, currentMetric, trip && trip.hasTurbo);
    var bounds = [];

    for (var i = 0; i < points.length - 1; i++) {
      var p0 = points[i];
      var p1 = points[i + 1];
      bounds.push([p0.lat, p0.lng]);

      var val = range.key === 'boost' ? Number(p1.boostBar || 0)
        : (range.key === 'fuel' ? Number(p1.fuelL100 || 0)
        : (range.key === 'gforce' ? Number(p1.gTotal || 0) : Number(p1.speed || 0)));

      var col = valueToHeatColor(val, range.min, range.max);
      L.polyline([[p0.lat, p0.lng], [p1.lat, p1.lng]], {
        color: col,
        weight: 5,
        opacity: 0.92,
        lineCap: 'round'
      }).addTo(mapLayerGroup);
    }
    bounds.push([points[points.length - 1].lat, points[points.length - 1].lng]);

    // POI markers using SVG/HTML divIcon (no external PNG images needed)
    var pois = (trip && Array.isArray(trip.pois)) ? trip.pois : [];
    for (var j = 0; j < pois.length; j++) {
      var poi = pois[j];
      var colP = poiColor(poi.type);
      var tag = poiShortTag(poi.type);
      var icon = L.divIcon({
        className: 'touge-poi-icon',
        html: '<div class="touge-poi-badge" style="border-color:' + colP + ';color:' + colP + ';">' + tag + '</div>',
        iconSize: [30, 22],
        iconAnchor: [15, 11]
      });
      var marker = L.marker([poi.lat, poi.lng], { icon: icon }).addTo(mapLayerGroup);
      marker.bindPopup('<strong>' + poi.label + '</strong>' + (poi.value ? '<br>' + poi.value : ''));
    }

    mapInstance.fitBounds(bounds, { padding: [26, 26], maxZoom: 16 });
    setTimeout(function () {
      if (mapInstance) mapInstance.invalidateSize();
    }, 120);
  }

  function renderElevationProfileSVG(containerEl, trip, points, onHoverPoint) {
    if (!containerEl) return;
    if (!Array.isArray(points) || points.length < 2) {
      containerEl.innerHTML = '<div class="empty-state">Nedostatek dat pro výškový profil.</div>';
      return;
    }

    var alts = points.map(function (p) {
      return (p.alt !== null && p.alt !== undefined && Number.isFinite(Number(p.alt))) ? Number(p.alt) : null;
    });
    var validAlts = alts.filter(function (a) { return a !== null; });
    if (validAlts.length < 2) {
      containerEl.innerHTML = '<div class="empty-state">GPS nedodalo výšková data — klikněte na „Zpřesnit výšku (Open-Meteo)“.</div>';
      return;
    }

    var minA = Math.min.apply(null, validAlts);
    var maxA = Math.max.apply(null, validAlts);
    var span = Math.max(10, maxA - minA);
    var w = 600, h = 110, padX = 8, padY = 14;
    var plotW = w - padX * 2, plotH = h - padY * 2;

    var coords = [];
    for (var i = 0; i < points.length; i++) {
      var a = alts[i] !== null ? alts[i] : minA;
      var x = padX + (i / (points.length - 1)) * plotW;
      var y = (padY + plotH) - ((a - minA) / span) * plotH;
      coords.push(x.toFixed(1) + ',' + y.toFixed(1));
    }
    var polyPts = coords.join(' ');
    var areaPts = padX + ',' + (padY + plotH) + ' ' + polyPts + ' ' + (w - padX) + ',' + (padY + plotH);

    containerEl.innerHTML =
      '<svg class="elev-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="Výškový profil trasy">' +
        '<line x1="' + padX + '" y1="' + (padY + plotH * 0.5) + '" x2="' + (w - padX) + '" y2="' + (padY + plotH * 0.5) + '" stroke="var(--border-color)" stroke-dasharray="3 3" />' +
        '<polygon points="' + areaPts + '" fill="var(--accent-primary)" opacity="0.18" />' +
        '<polyline points="' + polyPts + '" fill="none" stroke="var(--accent-primary)" stroke-width="2.2" stroke-linejoin="round" />' +
        '<line class="elev-cursor-line" x1="0" y1="' + padY + '" x2="0" y2="' + (padY + plotH) + '" stroke="#FFFFFF" stroke-width="1.2" opacity="0" />' +
        '<text x="' + (padX + 4) + '" y="12" fill="var(--text-muted)" font-size="10" font-family="JetBrains Mono, monospace">MAX ' + Math.round(maxA) + ' m</text>' +
        '<text x="' + (padX + 4) + '" y="' + (h - 3) + '" fill="var(--text-muted)" font-size="10" font-family="JetBrains Mono, monospace">MIN ' + Math.round(minA) + ' m</text>' +
        '<text class="elev-hover-readout" x="' + (w - padX - 4) + '" y="12" text-anchor="end" fill="var(--text-main)" font-size="10" font-family="JetBrains Mono, monospace">+' + (trip.elevGainM || 0) + ' m / -' + (trip.elevLossM || 0) + ' m</text>' +
      '</svg>';

    var svgEl = containerEl.querySelector('.elev-svg');
    var cursorLine = containerEl.querySelector('.elev-cursor-line');
    var readout = containerEl.querySelector('.elev-hover-readout');

    function handlePointer(clientX) {
      var rect = svgEl.getBoundingClientRect();
      if (!rect.width) return;
      var frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      var idx = Math.round(frac * (points.length - 1));
      var pt = points[idx];
      if (!pt) return;
      var xPos = padX + (idx / (points.length - 1)) * plotW;
      if (cursorLine) {
        cursorLine.setAttribute('x1', xPos.toFixed(1));
        cursorLine.setAttribute('x2', xPos.toFixed(1));
        cursorLine.setAttribute('opacity', '0.85');
      }
      if (readout) {
        var extra = trip && trip.hasTurbo ? (' · ' + Number(pt.boostBar || 0).toFixed(2) + ' bar') : '';
        readout.textContent = (pt.alt !== null ? pt.alt + ' m' : '-- m') + ' · ' + Math.round(pt.speed || 0) + ' km/h' + extra + ' · ' + Number(pt.gTotal || 0).toFixed(2) + ' G';
      }
      highlightMapPoint(pt);
      if (typeof onHoverPoint === 'function') onHoverPoint(pt, idx);
    }

    svgEl.addEventListener('mousemove', function (ev) { handlePointer(ev.clientX); });
    svgEl.addEventListener('touchmove', function (ev) {
      if (ev.touches && ev.touches[0]) handlePointer(ev.touches[0].clientX);
    }, { passive: true });
    svgEl.addEventListener('click', function (ev) { handlePointer(ev.clientX); });
  }

  function downloadBlob(content, filename, mime) {
    if (typeof document === 'undefined' || !URL || !URL.createObjectURL) return;
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function exportTripGPX(trip, points) {
    if (!trip || !Array.isArray(points) || points.length === 0) return '';
    var esc = function (s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    };
    var trkpts = points.map(function (p) {
      var ele = (p.alt !== null && p.alt !== undefined) ? '<ele>' + p.alt + '</ele>' : '';
      return '<trkpt lat="' + p.lat + '" lon="' + p.lng + '">' + ele + '<time>' + new Date(p.ts).toISOString() + '</time></trkpt>';
    }).join('\n      ');

    var gpx = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="OBD 2.0 Touge PWA" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      '  <metadata><name>' + esc(trip.title) + '</name></metadata>\n' +
      '  <trk><name>' + esc(trip.vehicleName || trip.title) + '</name><trkseg>\n      ' +
      trkpts +
      '\n    </trkseg></trk>\n</gpx>\n';

    downloadBlob(gpx, 'touge-' + trip.id + '.gpx', 'application/gpx+xml;charset=utf-8');
    return gpx;
  }

  function exportTripCSV(trip, points) {
    if (!trip || !Array.isArray(points) || points.length === 0) return '';
    var header = 'timestamp,lat,lng,alt_m,speed_kmh,rpm,boost_bar,fuel_l100,power_kw,coolant_c,g_total,g_lat,g_lon\n';
    var rows = points.map(function (p) {
      return [
        new Date(p.ts).toISOString(),
        p.lat, p.lng, p.alt !== null ? p.alt : '',
        p.speed, p.rpm, p.boostBar, p.fuelL100, p.kw, p.coolantC, p.gTotal, p.gLat, p.gLon
      ].join(',');
    });
    var csv = header + rows.join('\n') + '\n';
    downloadBlob(csv, 'touge-' + trip.id + '.csv', 'text/csv;charset=utf-8');
    return csv;
  }

  E46.Trips = {
    startRecording: startRecording,
    stopRecording: stopRecording,
    isRecording: function () { return recState.active; },
    getRecordingSnapshot: getRecordingSnapshot,
    onRecordingChange: onRecordingChange,
    feedTelemetryFrame: feedTelemetryFrame,
    saveComputedTrip: saveComputedTrip,
    listTrips: listTrips,
    loadTrip: loadTrip,
    removeTrip: removeTrip,
    refineTripElevation: refineTripElevation,
    renderTripMap: renderTripMap,
    renderElevationProfileSVG: renderElevationProfileSVG,
    destroyMap: destroyMap,
    exportTripGPX: exportTripGPX,
    exportTripCSV: exportTripCSV
  };
})(typeof window !== 'undefined' ? window : globalThis, document);
