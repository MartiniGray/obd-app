/**
 * IndexedDB Offline Storage Engine for OBD 2.0 Telemetry PWA
 * Stores: vehicles (VIN cache + garage profiles), trips (summaries), trip_points (GPS+OBD+G logs)
 * Exports: window.E46.DB
 */
(function (global) {
  'use strict';

  var E46 = (global.E46 = global.E46 || {});

  var DB_NAME = 'obd2_touge_db_v1';
  var DB_VERSION = 1;
  var STORE_VEHICLES = 'vehicles';
  var STORE_TRIPS = 'trips';
  var STORE_POINTS = 'trip_points';
  var FALLBACK_PREFIX = 'obd2_idb_fallback_';

  var dbPromise = null;
  var memoryFallback = {
    vehicles: {},
    trips: {},
    trip_points: {}
  };

  function hasIndexedDB() {
    try {
      return typeof global.indexedDB !== 'undefined' && global.indexedDB !== null;
    } catch (_) {
      return false;
    }
  }

  function clone(val) {
    return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    if (!hasIndexedDB()) {
      dbPromise = Promise.resolve(null);
      return dbPromise;
    }

    dbPromise = new Promise(function (resolve) {
      try {
        var req = global.indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = function (ev) {
          var db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_VEHICLES)) {
            var vStore = db.createObjectStore(STORE_VEHICLES, { keyPath: 'id' });
            vStore.createIndex('vin', 'vin', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_TRIPS)) {
            var tStore = db.createObjectStore(STORE_TRIPS, { keyPath: 'id' });
            tStore.createIndex('startedAt', 'startedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_POINTS)) {
            db.createObjectStore(STORE_POINTS, { keyPath: 'tripId' });
          }
        };

        req.onsuccess = function (ev) {
          resolve(ev.target.result);
        };

        req.onerror = function () {
          resolve(null);
        };
      } catch (_) {
        resolve(null);
      }
    });

    return dbPromise;
  }

  function lsRead(storeName) {
    try {
      var raw = global.localStorage && global.localStorage.getItem(FALLBACK_PREFIX + storeName);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return memoryFallback[storeName] || {};
  }

  function lsWrite(storeName, map) {
    memoryFallback[storeName] = map;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(FALLBACK_PREFIX + storeName, JSON.stringify(map));
      }
    } catch (_) {}
  }

  function txOp(storeName, mode, opFn) {
    return openDB().then(function (db) {
      if (!db) return opFn(null);
      return new Promise(function (resolve, reject) {
        try {
          var tx = db.transaction(storeName, mode);
          var store = tx.objectStore(storeName);
          var req = opFn(store);
          if (req && typeof req.onsuccess !== 'undefined') {
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error || new Error('IndexedDB error')); };
          } else {
            tx.oncomplete = function () { resolve(true); };
            tx.onerror = function () { reject(tx.error || new Error('IndexedDB tx error')); };
          }
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  function getVehicles() {
    return txOp(STORE_VEHICLES, 'readonly', function (store) {
      if (!store) {
        var map = lsRead(STORE_VEHICLES);
        return Promise.resolve(Object.keys(map).map(function (k) { return clone(map[k]); }));
      }
      return store.getAll();
    }).then(function (list) {
      return Array.isArray(list) ? list : [];
    }).catch(function () {
      var map = lsRead(STORE_VEHICLES);
      return Object.keys(map).map(function (k) { return clone(map[k]); });
    });
  }

  function saveVehicle(vehicle) {
    if (!vehicle || !vehicle.id) return Promise.resolve(null);
    var record = clone(vehicle);
    record.updatedAt = Date.now();
    return txOp(STORE_VEHICLES, 'readwrite', function (store) {
      if (!store) {
        var map = lsRead(STORE_VEHICLES);
        map[record.id] = record;
        lsWrite(STORE_VEHICLES, map);
        return Promise.resolve(record);
      }
      return store.put(record);
    }).then(function () {
      return record;
    }).catch(function () {
      var map = lsRead(STORE_VEHICLES);
      map[record.id] = record;
      lsWrite(STORE_VEHICLES, map);
      return record;
    });
  }

  function deleteVehicle(id) {
    if (!id) return Promise.resolve(false);
    return txOp(STORE_VEHICLES, 'readwrite', function (store) {
      if (!store) {
        var map = lsRead(STORE_VEHICLES);
        delete map[id];
        lsWrite(STORE_VEHICLES, map);
        return Promise.resolve(true);
      }
      return store.delete(id);
    }).then(function () {
      return true;
    }).catch(function () {
      return false;
    });
  }

  function getTrips() {
    return txOp(STORE_TRIPS, 'readonly', function (store) {
      if (!store) {
        var map = lsRead(STORE_TRIPS);
        return Promise.resolve(Object.keys(map).map(function (k) { return clone(map[k]); }));
      }
      return store.getAll();
    }).then(function (list) {
      var arr = Array.isArray(list) ? list : [];
      arr.sort(function (a, b) { return (b.startedAt || 0) - (a.startedAt || 0); });
      return arr;
    }).catch(function () {
      return [];
    });
  }

  function saveTrip(summary, points) {
    if (!summary || !summary.id) return Promise.resolve(null);
    var cleanSummary = clone(summary);
    return openDB().then(function (db) {
      if (!db) {
        var tMap = lsRead(STORE_TRIPS);
        tMap[cleanSummary.id] = cleanSummary;
        lsWrite(STORE_TRIPS, tMap);
        if (Array.isArray(points)) {
          memoryFallback.trip_points[cleanSummary.id] = clone(points);
        }
        return cleanSummary;
      }
      return new Promise(function (resolve, reject) {
        try {
          var stores = Array.isArray(points) ? [STORE_TRIPS, STORE_POINTS] : [STORE_TRIPS];
          var tx = db.transaction(stores, 'readwrite');
          tx.objectStore(STORE_TRIPS).put(cleanSummary);
          if (Array.isArray(points)) {
            tx.objectStore(STORE_POINTS).put({
              tripId: cleanSummary.id,
              points: points
            });
          }
          tx.oncomplete = function () { resolve(cleanSummary); };
          tx.onerror = function () { reject(tx.error || new Error('Failed saving trip')); };
        } catch (err) {
          reject(err);
        }
      });
    }).catch(function () {
      return cleanSummary;
    });
  }

  function getTripPoints(tripId) {
    if (!tripId) return Promise.resolve([]);
    return txOp(STORE_POINTS, 'readonly', function (store) {
      if (!store) {
        return Promise.resolve({ points: memoryFallback.trip_points[tripId] || [] });
      }
      return store.get(tripId);
    }).then(function (rec) {
      return rec && Array.isArray(rec.points) ? rec.points : [];
    }).catch(function () {
      return memoryFallback.trip_points[tripId] || [];
    });
  }

  function deleteTrip(tripId) {
    if (!tripId) return Promise.resolve(false);
    return openDB().then(function (db) {
      if (!db) {
        var tMap = lsRead(STORE_TRIPS);
        delete tMap[tripId];
        lsWrite(STORE_TRIPS, tMap);
        delete memoryFallback.trip_points[tripId];
        return true;
      }
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction([STORE_TRIPS, STORE_POINTS], 'readwrite');
          tx.objectStore(STORE_TRIPS).delete(tripId);
          tx.objectStore(STORE_POINTS).delete(tripId);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (_) {
          resolve(false);
        }
      });
    });
  }

  E46.DB = {
    init: openDB,
    getVehicles: getVehicles,
    saveVehicle: saveVehicle,
    deleteVehicle: deleteVehicle,
    getTrips: getTrips,
    saveTrip: saveTrip,
    getTripPoints: getTripPoints,
    deleteTrip: deleteTrip
  };
})(typeof window !== 'undefined' ? window : globalThis);
