const STORAGE_KEY = 'obd_garage_v10';
const THEME_KEY = 'obd_ui_theme';
const PRESETS_KEY = 'obd_gauge_presets_v1';

// Katalog 10 telemetrických veličin pro kulaté budíky
const GAUGE_METRICS = {
  rpm: {
    id: 'rpm',
    name: 'OTÁČKY',
    fullTitle: 'Otáčky motoru (PID 0C)',
    unit: 'RPM',
    min: 0,
    max: 6000,
    redline: 4500,
    majorSteps: 6,
    decimals: 0,
    scaleMultiplier: 0.001,
    scaleLabel: 'x1000'
  },
  speed: {
    id: 'speed',
    name: 'RYCHLOST',
    fullTitle: 'Rychlost vozu (PID 0D)',
    unit: 'km/h',
    min: 0,
    max: 240,
    redline: 200,
    majorSteps: 6,
    decimals: 0,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  boost: {
    id: 'boost',
    name: 'TURBO',
    fullTitle: 'Plnicí tlak turba (MAP 0B)',
    unit: 'BAR',
    min: 0,
    max: 2.0,
    redline: 1.6,
    majorSteps: 4,
    decimals: 2,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  coolantTemp: {
    id: 'coolantTemp',
    name: 'VODA',
    fullTitle: 'Teplota chladiva (PID 05)',
    unit: '°C',
    min: 40,
    max: 130,
    redline: 110,
    majorSteps: 3,
    decimals: 0,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  oilTemp: {
    id: 'oilTemp',
    name: 'OLEJ',
    fullTitle: 'Teplota motorového oleje (PID 5C)',
    unit: '°C',
    min: 50,
    max: 150,
    redline: 125,
    majorSteps: 5,
    decimals: 0,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  intakeTemp: {
    id: 'intakeTemp',
    name: 'SÁNÍ IAT',
    fullTitle: 'Teplota nasávaného vzduchu (PID 0F)',
    unit: '°C',
    min: 0,
    max: 80,
    redline: 60,
    majorSteps: 4,
    decimals: 0,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  throttle: {
    id: 'throttle',
    name: 'KLAPKA',
    fullTitle: 'Poloha škrticí klapky (PID 11)',
    unit: '%',
    min: 0,
    max: 100,
    redline: 90,
    majorSteps: 5,
    decimals: 0,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  engineLoad: {
    id: 'engineLoad',
    name: 'ZÁTĚŽ',
    fullTitle: 'Vypočtené zatížení motoru (PID 04)',
    unit: '%',
    min: 0,
    max: 100,
    redline: 85,
    majorSteps: 5,
    decimals: 0,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  voltage: {
    id: 'voltage',
    name: 'BATERIE',
    fullTitle: 'Napětí palubní sítě (PID 42)',
    unit: 'V',
    min: 10,
    max: 16,
    redline: 15,
    majorSteps: 3,
    decimals: 1,
    scaleMultiplier: 1,
    scaleLabel: ''
  },
  fuelPressure: {
    id: 'fuelPressure',
    name: 'PALIVO',
    fullTitle: 'Tlak paliva v liště (PID 23)',
    unit: 'BAR',
    min: 0,
    max: 1600,
    redline: 1450,
    majorSteps: 4,
    decimals: 0,
    scaleMultiplier: 0.001,
    scaleLabel: 'x1000'
  }
};

// Katalog 8 vizuálních stylů a barevných podsvícení pro každý budík
const GAUGE_STYLES = {
  amber: {
    id: 'amber',
    name: 'OEM BMW Oranžová',
    desc: 'Černý ciferník, klasické jantarové podsvícení',
    dialBg: '#09090B',
    bezelColor: '#25262B',
    tickColor: '#FF6B00',
    textColor: '#FF7B1A',
    needleColor: '#FF4500',
    redlineColor: '#FF1E1E',
    glowColor: 'rgba(255, 107, 0, 0.25)'
  },
  red: {
    id: 'red',
    name: 'Classic Redline',
    desc: 'Černý ciferník, sytě červené podsvícení',
    dialBg: '#08080A',
    bezelColor: '#2A1A1A',
    tickColor: '#FF2E2E',
    textColor: '#FF4D4D',
    needleColor: '#FFFFFF',
    redlineColor: '#FF9900',
    glowColor: 'rgba(255, 46, 46, 0.25)'
  },
  ice: {
    id: 'ice',
    name: 'Ice Blue',
    desc: 'Černý ciferník, ledově modré podsvícení',
    dialBg: '#060A0F',
    bezelColor: '#1E2D3B',
    tickColor: '#00E5FF',
    textColor: '#5CEEFF',
    needleColor: '#FF2E54',
    redlineColor: '#FF2E54',
    glowColor: 'rgba(0, 229, 255, 0.22)'
  },
  green: {
    id: 'green',
    name: 'Oldschool Zelená',
    desc: 'Černý ciferník, tradiční zelené podsvícení',
    dialBg: '#060B08',
    bezelColor: '#1E3024',
    tickColor: '#00E676',
    textColor: '#42F59B',
    needleColor: '#FF5252',
    redlineColor: '#FF5252',
    glowColor: 'rgba(0, 230, 118, 0.22)'
  },
  white: {
    id: 'white',
    name: 'Pure White OEM',
    desc: 'Černý ciferník, bílé podsvícení, červená ručička',
    dialBg: '#0B0C0E',
    bezelColor: '#2E323B',
    tickColor: '#F1F5F9',
    textColor: '#FFFFFF',
    needleColor: '#FF2A2A',
    redlineColor: '#FF2A2A',
    glowColor: 'rgba(255, 255, 255, 0.16)'
  },
  vintage: {
    id: 'vintage',
    name: 'Smiths Vintage Gold',
    desc: 'Retro černý ciferník se zlatou stupnicí',
    dialBg: '#100E0A',
    bezelColor: '#5C4B28',
    tickColor: '#E5C158',
    textColor: '#F3D77D',
    needleColor: '#E55934',
    redlineColor: '#D93832',
    glowColor: 'rgba(229, 193, 88, 0.2)'
  },
  chrono: {
    id: 'chrono',
    name: 'Racing White Chrono',
    desc: 'Bílý sportovní podklad, černá čísla, červená ručička',
    dialBg: '#EAECEF',
    bezelColor: '#32363F',
    tickColor: '#181A1F',
    textColor: '#111317',
    needleColor: '#D91E18',
    redlineColor: '#D91E18',
    glowColor: 'rgba(0, 0, 0, 0.05)'
  },
  cyber: {
    id: 'cyber',
    name: 'Acid Neon',
    desc: 'Kontrastní žluto-růžový tuningový ciferník',
    dialBg: '#09090D',
    bezelColor: '#2D2D38',
    tickColor: '#D4FF3F',
    textColor: '#D4FF3F',
    needleColor: '#FF2DA5',
    redlineColor: '#FF2DA5',
    glowColor: 'rgba(212, 255, 63, 0.22)'
  }
};

let activeVin = '';
let selectedFolderVin = '';
let sampleIndex = 0;

let isSimulating = true;
let simTimer = null;
let simStep = 0;

// Stav aktivní jízdy (běží pouze po stisknutí START JÍZDY)
let isDriving = false;
let tripStartTime = 0;
let tripMaxSpeed = 0;
let tripMaxRpm = 0;

// Konfigurace mřížky budíků pro aktuální auto
let currentGaugeConfig = {
  slotCount: 4,
  slots: [
    { metric: 'rpm', style: 'amber' },
    { metric: 'speed', style: 'amber' },
    { metric: 'boost', style: 'amber' },
    { metric: 'coolantTemp', style: 'amber' },
    null,
    null
  ]
};

let editingSlotIndex = 0;
let pendingMetricId = null;
let latestTelemetry = {
  rpm: 0,
  speed: 0,
  boost: 0,
  coolantTemp: 88,
  oilTemp: 94,
  intakeTemp: 29,
  throttle: 15,
  engineLoad: 22,
  voltage: 14.2,
  fuelPressure: 420
};

const elCarModel = document.getElementById('car-model');
const elCarVin = document.getElementById('car-vin');
const elStatusBadge = document.getElementById('status-badge');
const elValRpm = document.getElementById('val-rpm');
const elBarRpm = document.getElementById('bar-rpm');
const elValSpeed = document.getElementById('val-speed');
const elValBoost = document.getElementById('val-boost');
const elBarBoost = document.getElementById('bar-boost');
const elValTemp = document.getElementById('val-temp');
const inputSimVin = document.getElementById('input-sim-vin');

const standbyScreen = document.getElementById('standby-screen');
const cockpitScreen = document.getElementById('cockpit-screen');
const cockpitGrid = document.getElementById('cockpit-grid');
const cockpitCarName = document.getElementById('cockpit-car-name');
const cockpitTripTimer = document.getElementById('cockpit-trip-timer');

function getDefaultGaugeConfig() {
  return {
    slotCount: 4,
    slots: [
      { metric: 'rpm', style: 'amber' },
      { metric: 'speed', style: 'amber' },
      { metric: 'boost', style: 'amber' },
      { metric: 'coolantTemp', style: 'amber' },
      null,
      null
    ]
  };
}

function getAllFolders() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : {};
}

function saveAllFolders(folders) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(folders));
}

function saveCurrentConfigToActiveCar() {
  if (!activeVin) return;
  const folders = getAllFolders();
  if (folders[activeVin]) {
    folders[activeVin].gaugeConfig = JSON.parse(JSON.stringify(currentGaugeConfig));
    saveAllFolders(folders);
  }
}

function onVinDetected(vinString) {
  const cleanVin = (vinString || '').trim().toUpperCase();
  if (!cleanVin) return;

  const decoded = decodeVin(cleanVin);
  const folders = getAllFolders();

  if (!folders[cleanVin]) {
    folders[cleanVin] = {
      vin: cleanVin,
      carName: decoded.fullName,
      isCustomNamed: false,
      createdAt: new Date().toLocaleDateString('cs-CZ'),
      trips: [],
      gaugeConfig: getDefaultGaugeConfig()
    };
  } else {
    if (!folders[cleanVin].isCustomNamed) {
      folders[cleanVin].carName = decoded.fullName;
    }
    if (!folders[cleanVin].gaugeConfig) {
      folders[cleanVin].gaugeConfig = getDefaultGaugeConfig();
    }
  }

  saveAllFolders(folders);
  activeVin = cleanVin;
  selectedFolderVin = cleanVin;

  // Načtení uloženého rozložení budíků specifického pro toto VIN
  currentGaugeConfig = JSON.parse(JSON.stringify(folders[cleanVin].gaugeConfig));

  elCarModel.textContent = folders[cleanVin].carName;
  elCarVin.textContent = `VIN: ${cleanVin}`;
  cockpitCarName.textContent = folders[cleanVin].carName;

  renderFoldersAndHistory();
  if (isDriving) {
    renderCockpitGrid();
  }
}

function updateTelemetry(data) {
  latestTelemetry = data;

  // Aktualizace pohotovostních karet
  elValRpm.textContent = data.rpm;
  elBarRpm.style.width = `${Math.min(100, (data.rpm / 5000) * 100)}%`;
  elValSpeed.textContent = data.speed;
  elValBoost.textContent = data.boost.toFixed(2);
  elBarBoost.style.width = `${Math.min(100, (data.boost / 1.6) * 100)}%`;
  elValTemp.textContent = data.coolantTemp;

  // Záznam dat a otáčení ručiček pouze pokud běží aktivní jízda (START)
  if (isDriving) {
    if (data.speed > tripMaxSpeed) tripMaxSpeed = data.speed;
    if (data.rpm > tripMaxRpm) tripMaxRpm = data.rpm;

    const elapsedSec = Math.floor((Date.now() - tripStartTime) / 1000);
    const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const secs = String(elapsedSec % 60).padStart(2, '0');
    cockpitTripTimer.textContent = `REC ${mins}:${secs}`;

    updateActiveGaugesNeedles(data);
  }
}

// =========================================================
// VYKRESLENÍ KULATÝCH BUDÍKŮ A MŘÍŽKY (1 AŽ 6 POLÍČEK)
// =========================================================
function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad)
  };
}

function buildGaugeSvg(slotIdx, metricCfg, styleCfg) {
  const startAngle = -120;
  const endAngle = 120;
  const totalSweep = endAngle - startAngle; // 240 stupňů
  const majorSteps = metricCfg.majorSteps || 5;
  const minorPerMajor = 4;
  const totalTicks = majorSteps * minorPerMajor;

  let ticksHtml = '';

  for (let i = 0; i <= totalTicks; i++) {
    const ratio = i / totalTicks;
    const angle = startAngle + ratio * totalSweep;
    const val = metricCfg.min + ratio * (metricCfg.max - metricCfg.min);
    const isMajor = i % minorPerMajor === 0;
    const isRedline = val >= metricCfg.redline;

    const outerPos = polarToCartesian(100, 100, 82, angle);
    const innerPos = polarToCartesian(100, 100, isMajor ? 70 : 76, angle);
    const strokeCol = isRedline ? styleCfg.redlineColor : styleCfg.tickColor;
    const strokeWidth = isMajor ? 2.6 : 1.2;

    ticksHtml += `<line x1="${outerPos.x.toFixed(1)}" y1="${outerPos.y.toFixed(1)}" x2="${innerPos.x.toFixed(1)}" y2="${innerPos.y.toFixed(1)}" stroke="${strokeCol}" stroke-width="${strokeWidth}" stroke-linecap="round" />`;

    if (isMajor) {
      const labelPos = polarToCartesian(100, 100, 56, angle);
      const dispVal = metricCfg.scaleMultiplier !== 1
        ? Math.round(val * metricCfg.scaleMultiplier)
        : (metricCfg.max <= 5 ? val.toFixed(1) : Math.round(val));
      const textCol = isRedline ? styleCfg.redlineColor : styleCfg.textColor;

      ticksHtml += `<text x="${labelPos.x.toFixed(1)}" y="${(labelPos.y + 4).toFixed(1)}" fill="${textCol}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="800" text-anchor="middle">${dispVal}</text>`;
    }
  }

  return `
    <svg class="analog-gauge-svg" viewBox="0 0 200 200">
      <defs>
        <radialGradient id="dialGlow_${slotIdx}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${styleCfg.glowColor}" />
          <stop offset="100%" stop-color="${styleCfg.dialBg}" stop-opacity="1" />
        </radialGradient>
      </defs>

      <!-- Vnější obroučka a ciferník -->
      <circle cx="100" cy="100" r="94" fill="${styleCfg.dialBg}" stroke="${styleCfg.bezelColor}" stroke-width="4" />
      <circle cx="100" cy="100" r="88" fill="url(#dialGlow_${slotIdx})" stroke="${styleCfg.tickColor}" stroke-opacity="0.22" stroke-width="1" />

      <!-- Stupnice a čísla -->
      ${ticksHtml}

      <!-- Název veličiny a násobek -->
      <text x="100" y="72" fill="${styleCfg.textColor}" opacity="0.85" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="700" letter-spacing="1" text-anchor="middle">${metricCfg.name}</text>
      ${metricCfg.scaleLabel ? `<text x="100" y="82" fill="${styleCfg.textColor}" opacity="0.6" font-family="JetBrains Mono, monospace" font-size="7.5" text-anchor="middle">${metricCfg.scaleLabel}</text>` : ''}

      <!-- Digitální displej ve spodní části ciferníku -->
      <rect x="64" y="132" width="72" height="30" rx="4" fill="rgba(0,0,0,0.45)" stroke="${styleCfg.bezelColor}" stroke-width="1" />
      <text id="gauge-val-${slotIdx}" x="100" y="150" fill="${styleCfg.textColor}" font-family="JetBrains Mono, monospace" font-size="15" font-weight="800" text-anchor="middle">0</text>
      <text x="100" y="160" fill="${styleCfg.textColor}" opacity="0.7" font-family="JetBrains Mono, monospace" font-size="7.5" text-anchor="middle">${metricCfg.unit}</text>

      <!-- Fyzická otočná ručička -->
      <g id="gauge-needle-${slotIdx}" class="gauge-needle-group" style="transform: rotate(-120deg);">
        <polygon points="97,114 103,114 101,24 99,24" fill="${styleCfg.needleColor}" />
        <circle cx="100" cy="100" r="9" fill="#1E2229" stroke="${styleCfg.needleColor}" stroke-width="2" />
      </g>
    </svg>
  `;
}

function renderCockpitGrid() {
  const count = currentGaugeConfig.slotCount || 4;
  cockpitGrid.className = `cockpit-grid slots-${count}`;
  cockpitGrid.innerHTML = '';

  document.querySelectorAll('.slot-count-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.slots) === count);
  });

  for (let i = 0; i < count; i++) {
    const slotData = currentGaugeConfig.slots[i];
    const slotEl = document.createElement('div');

    if (!slotData || !GAUGE_METRICS[slotData.metric]) {
      slotEl.className = 'gauge-slot empty-slot';
      slotEl.innerHTML = `
        <div class="plus-circle">+</div>
        <span class="slot-hint">Políčko #${i + 1}</span>
      `;
    } else {
      const mCfg = GAUGE_METRICS[slotData.metric];
      const sCfg = GAUGE_STYLES[slotData.style] || GAUGE_STYLES.amber;
      slotEl.className = 'gauge-slot';
      slotEl.innerHTML = buildGaugeSvg(i, mCfg, sCfg);
    }

    slotEl.addEventListener('click', () => {
      openGaugePicker(i);
    });

    cockpitGrid.appendChild(slotEl);
  }

  updateActiveGaugesNeedles(latestTelemetry);
}

function updateActiveGaugesNeedles(data) {
  const count = currentGaugeConfig.slotCount || 4;
  for (let i = 0; i < count; i++) {
    const slotData = currentGaugeConfig.slots[i];
    if (!slotData) continue;

    const mCfg = GAUGE_METRICS[slotData.metric];
    if (!mCfg) continue;

    const rawValue = data[mCfg.id] !== undefined ? data[mCfg.id] : mCfg.min;
    const clamped = Math.max(mCfg.min, Math.min(mCfg.max, rawValue));
    const ratio = (clamped - mCfg.min) / (mCfg.max - mCfg.min);
    const angle = -120 + ratio * 240;

    const needleEl = document.getElementById(`gauge-needle-${i}`);
    const valEl = document.getElementById(`gauge-val-${i}`);

    if (needleEl) {
      needleEl.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    }
    if (valEl) {
      valEl.textContent = mCfg.decimals > 0 ? rawValue.toFixed(mCfg.decimals) : Math.round(rawValue);
    }
  }
}

// =========================================================
// DVOUKROKOVÝ KONFIGURÁTOR POLÍČKA (1. UKAZATEL -> 2. STYL)
// =========================================================
const gaugePickerModal = document.getElementById('gauge-picker-modal');
const stepMetricEl = document.getElementById('picker-step-metric');
const stepStyleEl = document.getElementById('picker-step-style');
const metricOptionsGrid = document.getElementById('metric-options-grid');
const styleOptionsGrid = document.getElementById('style-options-grid');

function openGaugePicker(slotIndex) {
  editingSlotIndex = slotIndex;
  document.getElementById('picker-slot-num').textContent = slotIndex + 1;

  stepMetricEl.style.display = 'block';
  stepStyleEl.style.display = 'none';

  metricOptionsGrid.innerHTML = '';
  Object.values(GAUGE_METRICS).forEach((m) => {
    const btn = document.createElement('button');
    btn.className = 'metric-card-btn';
    btn.innerHTML = `
      <strong>${m.name} (${m.unit})</strong>
      <span>${m.fullTitle}</span>
    `;
    btn.addEventListener('click', () => {
      openStyleStepForMetric(m.id);
    });
    metricOptionsGrid.appendChild(btn);
  });

  gaugePickerModal.style.display = 'flex';
}

function openStyleStepForMetric(metricId) {
  pendingMetricId = metricId;
  const m = GAUGE_METRICS[metricId];
  document.getElementById('selected-metric-title').textContent = m.name;

  stepMetricEl.style.display = 'none';
  stepStyleEl.style.display = 'block';

  styleOptionsGrid.innerHTML = '';
  Object.values(GAUGE_STYLES).forEach((st) => {
    const btn = document.createElement('button');
    btn.className = 'style-card-btn';
    btn.innerHTML = `
      <div class="mini-dial-preview" style="background:${st.dialBg}; color:${st.textColor}; border-color:${st.tickColor}; box-shadow: inset 0 0 8px ${st.glowColor};">
        ${m.unit}
      </div>
      <div class="style-card-info">
        <strong style="color:${st.tickColor};">${st.name}</strong>
        <span>${st.desc}</span>
      </div>
    `;
    btn.addEventListener('click', () => {
      currentGaugeConfig.slots[editingSlotIndex] = {
        metric: pendingMetricId,
        style: st.id
      };
      saveCurrentConfigToActiveCar();
      renderCockpitGrid();
      gaugePickerModal.style.display = 'none';
    });
    styleOptionsGrid.appendChild(btn);
  });
}

document.getElementById('btn-back-to-metrics').addEventListener('click', () => {
  stepStyleEl.style.display = 'none';
  stepMetricEl.style.display = 'block';
});

document.getElementById('btn-clear-slot').addEventListener('click', () => {
  currentGaugeConfig.slots[editingSlotIndex] = null;
  saveCurrentConfigToActiveCar();
  renderCockpitGrid();
  gaugePickerModal.style.display = 'none';
});

document.getElementById('btn-cancel-picker').addEventListener('click', () => {
  gaugePickerModal.style.display = 'none';
});

// Přepínání počtu políček v mřížce (1 až 6)
document.querySelectorAll('.slot-count-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentGaugeConfig.slotCount = Number(btn.dataset.slots);
    saveCurrentConfigToActiveCar();
    renderCockpitGrid();
  });
});

// =========================================================
// START JÍZDY A STOP & ULOŽENÍ JÍZDY
// =========================================================
document.getElementById('btn-start-drive').addEventListener('click', () => {
  isDriving = true;
  tripStartTime = Date.now();
  tripMaxSpeed = 0;
  tripMaxRpm = 0;

  standbyScreen.style.display = 'none';
  cockpitScreen.style.display = 'flex';
  renderCockpitGrid();
});

document.getElementById('btn-stop-drive').addEventListener('click', () => {
  if (isDriving && activeVin) {
    const folders = getAllFolders();
    const folder = folders[activeVin];
    if (folder) {
      const elapsedSec = Math.max(1, Math.floor((Date.now() - tripStartTime) / 1000));
      const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const secs = String(elapsedSec % 60).padStart(2, '0');

      folder.trips.unshift({
        date: new Date().toLocaleString('cs-CZ'),
        duration: `${mins}:${secs}`,
        maxSpeed: tripMaxSpeed,
        maxRpm: tripMaxRpm
      });
      saveAllFolders(folders);
    }
  }

  isDriving = false;
  cockpitScreen.style.display = 'none';
  standbyScreen.style.display = 'flex';
  renderFoldersAndHistory();
});

// =========================================================
// ULOŽENÉ SESTAVY BUDÍKŮ (PRESETS)
// =========================================================
const presetsModal = document.getElementById('presets-modal');

function getSavedPresets() {
  const raw = localStorage.getItem(PRESETS_KEY);
  if (raw) return JSON.parse(raw);

  // Výchozí ukázkové sestavy
  const defaults = [
    {
      name: 'BMW E46 Klasika (4x Oranžová)',
      config: {
        slotCount: 4,
        slots: [
          { metric: 'rpm', style: 'amber' },
          { metric: 'speed', style: 'amber' },
          { metric: 'boost', style: 'amber' },
          { metric: 'coolantTemp', style: 'amber' },
          null,
          null
        ]
      }
    },
    {
      name: 'Plná telemetrie (6x Mix)',
      config: {
        slotCount: 6,
        slots: [
          { metric: 'rpm', style: 'red' },
          { metric: 'speed', style: 'white' },
          { metric: 'boost', style: 'ice' },
          { metric: 'oilTemp', style: 'amber' },
          { metric: 'coolantTemp', style: 'green' },
          { metric: 'voltage', style: 'vintage' }
        ]
      }
    }
  ];
  localStorage.setItem(PRESETS_KEY, JSON.stringify(defaults));
  return defaults;
}

function renderPresetsList() {
  const listEl = document.getElementById('presets-list');
  const presets = getSavedPresets();
  listEl.innerHTML = '';

  presets.forEach((p, idx) => {
    const row = document.createElement('div');
    row.className = 'preset-row';
    row.innerHTML = `
      <div>
        <strong>${p.name}</strong>
        <div style="font-size:0.65rem;color:var(--text-muted);font-family:var(--font-mono);">${p.config.slotCount} políček</div>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn-small btn-load-p">Načíst</button>
        <button class="btn-small btn-del-p">✕</button>
      </div>
    `;

    row.querySelector('.btn-load-p').addEventListener('click', () => {
      currentGaugeConfig = JSON.parse(JSON.stringify(p.config));
      saveCurrentConfigToActiveCar();
      renderCockpitGrid();
      presetsModal.style.display = 'none';
    });

    row.querySelector('.btn-del-p').addEventListener('click', () => {
      presets.splice(idx, 1);
      localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
      renderPresetsList();
    });

    listEl.appendChild(row);
  });
}

document.getElementById('btn-open-presets').addEventListener('click', () => {
  const folders = getAllFolders();
  document.getElementById('preset-current-car').textContent =
    (folders[activeVin] && folders[activeVin].carName) || 'aktuální vůz';
  renderPresetsList();
  presetsModal.style.display = 'flex';
});

document.getElementById('btn-save-preset').addEventListener('click', () => {
  const input = document.getElementById('preset-name-input');
  const name = input.value.trim();
  if (!name) return;

  const presets = getSavedPresets();
  presets.unshift({
    name,
    config: JSON.parse(JSON.stringify(currentGaugeConfig))
  });
  localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  input.value = '';
  renderPresetsList();
});

document.getElementById('btn-close-presets').addEventListener('click', () => {
  presetsModal.style.display = 'none';
});

// =========================================================
// GARÁŽ, HISTORIE A SIMULÁTOR
// =========================================================
function renameCarFolder(vin) {
  const folders = getAllFolders();
  if (!folders[vin]) return;

  const newName = prompt('Zadej vlastní název vozu (např. Moje BMW E46, Ford C-MAX):', folders[vin].carName);
  if (newName && newName.trim() !== '') {
    folders[vin].carName = newName.trim();
    folders[vin].isCustomNamed = true;
    saveAllFolders(folders);

    if (activeVin === vin) {
      elCarModel.textContent = folders[vin].carName;
      cockpitCarName.textContent = folders[vin].carName;
    }
    renderFoldersAndHistory();
  }
}

function renderFoldersAndHistory() {
  const folders = getAllFolders();
  const foldersListEl = document.getElementById('folders-list');
  const historyListEl = document.getElementById('history-list');
  const activeNameEl = document.getElementById('history-active-car-name');

  foldersListEl.innerHTML = '';
  const vinKeys = Object.keys(folders);

  vinKeys.forEach((vin) => {
    const f = folders[vin];
    const slotCountInfo = f.gaugeConfig ? `${f.gaugeConfig.slotCount} budíků` : '4 budíky';
    const div = document.createElement('div');
    div.className = `folder-item ${vin === selectedFolderVin ? 'active-folder' : ''}`;
    div.innerHTML = `
      <div>
        <strong>${f.carName}</strong>
        <div class="folder-vin">${f.vin} // Profil: ${slotCountInfo}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="font-size:0.72rem;font-family:var(--font-mono);color:var(--text-muted);">${f.trips.length} jízd</span>
        <button class="btn-rename">UPRAVIT</button>
      </div>
    `;

    div.querySelector('.btn-rename').addEventListener('click', (e) => {
      e.stopPropagation();
      renameCarFolder(vin);
    });

    div.addEventListener('click', () => {
      inputSimVin.value = vin;
      onVinDetected(vin);
    });

    foldersListEl.appendChild(div);
  });

  const currentFolder = folders[selectedFolderVin];
  if (!currentFolder) {
    activeNameEl.textContent = '---';
    historyListEl.innerHTML = '<div class="empty-msg">Žádné vozidlo v paměti.</div>';
    return;
  }

  activeNameEl.textContent = currentFolder.carName;
  historyListEl.innerHTML = '';

  if (currentFolder.trips.length === 0) {
    historyListEl.innerHTML = '<div class="empty-msg">Zatím žádné zaznamenané jízdy. Stiskni START JÍZDY pro záznam.</div>';
    return;
  }

  currentFolder.trips.forEach((t, idx) => {
    const card = document.createElement('div');
    card.className = 'history-card';
    card.innerHTML = `
      <div class="history-card-top">
        <span>JÍZDA #${currentFolder.trips.length - idx}</span>
        <span>${t.date}</span>
      </div>
      <div class="history-card-stats">
        <span>ČAS ${t.duration}</span>
        <span>MAX ${t.maxSpeed} km/h</span>
        <span>PEAK ${t.maxRpm} RPM</span>
      </div>
    `;
    historyListEl.appendChild(card);
  });
}

document.getElementById('btn-clear-history').addEventListener('click', () => {
  if (!selectedFolderVin) return;
  const folders = getAllFolders();
  if (folders[selectedFolderVin]) {
    delete folders[selectedFolderVin];
    saveAllFolders(folders);
    const remaining = Object.keys(folders);
    selectedFolderVin = remaining.length > 0 ? remaining[0] : '';
    renderFoldersAndHistory();
  }
});

const tabDash = document.getElementById('tab-btn-dash');
const tabHist = document.getElementById('tab-btn-history');
const viewDash = document.getElementById('view-dash');
const viewHist = document.getElementById('view-history');

tabDash.addEventListener('click', () => {
  tabDash.classList.add('active');
  tabHist.classList.remove('active');
  viewDash.classList.add('active');
  viewHist.classList.remove('active');
});

tabHist.addEventListener('click', () => {
  tabHist.classList.add('active');
  tabDash.classList.remove('active');
  viewHist.classList.add('active');
  viewDash.classList.remove('active');
  renderFoldersAndHistory();
});

document.getElementById('btn-apply-vin').addEventListener('click', () => {
  onVinDetected(inputSimVin.value);
});

document.getElementById('btn-random-vin').addEventListener('click', () => {
  sampleIndex = (sampleIndex + 1) % VIN_DB.sampleVins.length;
  const nextVin = VIN_DB.sampleVins[sampleIndex];
  inputSimVin.value = nextVin;
  onVinDetected(nextVin);
});

function startSimulation() {
  isSimulating = true;
  document.getElementById('btn-toggle-sim').textContent = 'Stop simulace';
  elStatusBadge.textContent = 'STANDBY // SIM';

  if (!activeVin) onVinDetected(inputSimVin.value);

  clearInterval(simTimer);
  simTimer = setInterval(() => {
    simStep += 0.045;
    const wave = (Math.sin(simStep) + 1) / 2;
    const fastWave = (Math.sin(simStep * 2.1) + 1) / 2;

    const rpm = Math.round(820 + wave * 3900);
    const speed = Math.round(wave * 155);
    const boost = rpm > 1550 ? Number((((rpm - 1550) / 3200) * 1.55).toFixed(2)) : 0;
    const coolantTemp = 89;
    const oilTemp = Math.round(92 + wave * 14);
    const intakeTemp = Math.round(24 + fastWave * 12);
    const throttle = Math.round(12 + wave * 86);
    const engineLoad = Math.round(18 + wave * 78);
    const voltage = Number((14.1 + (Math.cos(simStep) * 0.2)).toFixed(1));
    const fuelPressure = Math.round(350 + wave * 1150);

    updateTelemetry({
      rpm,
      speed,
      boost,
      coolantTemp,
      oilTemp,
      intakeTemp,
      throttle,
      engineLoad,
      voltage,
      fuelPressure
    });
  }, 90);
}

function stopSimulation() {
  isSimulating = false;
  clearInterval(simTimer);
  document.getElementById('btn-toggle-sim').textContent = 'Start simulace';
  elStatusBadge.textContent = 'PAUZA';
}

document.getElementById('btn-toggle-sim').addEventListener('click', () => {
  isSimulating ? stopSimulation() : startSimulation();
});

document.getElementById('btn-connect-ble').addEventListener('click', () => {
  if (!navigator.bluetooth) {
    alert('Pro Web Bluetooth na iOS otevři tuto adresu v prohlížeči Bluefy.');
    return;
  }
  stopSimulation();
  elStatusBadge.textContent = 'BLE SCAN';
});

// Skryté menu po 3x kliknutí na název auta
let titleTapCount = 0;
let lastTapTime = 0;

elCarModel.addEventListener('click', () => {
  const now = Date.now();
  if (now - lastTapTime > 900) {
    titleTapCount = 0;
  }
  lastTapTime = now;
  titleTapCount++;

  if (titleTapCount >= 3) {
    titleTapCount = 0;
    const folders = getAllFolders();
    if (folders[activeVin]) {
      document.getElementById('modal-car-name-input').value = folders[activeVin].carName;
    }
    document.getElementById('car-settings-modal').style.display = 'flex';
  }
});

document.getElementById('btn-close-modal').addEventListener('click', () => {
  document.getElementById('car-settings-modal').style.display = 'none';
});

document.getElementById('btn-save-car-name').addEventListener('click', () => {
  const newName = document.getElementById('modal-car-name-input').value.trim();
  if (!newName || !activeVin) return;

  const folders = getAllFolders();
  if (folders[activeVin]) {
    folders[activeVin].carName = newName;
    folders[activeVin].isCustomNamed = true;
    saveAllFolders(folders);

    elCarModel.textContent = newName;
    cockpitCarName.textContent = newName;
    renderFoldersAndHistory();
    document.getElementById('car-settings-modal').style.display = 'none';
  }
});

function applyTheme(themeName) {
  document.documentElement.setAttribute('data-theme', themeName);
  localStorage.setItem(THEME_KEY, themeName);
  document.querySelectorAll('.theme-chip').forEach((btn) => {
    btn.classList.toggle('active-theme', btn.dataset.setTheme === themeName);
  });
}

document.querySelectorAll('.theme-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyTheme(btn.dataset.setTheme);
  });
});

function changeAppIcon(iconFileName, silent = false) {
  const appleIcon = document.getElementById('dynamic-app-icon');
  const favicon = document.getElementById('dynamic-favicon');

  if (appleIcon) appleIcon.href = iconFileName;
  if (favicon) favicon.href = iconFileName;

  localStorage.setItem('obd_selected_icon', iconFileName);
  if (!silent) {
    alert(`Nastavena ikona ${iconFileName}. Při novém přidání na plochu se použije tento vzhled.`);
    document.getElementById('car-settings-modal').style.display = 'none';
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const savedTheme = localStorage.getItem(THEME_KEY) || 'heritage';
  applyTheme(savedTheme);

  const savedIcon = localStorage.getItem('obd_selected_icon');
  if (savedIcon) {
    changeAppIcon(savedIcon, true);
  }

  startSimulation();
});