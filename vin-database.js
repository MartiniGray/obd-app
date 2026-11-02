// Globální WMI databáze výrobců podle mezinárodní normy ISO 3780
const VIN_DB = {
  wmi: {
    // ČESKÁ REPUBLIKA
    'TMB': 'Škoda', 'TMP': 'Škoda',

    // NĚMECKO
    'WBA': 'BMW', 'WBS': 'BMW M', 'WBX': 'BMW', 'WBY': 'BMW i',
    'WDB': 'Mercedes-Benz', 'WDC': 'Mercedes-Benz', 'WDD': 'Mercedes-Benz', 'W1K': 'Mercedes-Benz', 'W1N': 'Mercedes-Benz',
    'WVW': 'Volkswagen', 'WVG': 'Volkswagen', 'WV1': 'Volkswagen', 'WV2': 'Volkswagen',
    'WAU': 'Audi', 'WUA': 'Audi Sport', 'TRU': 'Audi',
    'WP0': 'Porsche', 'WP1': 'Porsche',
    'W0L': 'Opel', 'W0V': 'Opel',
    'WF0': 'Ford',

    // ŠPANĚLSKO
    'VSS': 'SEAT / Cupra',

    // FRANCIE
    'VF7': 'Citroën', 'VR7': 'Citroën',
    'VF3': 'Peugeot', 'VR3': 'Peugeot',
    'VF1': 'Renault', 'VF2': 'Renault',
    'VF6': 'Renault Trucks',

    // ITÁLIE
    'ZFA': 'Fiat', 'ZFF': 'Ferrari', 'ZHW': 'Lamborghini', 
    'ZAM': 'Maserati', 'ZAR': 'Alfa Romeo', 'ZLA': 'Lancia',

    // VELKÁ BRITÁNIE
    'SAJ': 'Jaguar', 'SAL': 'Land Rover', 'SAR': 'Rover', 
    'SCC': 'Lotus', 'SCF': 'Aston Martin', 'SBM': 'McLaren',

    // ŠVÉDSKO
    'YV1': 'Volvo', 'YV4': 'Volvo', 'YS3': 'Saab',

    // RUMUNSKO
    'UU1': 'Dacia',

    // JAPONSKO
    'JT1': 'Toyota', 'JT2': 'Toyota', 'JT3': 'Toyota', 'JT7': 'Toyota', 'JTE': 'Toyota', 'SB1': 'Toyota', 'VNK': 'Toyota',
    'JHM': 'Honda', 'JHL': 'Honda', 'SHH': 'Honda', '1HG': 'Honda', '2HK': 'Honda',
    'JMZ': 'Mazda', 'JM1': 'Mazda', 'MMV': 'Mazda',
    'SJN': 'Nissan', 'JN1': 'Nissan', 'VSK': 'Nissan',
    'TSM': 'Suzuki', 'JSA': 'Suzuki',
    'JF1': 'Subaru', 'JF2': 'Subaru',
    'JMB': 'Mitsubishi', 'JA3': 'Mitsubishi',

    // KOREA
    'KMH': 'Hyundai', 'KM8': 'Hyundai', 'TMA': 'Hyundai', 'NLH': 'Hyundai',
    'KNA': 'Kia', 'KND': 'Kia', 'KNM': 'Kia', 'U5Y': 'Kia',

    // USA
    '1FA': 'Ford', '1FM': 'Ford', '1FT': 'Ford', '2FM': 'Ford', '3FA': 'Ford',
    '1G1': 'Chevrolet', '1GC': 'Chevrolet', '1G6': 'Cadillac',
    '1C3': 'Chrysler', '1C4': 'Jeep', '1C6': 'RAM', '1B3': 'Dodge',
    '5YJ': 'Tesla', 'XP7': 'Tesla', 'LRW': 'Tesla'
  },

  sampleVins: [
    'WBAEU71070FM62471', // BMW
    'TMBJJ7NX6P0123456', // Škoda
    'WF0EXXGCDE9J12345', // Ford
    'WAUZZZ8V5FA112233', // Audi
    'WVWZZZCD1M0543210', // Volkswagen
    'VSSZZZKM6R0987654', // SEAT / Cupra
    'VF73EAHXHJZ112233', // Citroën
    'VF3UPK000N0112233', // Peugeot
    'W1K206042P0112244', // Mercedes-Benz
    'SB1ZE13E0P0445566', // Toyota
    'TMAJB81B0N0778899', // Hyundai
    'U5YHW8110P0334455', // Kia
    'SHHRE67707U445566', // Honda
    'XP7YGCEL0P0998877'  // Tesla
  ]
};

function decodeVin(rawVin) {
  const vin = (rawVin || '').trim().toUpperCase();
  if (vin.length < 3) {
    return {
      vin: vin || '---',
      make: 'Neznámé vozidlo',
      fullName: 'Neplatné VIN'
    };
  }

  const wmi = vin.substring(0, 3);
  const make = VIN_DB.wmi[wmi] || `Vozidlo (${wmi})`;

  return {
    vin,
    make,
    fullName: make
  };
}