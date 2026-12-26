/**
 * Diagnostics Guard (Safety Thermal Readiness 75°C, Turbo Leak Detector, Mode 03/04 DTCs)
 * Exports: window.E46.Diagnostics
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'e46_m47n_limits_v1';
  var MIGRATION_KEY = 'obd2_limits_75c_migrated_v1';

  var DEFAULT_LIMITS = Object.freeze({
    coldTempMax: 75,
    coldRpmMax: 2500,
    overheatTemp: 98,
    shiftRpm: 4450,
    boostLeakDropBar: 0.35
  });

  var LIMIT_RANGES = Object.freeze({
    coldTempMax: { min: 30, max: 90, integer: true },
    coldRpmMax: { min: 1500, max: 4500, integer: true },
    overheatTemp: { min: 85, max: 120, integer: true },
    shiftRpm: { min: 2800, max: 8500, integer: true },
    boostLeakDropBar: { min: 0.10, max: 1.00, integer: false }
  });

  var M47N_BOOST_LEAK_HINTS = Object.freeze([
    'Zkontrolujte podtlakové hadičky VNT regulace turba (GT1749V) a měnič tlaku (Pierburg ventil).',
    'Prověřte těsnost tlakových hadic mezi turbem, intercoolerem a EGR ventilem.',
    'Zkontrolujte prasklé koleno sání u EGR / škrticí klapky a utažení spon.',
    'Ověřte čistotu a funkci snímače plnicího tlaku v sání (MAP senzor na zadní straně sacího potrubí).'
  ]);

  var GENERIC_BOOST_LEAK_HINTS = Object.freeze([
    'Zkontrolujte těsnost tlakových hadic mezi turbem, intercoolerem a sáním.',
    'Prověřte podtlakové ovládání wastegate / VNT regulace turba.',
    'Ověřte čistotu a zapojení snímače plnicího tlaku (MAP).'
  ]);

  var DTC_DICTIONARY = Object.freeze({
    P0087: {
      code: 'P0087',
      title: 'Nízký tlak paliva v Common Railu',
      description: 'Tlak paliva v rozdělovací liště nedosahuje požadované hodnoty řídicí jednotky.',
      severity: 'high',
      m47nHint: 'Zkontrolujte podávací čerpadlo pod prahem řidiče, palivový filtr, regulátor tlaku (DRV) a přepady vstřikovačů.'
    },
    P0088: {
      code: 'P0088',
      title: 'Příliš vysoký tlak paliva v Common Railu',
      description: 'Tlak v palivové liště překročil horní povolenou mez.',
      severity: 'high',
      m47nHint: 'Prověřte regulační ventil tlaku paliva (DRV) na vysokotlakém čerpadle a snímač tlaku na railu.'
    },
    P0089: {
      code: 'P0089',
      title: 'Porucha regulátoru tlaku paliva',
      description: 'Nesoulad mezi požadovaným a skutečným tlakem paliva v regulaci.',
      severity: 'high',
      m47nHint: 'Zkontrolujte ventil DRV / ZME na vysokotlakém čerpadle a těsnost vstřikovačů.'
    },
    P0100: {
      code: 'P0100',
      title: 'Obvod váhy vzduchu (MAF) — porucha',
      description: 'Chyba elektrického obvodu nebo signálu měřiče hmotnosti nasávaného vzduchu.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte konektor váhy vzduchu, napájení 12V/5V a těsnost sání za filtrem.'
    },
    P0101: {
      code: 'P0101',
      title: 'Váha vzduchu (MAF) mimo rozsah / věrohodnost',
      description: 'Měřený průtok vzduchu neodpovídá otáčkám motoru a plnicímu tlaku.',
      severity: 'medium',
      m47nHint: 'Znečištěná váha vzduchu, ucpaný vzduchový filtr, zaseklý EGR ventil nebo únik tlaku za turbem.'
    },
    P0102: {
      code: 'P0102',
      title: 'Nízký vstupní signál váhy vzduchu (MAF)',
      description: 'Napětí signálu váhy vzduchu je trvale pod spodní mezí.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte konektor, ukostření a kabelový svazek k váze vzduchu za airboxem.'
    },
    P0103: {
      code: 'P0103',
      title: 'Vysoký vstupní signál váhy vzduchu (MAF)',
      description: 'Napětí signálu váhy vzduchu překročilo horní mez.',
      severity: 'medium',
      m47nHint: 'Prověřte zkrat na plus v kabeláži MAF nebo vadný senzor.'
    },
    P0105: {
      code: 'P0105',
      title: 'Porucha obvodu snímače tlaku v sání (MAP)',
      description: 'Chyba snímače absolutního tlaku v sacím potrubí.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte MAP senzor na sacím potrubí a jeho konektor.'
    },
    P0106: {
      code: 'P0106',
      title: 'Snímač tlaku v sání (MAP) mimo rozsah',
      description: 'Signál plnicího tlaku neodpovídá atmosférickému tlaku nebo zátěži.',
      severity: 'medium',
      m47nHint: 'Vyčistěte MAP senzor a porovnejte hodnotu tlaku při vypnutém motoru (~101 kPa).'
    },
    P0110: {
      code: 'P0110',
      title: 'Porucha snímače teploty nasávaného vzduchu (IAT)',
      description: 'Elektrická závada snímače teploty vzduchu v sání / MAF.',
      severity: 'low',
      m47nHint: 'Zkontrolujte konektory váhy vzduchu a čidla IAT.'
    },
    P0112: {
      code: 'P0112',
      title: 'Nízké napětí obvodu teploty nasávaného vzduchu',
      description: 'Zkrat na kostru v obvodu čidla IAT.',
      severity: 'low',
      m47nHint: 'Prověřte kabeláž ke snímači teploty vzduchu a kontakty konektoru.'
    },
    P0113: {
      code: 'P0113',
      title: 'Vysoké napětí obvodu teploty nasávaného vzduchu',
      description: 'Přerušený obvod nebo odpojený snímač teploty vzduchu.',
      severity: 'low',
      m47nHint: 'Zkontrolujte zapojení konektoru váhy vzduchu a čidla teploty sání.'
    },
    P0115: {
      code: 'P0115',
      title: 'Porucha snímače teploty chladicí kapaliny (ECT)',
      description: 'Chybný nebo nekonzistentní signál teploty motoru.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte čidlo teploty chladicí kapaliny a jeho kabeláž.'
    },
    P0116: {
      code: 'P0116',
      title: 'Teplota chladicí kapaliny mimo rozsah / termostat',
      description: 'Motor se ohřívá příliš pomalu nebo teplota nesouhlasí s jízdním režimem.',
      severity: 'low',
      m47nHint: 'Zkontrolujte hlavní termostat (u BMW M47N i EGR termostat — motor nedosáhne 88 °C).'
    },
    P0117: {
      code: 'P0117',
      title: 'Nízké napětí čidla teploty chladicí kapaliny',
      description: 'Zkrat na kostru v okruhu snímače teploty kapaliny.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte izolaci kabelu čidla ECT.'
    },
    P0118: {
      code: 'P0118',
      title: 'Vysoké napětí čidla teploty chladicí kapaliny',
      description: 'Přerušený obvod nebo vadný snímač teploty chladicí kapaliny (hlásí -40 °C).',
      severity: 'medium',
      m47nHint: 'Zkontrolujte konektor čidla teploty nebo čidlo vyměňte.'
    },
    P0130: {
      code: 'P0130',
      title: 'Porucha obvodu lambda sondy (Bank 1 Senzor 1)',
      description: 'Chyba regulace směsi na přední lambda sondě (benzínové motory).',
      severity: 'medium',
      m47nHint: 'Zkontrolujte vyhřívání lambda sondy, konektor pod vozem a netěsnosti výfuku před sondou.'
    },
    P0171: {
      code: 'P0171',
      title: 'Příliš chudá směs (System Too Lean)',
      description: 'Řídicí jednotka koriguje chudou směs na horní hranici adaptací.',
      severity: 'medium',
      m47nHint: 'Hledejte přisávání falešného vzduchu za škrticí klapkou, prasklou podtlakovou hadičku nebo slabé palivové čerpadlo.'
    },
    P0180: {
      code: 'P0180',
      title: 'Porucha snímače teploty paliva',
      description: 'Chybný signál teploty paliva v nízkotlakém okruhu.',
      severity: 'low',
      m47nHint: 'Zkontrolujte snímač teploty paliva na přívodním potrubí.'
    },
    P0190: {
      code: 'P0190',
      title: 'Porucha snímače tlaku paliva v railu',
      description: 'Elektrická závada čidla tlaku na Common Rail liště.',
      severity: 'high',
      m47nHint: 'Zkontrolujte 3pinový konektor snímače tlaku na konci rail lišty.'
    },
    P0191: {
      code: 'P0191',
      title: 'Snímač tlaku paliva mimo věrohodný rozsah',
      description: 'Hodnota tlaku z rail senzoru neodpovídá provoznímu stavu.',
      severity: 'high',
      m47nHint: 'Prověřte konektor snímače railu, tlak podávacího čerpadla a regulátor tlaku.'
    },
    P0234: {
      code: 'P0234',
      title: 'Překročení plnicího tlaku turba (Overboost)',
      description: 'Skutečný plnicí tlak turba překročil cílovou hodnotu ECU.',
      severity: 'high',
      m47nHint: 'Zatuhlá VNT geometrie lopatek turba od sazí, vadný měnič tlaku nebo zablokovaný aktuátor.'
    },
    P0235: {
      code: 'P0235',
      title: 'Porucha obvodu plnicího tlaku turba',
      description: 'Chyba komunikace nebo napětí snímače plnicího tlaku.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte MAP senzor na sacím potrubí a přívodní svazek.'
    },
    P0238: {
      code: 'P0238',
      title: 'Vysoký signál snímače plnicího tlaku (MAP)',
      description: 'Signál MAP senzoru překročil horní limit napětí.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte zkrat kabeláže MAP senzoru nebo vadný snímač tlaku.'
    },
    P0243: {
      code: 'P0243',
      title: 'Porucha elektroventilu regulace turba (VNT)',
      description: 'Přerušený nebo zkratovaný obvod podtlakového měniče tlaku.',
      severity: 'high',
      m47nHint: 'Zkontrolujte konektor a odpor cívky měniče tlaku turba.'
    },
    P0299: {
      code: 'P0299',
      title: 'Nedostatečný plnicí tlak turba (Underboost)',
      description: 'Skutečný plnicí tlak nedosahuje požadavku ECU — motor ztrácí tah.',
      severity: 'high',
      m47nHint: 'Zkontrolujte podtlakové hadičky k VNT regulaci, prasklou hadici intercooleru nebo koleno sání.'
    },
    P0300: {
      code: 'P0300',
      title: 'Náhodné / vícenásobné vynechávání zážehu (Misfire)',
      description: 'Detekováno vynechávání zapalování ve více válcích.',
      severity: 'high',
      m47nHint: 'Zkontrolujte zapalovací svíčky, cívky/kabely a tlak paliva.'
    },
    P0335: {
      code: 'P0335',
      title: 'Porucha snímače otáček klikové hřídele (CKP)',
      description: 'Chybějící nebo přerušovaný signál polohy klikového hřídele.',
      severity: 'high',
      m47nHint: 'Motor může hůře startovat nebo zhasínat za tepla. Zkontrolujte snímač klikové hřídele.'
    },
    P0340: {
      code: 'P0340',
      title: 'Porucha snímače vačkové hřídele (CMP)',
      description: 'Chyba synchronizace nebo signálu čidla vačky.',
      severity: 'high',
      m47nHint: 'Zkontrolujte snímač vačky a jeho konektor (častá příčina horších teplých startů).'
    },
    P0380: {
      code: 'P0380',
      title: 'Chyba okruhu žhavicích svíček',
      description: 'Závada žhavení — jedna či více žhavicích svíček nebo jednotka žhavení.',
      severity: 'low',
      m47nHint: 'Zkontrolujte odpor žhavicích svíček (cca 0,5–1,2 Ω) a řídicí modul žhavení.'
    },
    P0400: {
      code: 'P0400',
      title: 'Porucha průtoku recirkulace výfukových plynů (EGR)',
      description: 'Průtok EGR neodpovídá řízení ECU.',
      severity: 'medium',
      m47nHint: 'Vyčistěte EGR ventil od karbonu a zkontrolujte podtlakové ovládání.'
    },
    P0401: {
      code: 'P0401',
      title: 'Nedostatečný průtok EGR',
      description: 'ECU detekuje příliš malý pokles průtoku vzduchu při otevření EGR.',
      severity: 'medium',
      m47nHint: 'Zanesený nebo zaslepený EGR ventil, prasklá hadička nebo vadný podtlakový ventil.'
    },
    P0420: {
      code: 'P0420',
      title: 'Nízká účinnost katalyzátoru (Bank 1)',
      description: 'Zadní lambda sonda hlásí nedostatečnou kapacitu katalyzátoru.',
      severity: 'low',
      m47nHint: 'Prověřte těsnost výfuku před zadní lambdou, stav sondy a kondici katalyzátoru.'
    },
    P0500: {
      code: 'P0500',
      title: 'Chyba signálu rychlosti vozidla (VSS)',
      description: 'Chybí signál rychlosti vozidla z jednotky ABS/ převodovky.',
      severity: 'medium',
      m47nHint: 'Prověřte snímače ABS / čidlo rychlosti na převodovce.'
    },
    P0560: {
      code: 'P0560',
      title: 'Porucha napájecího napětí systému',
      description: 'Napětí palubní sítě mimo očekávaný rozsah.',
      severity: 'medium',
      m47nHint: 'Zkontrolujte baterii, ukostření motoru a dobíjení alternátoru (cílově 13,8–14,4 V).'
    },
    P1470: {
      code: 'P1470',
      title: 'BMW DDE: Odchylka regulace plnicího tlaku turba',
      description: 'Pozitivní nebo negativní odchylka plnicího tlaku v regulační smyčce VNT.',
      severity: 'high',
      m47nHint: 'Zkontrolujte podtlakové vedení VNT, měnič tlaku Pierburg, těsnost hadic intercooleru a chod VNT táhla.'
    },
    U0100: {
      code: 'U0100',
      title: 'Ztráta komunikace s řídicí jednotkou motoru (ECU)',
      description: 'Výpadek zpráv na CAN sběrnici mezi jednotkami.',
      severity: 'high',
      m47nHint: 'Zkontrolujte napájení řídicí jednotky, hlavní relé a vedení CAN-H / CAN-L.'
    }
  });

  var leakTracker = {
    startedAt: null,
    lastFrameAt: null,
    consecutiveDeficitFrames: 0
  };

  var prevThermalState = null;

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
  }

  function roundTo(num, decimals) {
    var factor = Math.pow(10, decimals);
    return Math.round(num * factor) / factor;
  }

  function safeReadStorage(key) {
    try {
      if (typeof global.localStorage !== 'undefined' && global.localStorage) {
        return global.localStorage.getItem(key);
      }
    } catch (_) {}
    return null;
  }

  function safeWriteStorage(key, value) {
    try {
      if (typeof global.localStorage !== 'undefined' && global.localStorage) {
        global.localStorage.setItem(key, value);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function normalizeLimits(raw) {
    var result = {
      coldTempMax: DEFAULT_LIMITS.coldTempMax,
      coldRpmMax: DEFAULT_LIMITS.coldRpmMax,
      overheatTemp: DEFAULT_LIMITS.overheatTemp,
      shiftRpm: DEFAULT_LIMITS.shiftRpm,
      boostLeakDropBar: DEFAULT_LIMITS.boostLeakDropBar
    };

    if (raw && typeof raw === 'object') {
      var keys = Object.keys(LIMIT_RANGES);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') {
          var parsed = Number(raw[key]);
          if (Number.isFinite(parsed)) {
            var range = LIMIT_RANGES[key];
            var clamped = clamp(parsed, range.min, range.max);
            result[key] = range.integer ? Math.round(clamped) : roundTo(clamped, 2);
          }
        }
      }
    }

    if (result.overheatTemp < result.coldTempMax + 5) {
      result.overheatTemp = clamp(result.coldTempMax + 5, LIMIT_RANGES.overheatTemp.min, LIMIT_RANGES.overheatTemp.max);
    }

    return result;
  }

  function getLimits() {
    var rawStr = safeReadStorage(STORAGE_KEY);
    if (!rawStr) {
      return normalizeLimits(null);
    }
    try {
      var parsed = JSON.parse(rawStr);
      // One-time upgrade of untouched old default 65°C -> 75°C
      if (parsed && Number(parsed.coldTempMax) === 65 && !safeReadStorage(MIGRATION_KEY)) {
        parsed.coldTempMax = DEFAULT_LIMITS.coldTempMax;
        safeWriteStorage(STORAGE_KEY, JSON.stringify(normalizeLimits(parsed)));
        safeWriteStorage(MIGRATION_KEY, '1');
      }
      return normalizeLimits(parsed);
    } catch (_) {
      return normalizeLimits(null);
    }
  }

  function saveLimits(partial) {
    var current = getLimits();
    var merged = Object.assign({}, current, partial && typeof partial === 'object' ? partial : {});
    var normalized = normalizeLimits(merged);
    safeWriteStorage(STORAGE_KEY, JSON.stringify(normalized));
    safeWriteStorage(MIGRATION_KEY, '1');
    return normalized;
  }

  function resetLimits() {
    var defaults = normalizeLimits(null);
    safeWriteStorage(STORAGE_KEY, JSON.stringify(defaults));
    return defaults;
  }

  function estimateExpectedBoostBar(rpm, mafGs, normLoadEst, demoLeakForced) {
    if (demoLeakForced && rpm < 1800) return 1.15;
    if (rpm < 1050) return 0.05;

    var rpmCeilingBar;
    if (rpm < 1350) {
      rpmCeilingBar = 0.05 + ((rpm - 1050) / 300) * 0.20;
    } else if (rpm < 2000) {
      rpmCeilingBar = 0.25 + ((rpm - 1350) / 650) * 0.85;
    } else if (rpm <= 3800) {
      rpmCeilingBar = 1.15 + Math.sin(((rpm - 2000) / 1800) * Math.PI * 0.65) * 0.20;
    } else {
      rpmCeilingBar = Math.max(0.95, 1.32 - ((rpm - 3800) / 1400) * 0.30);
    }

    var mafScale;
    if (mafGs <= 18) {
      mafScale = 0.08;
    } else if (mafGs < 45) {
      mafScale = 0.08 + ((mafGs - 18) / 27) * 0.62;
    } else {
      mafScale = 0.85 + clamp((mafGs - 45) / 55, 0, 1) * 0.15;
    }

    var demandScale = mafScale;
    if (normLoadEst !== null) {
      var loadScale = normLoadEst >= 0.55
        ? 0.85 + ((normLoadEst - 0.55) / 0.45) * 0.15
        : normLoadEst * 0.72;
      if (normLoadEst < 0.25 && !demoLeakForced) {
        demandScale = Math.min(mafScale, 0.22);
      } else {
        demandScale = Math.max(mafScale, loadScale);
      }
    }

    var expected = rpmCeilingBar * demandScale;
    if (rpm >= 2000 && (mafGs > 45 || (normLoadEst !== null && normLoadEst >= 0.60) || demoLeakForced)) {
      expected = clamp(expected, 0.95, 1.35);
    } else {
      expected = clamp(expected, 0, 1.35);
    }
    return roundTo(expected, 2);
  }

  function evaluateBoostLeak(frame, limits, nowMs, hasTurbo, isBmwM47N) {
    if (hasTurbo === false) {
      leakTracker.startedAt = null;
      leakTracker.consecutiveDeficitFrames = 0;
      return {
        state: 'DISABLED',
        expectedBar: 0,
        actualBar: 0,
        deficitBar: 0,
        message: 'Atmosférický motor (bez turba).',
        hints: []
      };
    }

    var hintPool = isBmwM47N !== false ? M47N_BOOST_LEAK_HINTS : GENERIC_BOOST_LEAK_HINTS;
    var rpm = frame && Number.isFinite(Number(frame.rpm)) ? Math.max(0, Number(frame.rpm)) : 0;
    var actualBar = frame && frame.boostBar !== null && frame.boostBar !== undefined && Number.isFinite(Number(frame.boostBar))
      ? Number(frame.boostBar)
      : 0;
    var mafGs = frame && frame.mafGs !== null && frame.mafGs !== undefined && Number.isFinite(Number(frame.mafGs))
      ? Math.max(0, Number(frame.mafGs))
      : 0;

    var normLoadEst = null;
    if (frame && frame.loadEst !== null && frame.loadEst !== undefined && Number.isFinite(Number(frame.loadEst))) {
      var rawLoad = Number(frame.loadEst);
      normLoadEst = rawLoad > 1.05 ? clamp(rawLoad / 100, 0, 1) : clamp(rawLoad, 0, 1);
    }

    var demoLeakForced = Boolean(frame && frame.demoFaults && frame.demoFaults.boostLeak);
    var expectedBar = estimateExpectedBoostBar(rpm, mafGs, normLoadEst, demoLeakForced);
    var actualRounded = roundTo(actualBar, 2);
    var rawDeficit = expectedBar - actualBar;
    var deficitBar = roundTo(Math.max(0, rawDeficit), 2);

    var highDemand = demoLeakForced || (rpm >= 1850 && expectedBar >= 0.75);
    var isContinuousStream = leakTracker.lastFrameAt !== null &&
      nowMs >= leakTracker.lastFrameAt &&
      (nowMs - leakTracker.lastFrameAt) < 1500;

    if (!isContinuousStream) {
      leakTracker.startedAt = null;
      leakTracker.consecutiveDeficitFrames = 0;
    }
    leakTracker.lastFrameAt = nowMs;

    var state = 'OK';
    var message = 'Plnicí tlak turba odpovídá zátěži motoru.';
    var hints = [];

    if (highDemand && deficitBar >= limits.boostLeakDropBar) {
      if (leakTracker.startedAt === null) leakTracker.startedAt = nowMs;
      leakTracker.consecutiveDeficitFrames += 1;

      var elapsedLeakMs = nowMs - leakTracker.startedAt;
      var clearMismatch = deficitBar >= roundTo(limits.boostLeakDropBar + 0.15, 2) || !isContinuousStream;
      var sustained = elapsedLeakMs >= 800 || leakTracker.consecutiveDeficitFrames >= 3;

      if (demoLeakForced || sustained || clearMismatch) {
        state = 'LEAK';
        message = 'Únik plnicího tlaku turba (deficit ' + deficitBar.toFixed(2) + ' bar)!';
        hints = hintPool.slice();
      } else {
        state = 'SUSPECT';
        message = 'Podezření na pomalý náběh / únik tlaku (' + deficitBar.toFixed(2) + ' bar).';
        hints = hintPool.slice(0, 2);
      }
    } else if (highDemand && deficitBar >= roundTo(limits.boostLeakDropBar * 0.65, 2)) {
      leakTracker.startedAt = null;
      leakTracker.consecutiveDeficitFrames = 0;
      state = 'SUSPECT';
      message = 'Mírný pokles plnicího tlaku oproti cíli — sledujte v zátěži.';
      hints = hintPool.slice(0, 2);
    } else {
      leakTracker.startedAt = null;
      leakTracker.consecutiveDeficitFrames = 0;
      if (rpm < 1350 || expectedBar < 0.35) {
        message = 'Volnoběh / nízká zátěž — plnicí tlak v normě.';
      }
    }

    return {
      state: state,
      expectedBar: expectedBar,
      actualBar: actualRounded,
      deficitBar: deficitBar,
      message: message,
      hints: hints
    };
  }

  function evaluateSafety(frame, context) {
    var limits = getLimits();
    var safeFrame = frame && typeof frame === 'object' ? frame : {};
    var ctx = context && typeof context === 'object' ? context : {};

    var rpm = Number.isFinite(Number(safeFrame.rpm)) ? Number(safeFrame.rpm) : 0;
    var hasCoolant = safeFrame.coolantC !== null &&
      safeFrame.coolantC !== undefined &&
      Number.isFinite(Number(safeFrame.coolantC));
    var coolantC = hasCoolant ? Number(safeFrame.coolantC) : 86;

    var thermalState;
    var thermalLabel;
    var thermalMessage;
    var thermalAura;

    if (coolantC >= limits.overheatTemp) {
      thermalState = 'OVERHEAT_CRIT';
      thermalLabel = 'PŘEHŘÁTÍ';
      thermalMessage = 'Teplota chladicí kapaliny přesáhla limit!';
      thermalAura = 'overheat';
    } else if (coolantC < limits.coldTempMax && rpm > limits.coldRpmMax) {
      thermalState = 'COLD_REV_WARN';
      thermalLabel = 'STUDENÝ MOTOR';
      thermalMessage = 'Motor pod ' + limits.coldTempMax + ' °C — držte pod ' + limits.coldRpmMax + ' RPM!';
      thermalAura = 'cold';
    } else if (coolantC < limits.coldTempMax) {
      thermalState = 'COLD_OK';
      thermalLabel = 'OHŘÍVÁNÍ';
      thermalMessage = 'Motor se ohřívá (< ' + limits.coldTempMax + ' °C) — nevytáčet.';
      thermalAura = 'cold';
    } else {
      thermalState = 'OPTIMAL';
      thermalLabel = 'OHŘÁTO · OK';
      thermalMessage = 'Motor dosáhl ' + limits.coldTempMax + '+ °C — připraven k plnému zatížení.';
      thermalAura = 'ready';
    }

    var justReachedReady = Boolean(
      (prevThermalState === 'COLD_OK' || prevThermalState === 'COLD_REV_WARN') &&
      thermalState === 'OPTIMAL'
    );
    prevThermalState = thermalState;

    var silentCornerOnly = Boolean(
      ctx.isDragMode ||
      ctx.isShiftFlashing ||
      (ctx.activeScreen === 'drag' && ctx.rideSubTab !== 'map')
    );

    var shouldPlayAudio = (thermalState === 'OVERHEAT_CRIT' || thermalState === 'COLD_REV_WARN') &&
      !silentCornerOnly;

    var nowMs = Number.isFinite(Number(safeFrame.timestamp))
      ? Number(safeFrame.timestamp)
      : Date.now();

    var hasTurbo = ctx.hasTurbo !== undefined
      ? Boolean(ctx.hasTurbo)
      : (!global.E46 || !global.E46.Garage ? true : global.E46.Garage.getCapabilities().hasTurbo);

    var activeVeh = global.E46 && global.E46.Garage ? global.E46.Garage.getActiveVehicle() : null;
    var isBmwM47N = activeVeh ? (activeVeh.id === 'preset_bmw_e46' || activeVeh.make === 'BMW') : true;

    var boostLeak = evaluateBoostLeak(safeFrame, limits, nowMs, hasTurbo, isBmwM47N);

    var activeFaultCount = 0;
    if (thermalState === 'OVERHEAT_CRIT' || thermalState === 'COLD_REV_WARN') activeFaultCount += 1;
    if (boostLeak.state === 'LEAK') activeFaultCount += 1;

    var summaryText = 'VŠE V NORMĚ';
    if (thermalState === 'OVERHEAT_CRIT') summaryText = 'PŘEHŘÁTÍ MOTORU';
    else if (boostLeak.state === 'LEAK') summaryText = 'ÚNIK TLAKU TURBA';
    else if (thermalState === 'COLD_REV_WARN') summaryText = 'STUDENÝ MOTOR (VYSOKÉ OT.)';
    else if (boostLeak.state === 'SUSPECT') summaryText = 'SLEDOVAT TLAK TURBA';
    else if (thermalState === 'COLD_OK') summaryText = 'OHŘÍVÁNÍ (< ' + limits.coldTempMax + ' °C)';

    return {
      thermalState: thermalState,
      thermalAura: thermalAura,
      justReachedReady: justReachedReady,
      thermalLabel: thermalLabel,
      thermalMessage: thermalMessage,
      silentCornerOnly: silentCornerOnly,
      shouldPlayAudio: shouldPlayAudio,
      boostLeak: boostLeak,
      activeFaultCount: activeFaultCount,
      summaryText: summaryText
    };
  }

  function decodeDtcBytes(hi, lo) {
    if ((hi === 0 && lo === 0) || (hi === 0xFF && lo === 0xFF)) return null;
    var letters = ['P', 'C', 'B', 'U'];
    var letter = letters[(hi >> 6) & 0x03];
    var d1 = (hi >> 4) & 0x03;
    var d2 = (hi & 0x0F).toString(16).toUpperCase();
    var d34 = lo.toString(16).toUpperCase().padStart(2, '0');
    return letter + String(d1) + d2 + d34;
  }

  function buildFallbackDtc(code) {
    var normalized = String(code || '').toUpperCase();
    var prefix = normalized.slice(0, 2);
    var title = 'Chybový kód ' + normalized;
    var description = 'Obecný diagnostický chybový kód OBD-II.';
    var severity = 'medium';
    var m47nHint = 'Doporučujeme ověřit detailní freeze-frame hodnoty a příslušný senzor/kabeláž.';

    if (prefix === 'P0') {
      description = 'Standardizovaná závada hnacího ústrojí (ISO/SAE).';
    } else if (prefix === 'P1' || prefix === 'P3') {
      title = 'Výrobní kód ' + normalized;
      description = 'Výrobcem definovaný chybový kód řídicí jednotky motoru.';
      m47nHint = 'Specifický kód výrobce — zkontrolujte snímače motoru, palivový systém a kabeláž.';
    } else if (prefix === 'P2') {
      description = 'Rozšířená závada hnacího ústrojí (palivo, tlak nebo emise).';
    } else if (normalized.charAt(0) === 'C') {
      title = 'Podvozkový kód ' + normalized;
      description = 'Chyba systému podvozku (ABS / DSC / snímač kol).';
      m47nHint = 'Zkontrolujte snímače otáček kol ABS/ESP a snímač úhlu volantu.';
    } else if (normalized.charAt(0) === 'B') {
      title = 'Karosářský kód ' + normalized;
      description = 'Chyba komfortní nebo karosářské elektroniky.';
      severity = 'low';
      m47nHint = 'Zkontrolujte příslušný modul karoserie a pojistky.';
    } else if (normalized.charAt(0) === 'U') {
      title = 'Komunikační kód ' + normalized;
      description = 'Závada komunikace na datové sběrnici CAN / K-Bus.';
      severity = 'high';
      m47nHint = 'Zkontrolujte napájecí napětí, ukostření jednotek a vedení CAN sběrnice.';
    }

    return {
      code: normalized,
      title: title,
      description: description,
      severity: severity,
      m47nHint: m47nHint
    };
  }

  function lookupDtc(code) {
    var normalized = String(code || '').trim().toUpperCase();
    if (!normalized) return null;
    var entry = DTC_DICTIONARY[normalized];
    if (entry) return Object.assign({}, entry);
    return buildFallbackDtc(normalized);
  }

  function hexTokensToBytes(hexStr) {
    var clean = String(hexStr || '').replace(/[^0-9A-Fa-f]/g, '');
    var bytes = [];
    for (var i = 0; i + 1 < clean.length; i += 2) {
      bytes.push(parseInt(clean.slice(i, i + 2), 16));
    }
    return bytes;
  }

  function extractCodesFromPayload(payloadBytes, forceCountByte) {
    var codes = [];
    if (!payloadBytes || payloadBytes.length === 0) return codes;
    var hasCountByte = Boolean(forceCountByte);
    if (!hasCountByte && payloadBytes.length % 2 === 1) hasCountByte = true;

    var startIdx = 0;
    var maxPairs = Math.floor(payloadBytes.length / 2);
    if (hasCountByte) {
      var declaredCount = payloadBytes[0];
      if (declaredCount === 0) return codes;
      startIdx = 1;
      maxPairs = Math.min(declaredCount, Math.floor((payloadBytes.length - 1) / 2));
    }

    for (var p = 0; p < maxPairs; p++) {
      var idx = startIdx + p * 2;
      if (idx + 1 >= payloadBytes.length) break;
      var dtc = decodeDtcBytes(payloadBytes[idx], payloadBytes[idx + 1]);
      if (dtc) codes.push(dtc);
    }
    return codes;
  }

  function parseDtcResponse(rawHex) {
    if (!rawHex || typeof rawHex !== 'string') return [];
    var upper = rawHex.toUpperCase();
    if (upper.indexOf('NO DATA') !== -1 && upper.indexOf('43') === -1) return [];

    var lines = upper
      .replace(/\r/g, '\n')
      .split('\n')
      .map(function (line) { return line.replace(/>/g, '').trim(); })
      .filter(function (line) {
        if (!line) return false;
        if (
          line === '03' || line === 'OK' ||
          line.indexOf('SEARCHING') !== -1 || line.indexOf('NO DATA') !== -1 ||
          line.indexOf('BUS INIT') !== -1 || line.indexOf('UNABLE TO CONNECT') !== -1 ||
          line.indexOf('CAN ERROR') !== -1 || line.indexOf('STOPPED') !== -1 ||
          /^7F\s*03\b/.test(line) || /^7F03[0-9A-F]{2}$/.test(line.replace(/\s+/g, '')) ||
          line === 'ERROR'
        ) {
          return false;
        }
        return true;
      });

    if (lines.length === 0) return [];
    var foundCodes = [];
    var seen = Object.create(null);

    function addCodes(list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (!seen[c]) {
          seen[c] = true;
          foundCodes.push(c);
        }
      }
    }

    var hasIsoTp = lines.some(function (line) { return /^[0-9A-F]{1,2}\s*:/.test(line); });
    if (hasIsoTp) {
      var isoTpBytes = [];
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (/^[0-9A-F]{3}$/.test(line)) continue;
        var stripped = line.replace(/^[0-9A-F]{1,2}\s*:\s*/, '');
        var lineBytes = hexTokensToBytes(stripped);
        for (var b = 0; b < lineBytes.length; b++) isoTpBytes.push(lineBytes[b]);
      }
      var headerIdx = isoTpBytes.indexOf(0x43);
      if (headerIdx !== -1) addCodes(extractCodesFromPayload(isoTpBytes.slice(headerIdx + 1), true));
    } else {
      for (var j = 0; j < lines.length; j++) {
        var bytes = hexTokensToBytes(lines[j]);
        if (bytes.length === 0) continue;
        var startPos = 0;
        if (bytes[0] !== 0x43) {
          var idx43 = bytes.indexOf(0x43);
          if (idx43 === -1) continue;
          startPos = idx43;
        }
        addCodes(extractCodesFromPayload(bytes.slice(startPos + 1), false));
      }
    }

    return foundCodes.map(lookupDtc).filter(Boolean);
  }

  async function readDTCs(core, options) {
    if (!core) throw new Error('OBD jádro není inicializováno.');

    if (typeof core.isDemoMode === 'function' && core.isDemoMode()) {
      var demoRaw = typeof core.getDemoDtcs === 'function' ? core.getDemoDtcs() : [];
      if (!demoRaw || (Array.isArray(demoRaw) && demoRaw.length === 0)) return [];
      if (typeof demoRaw === 'string') return parseDtcResponse(demoRaw);
      if (Array.isArray(demoRaw)) {
        var out = [];
        var seen = Object.create(null);
        for (var i = 0; i < demoRaw.length; i++) {
          var item = demoRaw[i];
          var codeStr = typeof item === 'string' ? item : (item && typeof item.code === 'string' ? item.code : '');
          var cleanCode = codeStr.trim().toUpperCase();
          if (cleanCode && !seen[cleanCode]) {
            seen[cleanCode] = true;
            var resolved = lookupDtc(cleanCode);
            if (resolved) out.push(resolved);
          }
        }
        return out;
      }
      return [];
    }

    if (typeof core.sendRawCommand !== 'function') throw new Error('BLE jádro nepodporuje sendRawCommand.');

    var cmdTimeout = (options && Number.isFinite(Number(options.timeoutMs))) ? Math.max(2000, Number(options.timeoutMs)) : 8500;
    var raw = await core.sendRawCommand('03', cmdTimeout);
    var upper = String(raw || '').toUpperCase();
    var responseLines = upper.replace(/\r/g, '\n').split('\n').map(function (line) {
      return line.replace(/>/g, '').replace(/\s+/g, '');
    }).filter(Boolean);

    var hasBusInitFail = upper.indexOf('BUS INIT') !== -1 && (upper.indexOf('ERROR') !== -1 || upper.indexOf('OK') === -1);
    if (
      (upper.indexOf('UNABLE TO CONNECT') !== -1 ||
        hasBusInitFail ||
        upper.indexOf('CAN ERROR') !== -1 ||
        upper.indexOf('STOPPED') !== -1 ||
        /\bERROR\b/.test(upper)) &&
      upper.indexOf('43') === -1
    ) {
      throw new Error('Adaptér se nedokázal spojit s řídicí jednotkou (' + upper.replace(/\s+/g, ' ').trim() + ').');
    }
    if (responseLines.some(function (l) { return /^7F03[0-9A-F]{2}$/.test(l); }) && upper.indexOf('43') === -1) {
      throw new Error('Řídicí jednotka odmítla požadavek Mode 03 (' + upper.replace(/\s+/g, ' ').trim() + ').');
    }

    return parseDtcResponse(raw);
  }

  async function clearDTCs(core) {
    if (!core) return { ok: false, message: 'OBD jádro není inicializováno.' };
    if (typeof core.isDemoMode === 'function' && core.isDemoMode()) {
      if (typeof core.clearDemoDtcs === 'function') core.clearDemoDtcs();
      return { ok: true, message: 'Demo chybové kódy byly úspěšně vymazány.' };
    }
    if (typeof core.sendRawCommand !== 'function') return { ok: false, message: 'BLE jádro nepodporuje sendRawCommand.' };

    var raw = await core.sendRawCommand('04', 8500);
    var cleanedLines = String(raw || '')
      .toUpperCase()
      .replace(/\r/g, '\n')
      .split('\n')
      .map(function (line) {
        return line.replace(/>/g, '').replace(/^[0-9A-F]{1,2}\s*:\s*/, '').replace(/\s+/g, '');
      })
      .filter(function (line) { return line && line !== '04' && line !== 'OK'; });

    var confirmed = cleanedLines.some(function (line) {
      return line.indexOf('44') === 0 || /(?:^|[^0-9A-F])44(?:$|[^0-9A-F])/.test(line);
    });

    if (confirmed) {
      return { ok: true, message: 'Chybové kódy (Mode 04) byly úspěšně vymazány z řídicí jednotky.' };
    }
    return {
      ok: false,
      message: 'Řídicí jednotka nepotvrdila vymazání chyb (odpověď: ' + String(raw || 'prázdná').trim() + ').'
    };
  }

  global.E46 = global.E46 || {};
  global.E46.Diagnostics = {
    DEFAULT_LIMITS: Object.assign({}, DEFAULT_LIMITS),
    DTC_DICTIONARY: DTC_DICTIONARY,
    getLimits: getLimits,
    saveLimits: saveLimits,
    resetLimits: resetLimits,
    evaluateSafety: evaluateSafety,
    parseDtcResponse: parseDtcResponse,
    readDTCs: readDTCs,
    clearDTCs: clearDTCs
  };
})(typeof window !== 'undefined' ? window : globalThis);
