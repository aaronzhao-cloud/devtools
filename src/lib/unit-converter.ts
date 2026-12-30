// Pure helpers for the Unit Converter tool.
// No DOM — unit-testable in Node. The legacy helpers in src/lib/converters.ts stay untouched.

export type UcUnit = {
  id: string;
  label: string;
  symbol: string;
  /** Size of one unit expressed in the category base unit (linear categories only). */
  factor: number;
  group?: string;
};

export type UcCategory = {
  id: string;
  label: string;
  /** Symbol of the base unit used internally. */
  base: string;
  kind: 'linear' | 'temperature' | 'fuel';
  units: UcUnit[];
};

export const UC_CATEGORIES: UcCategory[] = [
  {
    id: 'length',
    label: 'Length',
    base: 'm',
    kind: 'linear',
    units: [
      { id: 'nm', label: 'Nanometers (nm)', symbol: 'nm', factor: 1e-9, group: 'Metric' },
      { id: 'um', label: 'Micrometers (µm)', symbol: 'µm', factor: 1e-6, group: 'Metric' },
      { id: 'mm', label: 'Millimeters (mm)', symbol: 'mm', factor: 0.001, group: 'Metric' },
      { id: 'cm', label: 'Centimeters (cm)', symbol: 'cm', factor: 0.01, group: 'Metric' },
      { id: 'm', label: 'Meters (m)', symbol: 'm', factor: 1, group: 'Metric' },
      { id: 'km', label: 'Kilometers (km)', symbol: 'km', factor: 1000, group: 'Metric' },
      { id: 'in', label: 'Inches (in)', symbol: 'in', factor: 0.0254, group: 'Imperial / US' },
      { id: 'ft', label: 'Feet (ft)', symbol: 'ft', factor: 0.3048, group: 'Imperial / US' },
      { id: 'yd', label: 'Yards (yd)', symbol: 'yd', factor: 0.9144, group: 'Imperial / US' },
      { id: 'mi', label: 'Miles (mi)', symbol: 'mi', factor: 1609.344, group: 'Imperial / US' },
      { id: 'nmi', label: 'Nautical miles (nmi)', symbol: 'nmi', factor: 1852, group: 'Nautical' },
      { id: 'mil', label: 'Mils (thousandths of an inch)', symbol: 'mil', factor: 0.0000254, group: 'Engineering' },
    ],
  },
  {
    id: 'weight',
    label: 'Weight / mass',
    base: 'kg',
    kind: 'linear',
    units: [
      { id: 'ug', label: 'Micrograms (µg)', symbol: 'µg', factor: 1e-9, group: 'Metric' },
      { id: 'mg', label: 'Milligrams (mg)', symbol: 'mg', factor: 1e-6, group: 'Metric' },
      { id: 'g', label: 'Grams (g)', symbol: 'g', factor: 0.001, group: 'Metric' },
      { id: 'kg', label: 'Kilograms (kg)', symbol: 'kg', factor: 1, group: 'Metric' },
      { id: 't', label: 'Metric tons (t)', symbol: 't', factor: 1000, group: 'Metric' },
      { id: 'ct', label: 'Carats (ct)', symbol: 'ct', factor: 0.0002, group: 'Other' },
      { id: 'oz', label: 'Ounces (oz)', symbol: 'oz', factor: 0.028349523125, group: 'Imperial / US' },
      { id: 'lb', label: 'Pounds (lb)', symbol: 'lb', factor: 0.45359237, group: 'Imperial / US' },
      { id: 'st', label: 'Stone (st)', symbol: 'st', factor: 6.35029318, group: 'Imperial / US' },
      { id: 'ton_us', label: 'Short tons (US)', symbol: 'ton (US)', factor: 907.18474, group: 'Imperial / US' },
      { id: 'ton_uk', label: 'Long tons (UK)', symbol: 'ton (UK)', factor: 1016.0469088, group: 'Imperial / US' },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    base: '°C',
    kind: 'temperature',
    units: [
      { id: 'c', label: 'Celsius (°C)', symbol: '°C', factor: 1 },
      { id: 'f', label: 'Fahrenheit (°F)', symbol: '°F', factor: 1 },
      { id: 'k', label: 'Kelvin (K)', symbol: 'K', factor: 1 },
      { id: 'r', label: 'Rankine (°R)', symbol: '°R', factor: 1 },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    base: 'm²',
    kind: 'linear',
    units: [
      { id: 'mm2', label: 'Square millimeters (mm²)', symbol: 'mm²', factor: 1e-6, group: 'Metric' },
      { id: 'cm2', label: 'Square centimeters (cm²)', symbol: 'cm²', factor: 0.0001, group: 'Metric' },
      { id: 'm2', label: 'Square meters (m²)', symbol: 'm²', factor: 1, group: 'Metric' },
      { id: 'ha', label: 'Hectares (ha)', symbol: 'ha', factor: 10000, group: 'Metric' },
      { id: 'km2', label: 'Square kilometers (km²)', symbol: 'km²', factor: 1000000, group: 'Metric' },
      { id: 'in2', label: 'Square inches (in²)', symbol: 'in²', factor: 0.00064516, group: 'Imperial / US' },
      { id: 'ft2', label: 'Square feet (ft²)', symbol: 'ft²', factor: 0.09290304, group: 'Imperial / US' },
      { id: 'yd2', label: 'Square yards (yd²)', symbol: 'yd²', factor: 0.83612736, group: 'Imperial / US' },
      { id: 'acre', label: 'Acres', symbol: 'ac', factor: 4046.8564224, group: 'Imperial / US' },
      { id: 'mi2', label: 'Square miles (mi²)', symbol: 'mi²', factor: 2589988.110336, group: 'Imperial / US' },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    base: 'L',
    kind: 'linear',
    units: [
      { id: 'ml', label: 'Milliliters (mL)', symbol: 'mL', factor: 0.001, group: 'Metric' },
      { id: 'cl', label: 'Centiliters (cL)', symbol: 'cL', factor: 0.01, group: 'Metric' },
      { id: 'l', label: 'Liters (L)', symbol: 'L', factor: 1, group: 'Metric' },
      { id: 'm3', label: 'Cubic meters (m³)', symbol: 'm³', factor: 1000, group: 'Metric' },
      { id: 'in3', label: 'Cubic inches (in³)', symbol: 'in³', factor: 0.016387064, group: 'Imperial / US' },
      { id: 'ft3', label: 'Cubic feet (ft³)', symbol: 'ft³', factor: 28.316846592, group: 'Imperial / US' },
      { id: 'tsp', label: 'Teaspoons (US)', symbol: 'tsp', factor: 0.00492892159375, group: 'US cooking' },
      { id: 'tbsp', label: 'Tablespoons (US)', symbol: 'tbsp', factor: 0.01478676478125, group: 'US cooking' },
      { id: 'floz', label: 'Fluid ounces (US)', symbol: 'fl oz', factor: 0.0295735295625, group: 'US cooking' },
      { id: 'cup', label: 'Cups (US)', symbol: 'cup', factor: 0.2365882365, group: 'US cooking' },
      { id: 'pt', label: 'Pints (US)', symbol: 'pt', factor: 0.473176473, group: 'US cooking' },
      { id: 'qt', label: 'Quarts (US)', symbol: 'qt', factor: 0.946352946, group: 'US cooking' },
      { id: 'gal', label: 'Gallons (US)', symbol: 'gal (US)', factor: 3.785411784, group: 'Imperial / US' },
      { id: 'floz_uk', label: 'Fluid ounces (UK)', symbol: 'fl oz (UK)', factor: 0.0284130625, group: 'Imperial / UK' },
      { id: 'gal_uk', label: 'Gallons (UK)', symbol: 'gal (UK)', factor: 4.54609, group: 'Imperial / UK' },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    base: 'm/s',
    kind: 'linear',
    units: [
      { id: 'mps', label: 'Meters per second (m/s)', symbol: 'm/s', factor: 1, group: 'Metric' },
      { id: 'kmh', label: 'Kilometers per hour (km/h)', symbol: 'km/h', factor: 1 / 3.6, group: 'Metric' },
      { id: 'kmmin', label: 'Kilometers per minute (km/min)', symbol: 'km/min', factor: 1000 / 60, group: 'Metric' },
      { id: 'mph', label: 'Miles per hour (mph)', symbol: 'mph', factor: 0.44704, group: 'Imperial / US' },
      { id: 'fps', label: 'Feet per second (ft/s)', symbol: 'ft/s', factor: 0.3048, group: 'Imperial / US' },
      { id: 'knot', label: 'Knots (kn)', symbol: 'kn', factor: 0.5144444444444445, group: 'Nautical' },
      { id: 'mach', label: 'Mach (speed of sound, 340.29 m/s)', symbol: 'Mach', factor: 340.29, group: 'Science' },
      { id: 'c', label: 'Speed of light (c)', symbol: 'c', factor: 299792458, group: 'Science' },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    base: 's',
    kind: 'linear',
    units: [
      { id: 'ns', label: 'Nanoseconds (ns)', symbol: 'ns', factor: 1e-9 },
      { id: 'us', label: 'Microseconds (µs)', symbol: 'µs', factor: 1e-6 },
      { id: 'ms', label: 'Milliseconds (ms)', symbol: 'ms', factor: 0.001 },
      { id: 's', label: 'Seconds (s)', symbol: 's', factor: 1 },
      { id: 'min', label: 'Minutes (min)', symbol: 'min', factor: 60 },
      { id: 'h', label: 'Hours (h)', symbol: 'h', factor: 3600 },
      { id: 'day', label: 'Days', symbol: 'd', factor: 86400 },
      { id: 'week', label: 'Weeks', symbol: 'wk', factor: 604800 },
      { id: 'year', label: 'Years (365.25 days)', symbol: 'yr', factor: 31557600 },
    ],
  },
  {
    id: 'data',
    label: 'Digital storage',
    base: 'B',
    kind: 'linear',
    units: [
      { id: 'bit', label: 'Bits (b)', symbol: 'bit', factor: 0.125, group: 'Bits' },
      { id: 'kbit', label: 'Kilobits (kbit, 1000)', symbol: 'kbit', factor: 125, group: 'Bits' },
      { id: 'mbit', label: 'Megabits (Mbit, 1000²)', symbol: 'Mbit', factor: 125000, group: 'Bits' },
      { id: 'gbit', label: 'Gigabits (Gbit, 1000³)', symbol: 'Gbit', factor: 125000000, group: 'Bits' },
      { id: 'b', label: 'Bytes (B)', symbol: 'B', factor: 1, group: 'Decimal (1000)' },
      { id: 'kb', label: 'Kilobytes (kB, 1000)', symbol: 'kB', factor: 1000, group: 'Decimal (1000)' },
      { id: 'mb', label: 'Megabytes (MB, 1000²)', symbol: 'MB', factor: 1e6, group: 'Decimal (1000)' },
      { id: 'gb', label: 'Gigabytes (GB, 1000³)', symbol: 'GB', factor: 1e9, group: 'Decimal (1000)' },
      { id: 'tb', label: 'Terabytes (TB, 1000⁴)', symbol: 'TB', factor: 1e12, group: 'Decimal (1000)' },
      { id: 'pb', label: 'Petabytes (PB, 1000⁵)', symbol: 'PB', factor: 1e15, group: 'Decimal (1000)' },
      { id: 'kib', label: 'Kibibytes (KiB, 1024)', symbol: 'KiB', factor: 1024, group: 'Binary (1024)' },
      { id: 'mib', label: 'Mebibytes (MiB, 1024²)', symbol: 'MiB', factor: 1024 ** 2, group: 'Binary (1024)' },
      { id: 'gib', label: 'Gibibytes (GiB, 1024³)', symbol: 'GiB', factor: 1024 ** 3, group: 'Binary (1024)' },
      { id: 'tib', label: 'Tebibytes (TiB, 1024⁴)', symbol: 'TiB', factor: 1024 ** 4, group: 'Binary (1024)' },
      { id: 'pib', label: 'Pebibytes (PiB, 1024⁵)', symbol: 'PiB', factor: 1024 ** 5, group: 'Binary (1024)' },
    ],
  },
  {
    id: 'datatransfer',
    label: 'Data transfer rate',
    base: 'bit/s',
    kind: 'linear',
    units: [
      { id: 'bps', label: 'Bits per second (bit/s)', symbol: 'bit/s', factor: 1 },
      { id: 'kbps', label: 'Kilobits per second (kbit/s)', symbol: 'kbit/s', factor: 1000 },
      { id: 'mbps', label: 'Megabits per second (Mbit/s)', symbol: 'Mbit/s', factor: 1e6 },
      { id: 'gbps', label: 'Gigabits per second (Gbit/s)', symbol: 'Gbit/s', factor: 1e9 },
      { id: 'kbs', label: 'Kilobytes per second (kB/s, 8000 bit/s)', symbol: 'kB/s', factor: 8000 },
      { id: 'mbs', label: 'Megabytes per second (MB/s)', symbol: 'MB/s', factor: 8e6 },
      { id: 'gbs', label: 'Gigabytes per second (GB/s)', symbol: 'GB/s', factor: 8e9 },
      { id: 'kibs', label: 'Kibibytes per second (KiB/s)', symbol: 'KiB/s', factor: 8192 },
      { id: 'mibs', label: 'Mebibytes per second (MiB/s)', symbol: 'MiB/s', factor: 8388608 },
    ],
  },
  {
    id: 'pressure',
    label: 'Pressure',
    base: 'Pa',
    kind: 'linear',
    units: [
      { id: 'pa', label: 'Pascals (Pa)', symbol: 'Pa', factor: 1 },
      { id: 'hpa', label: 'Hectopascals (hPa)', symbol: 'hPa', factor: 100 },
      { id: 'kpa', label: 'Kilopascals (kPa)', symbol: 'kPa', factor: 1000 },
      { id: 'mpa', label: 'Megapascals (MPa)', symbol: 'MPa', factor: 1e6 },
      { id: 'bar', label: 'Bars', symbol: 'bar', factor: 100000 },
      { id: 'mbar', label: 'Millibars (mbar)', symbol: 'mbar', factor: 100 },
      { id: 'psi', label: 'Pounds per square inch (psi)', symbol: 'psi', factor: 6894.757293168 },
      { id: 'atm', label: 'Atmospheres (atm)', symbol: 'atm', factor: 101325 },
      { id: 'mmhg', label: 'Millimeters of mercury (mmHg)', symbol: 'mmHg', factor: 133.322387415 },
      { id: 'inhg', label: 'Inches of mercury (inHg)', symbol: 'inHg', factor: 3386.389 },
      { id: 'kgfcm2', label: 'Kilogram-force per cm² (kgf/cm²)', symbol: 'kgf/cm²', factor: 98066.5 },
    ],
  },
  {
    id: 'energy',
    label: 'Energy',
    base: 'J',
    kind: 'linear',
    units: [
      { id: 'j', label: 'Joules (J)', symbol: 'J', factor: 1 },
      { id: 'kj', label: 'Kilojoules (kJ)', symbol: 'kJ', factor: 1000 },
      { id: 'mj', label: 'Megajoules (MJ)', symbol: 'MJ', factor: 1e6 },
      { id: 'wh', label: 'Watt-hours (Wh)', symbol: 'Wh', factor: 3600 },
      { id: 'kwh', label: 'Kilowatt-hours (kWh)', symbol: 'kWh', factor: 3.6e6 },
      { id: 'cal', label: 'Calories (cal)', symbol: 'cal', factor: 4.184 },
      { id: 'kcal', label: 'Kilocalories (kcal)', symbol: 'kcal', factor: 4184 },
      { id: 'btu', label: 'British thermal units (BTU)', symbol: 'BTU', factor: 1055.05585262 },
      { id: 'ftlb', label: 'Foot-pounds (ft·lb)', symbol: 'ft·lb', factor: 1.3558179483314004 },
      { id: 'ev', label: 'Electronvolts (eV)', symbol: 'eV', factor: 1.602176634e-19 },
    ],
  },
  {
    id: 'power',
    label: 'Power',
    base: 'W',
    kind: 'linear',
    units: [
      { id: 'w', label: 'Watts (W)', symbol: 'W', factor: 1 },
      { id: 'kw', label: 'Kilowatts (kW)', symbol: 'kW', factor: 1000 },
      { id: 'mw', label: 'Megawatts (MW)', symbol: 'MW', factor: 1e6 },
      { id: 'hp_mech', label: 'Horsepower (mechanical, 745.7 W)', symbol: 'hp', factor: 745.6998715822702 },
      { id: 'hp_metric', label: 'Horsepower (metric, 735.5 W)', symbol: 'PS', factor: 735.49875 },
      { id: 'btuh', label: 'BTU per hour (BTU/h)', symbol: 'BTU/h', factor: 0.2930710701722222 },
      { id: 'ftlbs', label: 'Foot-pounds per second (ft·lb/s)', symbol: 'ft·lb/s', factor: 1.3558179483314004 },
    ],
  },
  {
    id: 'angle',
    label: 'Angle',
    base: 'deg',
    kind: 'linear',
    units: [
      { id: 'deg', label: 'Degrees (°)', symbol: '°', factor: 1 },
      { id: 'rad', label: 'Radians (rad)', symbol: 'rad', factor: 180 / Math.PI },
      { id: 'grad', label: 'Gradians (grad)', symbol: 'grad', factor: 0.9 },
      { id: 'arcmin', label: 'Arcminutes (′)', symbol: '′', factor: 1 / 60 },
      { id: 'arcsec', label: 'Arcseconds (″)', symbol: '″', factor: 1 / 3600 },
      { id: 'turn', label: 'Turns (full circle)', symbol: 'turn', factor: 360 },
    ],
  },
  {
    id: 'frequency',
    label: 'Frequency',
    base: 'Hz',
    kind: 'linear',
    units: [
      { id: 'hz', label: 'Hertz (Hz)', symbol: 'Hz', factor: 1 },
      { id: 'khz', label: 'Kilohertz (kHz)', symbol: 'kHz', factor: 1000 },
      { id: 'mhz', label: 'Megahertz (MHz)', symbol: 'MHz', factor: 1e6 },
      { id: 'ghz', label: 'Gigahertz (GHz)', symbol: 'GHz', factor: 1e9 },
      { id: 'rpm', label: 'Revolutions per minute (rpm)', symbol: 'rpm', factor: 1 / 60 },
    ],
  },
  {
    id: 'force',
    label: 'Force',
    base: 'N',
    kind: 'linear',
    units: [
      { id: 'n', label: 'Newtons (N)', symbol: 'N', factor: 1 },
      { id: 'kn', label: 'Kilonewtons (kN)', symbol: 'kN', factor: 1000 },
      { id: 'lbf', label: 'Pounds-force (lbf)', symbol: 'lbf', factor: 4.4482216152605 },
      { id: 'kgf', label: 'Kilogram-force (kgf)', symbol: 'kgf', factor: 9.80665 },
      { id: 'dyn', label: 'Dynes (dyn)', symbol: 'dyn', factor: 1e-5 },
      { id: 'ozf', label: 'Ounces-force (ozf)', symbol: 'ozf', factor: 0.27801385095378125 },
    ],
  },
  {
    id: 'fuel',
    label: 'Fuel economy',
    base: 'L/100 km',
    kind: 'fuel',
    units: [
      { id: 'l100', label: 'Liters per 100 km (L/100 km)', symbol: 'L/100 km', factor: 1 },
      { id: 'kml', label: 'Kilometers per liter (km/L)', symbol: 'km/L', factor: 100 },
      { id: 'mpgus', label: 'Miles per gallon (US)', symbol: 'mpg (US)', factor: 235.214583 },
      { id: 'mpguk', label: 'Miles per gallon (UK)', symbol: 'mpg (UK)', factor: 282.4809363 },
    ],
  },
];

export function ucCategory(categoryId: string): UcCategory | undefined {
  return UC_CATEGORIES.find((c) => c.id === categoryId);
}

export function ucUnit(categoryId: string, unitId: string): UcUnit | undefined {
  return ucCategory(categoryId)?.units.find((u) => u.id === unitId);
}

function tempToC(v: number, id: string): number {
  if (id === 'f') return ((v - 32) * 5) / 9;
  if (id === 'k') return v - 273.15;
  if (id === 'r') return ((v - 491.67) * 5) / 9;
  return v;
}

function tempFromC(v: number, id: string): number {
  if (id === 'f') return (v * 9) / 5 + 32;
  if (id === 'k') return v + 273.15;
  if (id === 'r') return (v + 273.15) * 1.8;
  return v;
}

function toBase(cat: UcCategory, unit: UcUnit, value: number): number {
  if (cat.kind === 'temperature') return tempToC(value, unit.id);
  if (cat.kind === 'fuel') {
    if (value <= 0) return NaN;
    if (unit.id === 'l100') return value;
    return unit.factor / value;
  }
  return value * unit.factor;
}

function fromBase(cat: UcCategory, unit: UcUnit, value: number): number {
  if (cat.kind === 'temperature') return tempFromC(value, unit.id);
  if (cat.kind === 'fuel') {
    if (value <= 0) return NaN;
    if (unit.id === 'l100') return value;
    return unit.factor / value;
  }
  return value / unit.factor;
}

export type UcConvertResult = { ok: true; value: number } | { ok: false; message: string };

export function convertUc(value: number, categoryId: string, fromId: string, toId: string): UcConvertResult {
  if (!Number.isFinite(value)) return { ok: false, message: 'Enter a valid number.' };
  const cat = ucCategory(categoryId);
  if (!cat) return { ok: false, message: 'Unknown unit category.' };
  const from = cat.units.find((u) => u.id === fromId);
  const to = cat.units.find((u) => u.id === toId);
  if (!from || !to) return { ok: false, message: 'Unknown unit.' };
  if (cat.kind === 'fuel' && value <= 0) {
    return { ok: false, message: 'Fuel economy must be greater than 0.' };
  }
  const base = toBase(cat, from, value);
  const out = fromBase(cat, to, base);
  if (!Number.isFinite(out)) return { ok: false, message: 'This value cannot be converted — check the number and units.' };
  return { ok: true, value: out };
}

export function parseUcNumber(raw: string): UcConvertResult {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, message: 'Enter a value to convert.' };
  const cleaned = s.replace(/[,_\s]/g, '');
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(cleaned)) {
    return { ok: false, message: 'Enter a valid number, like 12.5, 1,000 or 1e-3.' };
  }
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return { ok: false, message: 'That number is too large to convert.' };
  return { ok: true, value: n };
}

function addThousands(intPart: string): string {
  const neg = intPart.startsWith('-');
  const digits = neg ? intPart.slice(1) : intPart;
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return (neg ? '-' : '') + out;
}

/** Group integer digits in a plain or scientific-notation number string. */
export function groupUcNumber(s: string): string {
  if (!s) return s;
  const [mantissa, exp] = s.split(/e/i);
  const [intPart, frac] = mantissa.split('.');
  let out = addThousands(intPart);
  if (frac !== undefined) out += '.' + frac;
  if (exp !== undefined) out += 'e' + exp;
  return out;
}

/** Format a converted value; `sig` is significant digits (2–15, default 10 = auto). */
export function formatUcNumber(n: number, sig = 10, grouping = false): string {
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  const digits = Math.max(2, Math.min(15, Math.round(sig) || 10));
  const abs = Math.abs(n);
  let s: string;
  if (abs >= 1e15 || abs < 1e-9) {
    s = n.toExponential(digits - 1).replace(/\.?0+e/, 'e');
  } else {
    s = String(Number(n.toPrecision(digits)));
  }
  return grouping ? groupUcNumber(s) : s;
}

export type UcRow = {
  unit: UcUnit;
  value: number;
  formatted: string;
  isFrom: boolean;
  isTo: boolean;
};

export function convertUcAll(
  value: number,
  categoryId: string,
  fromId: string,
  toId = '',
  sig = 10,
  grouping = false,
): { ok: true; rows: UcRow[] } | { ok: false; message: string } {
  const cat = ucCategory(categoryId);
  if (!cat) return { ok: false, message: 'Unknown unit category.' };
  const rows: UcRow[] = [];
  for (const unit of cat.units) {
    const res = convertUc(value, categoryId, fromId, unit.id);
    if (!res.ok) return { ok: false, message: res.message };
    rows.push({
      unit,
      value: res.value,
      formatted: formatUcNumber(res.value, sig, grouping),
      isFrom: unit.id === fromId,
      isTo: unit.id === toId,
    });
  }
  return { ok: true, rows };
}

const TEMP_FORMULAS: Record<string, string> = {
  'c>f': '°F = °C × 9/5 + 32',
  'f>c': '°C = (°F − 32) × 5/9',
  'c>k': 'K = °C + 273.15',
  'k>c': '°C = K − 273.15',
  'f>k': 'K = (°F − 32) × 5/9 + 273.15',
  'k>f': '°F = (K − 273.15) × 9/5 + 32',
  'c>r': '°R = (°C + 273.15) × 9/5',
  'r>c': '°C = (°R − 491.67) × 5/9',
  'f>r': '°R = °F + 459.67',
  'r>f': '°F = °R − 459.67',
  'k>r': '°R = K × 9/5',
  'r>k': 'K = °R × 5/9',
};

/** One-line explanation of how the conversion is calculated. */
export function ucFormula(categoryId: string, fromId: string, toId: string): string {
  const cat = ucCategory(categoryId);
  if (!cat) return '';
  const from = cat.units.find((u) => u.id === fromId);
  const to = cat.units.find((u) => u.id === toId);
  if (!from || !to) return '';
  if (from.id === to.id) return `Same unit (${from.symbol}) — the value stays the same.`;
  if (cat.kind === 'temperature') {
    return TEMP_FORMULAS[`${from.id}>${to.id}`] || `Convert ${from.symbol} → °C → ${to.symbol}`;
  }
  if (cat.kind === 'fuel') {
    if (from.id === 'l100') return `${to.symbol} = ${formatUcNumber(to.factor, 10)} ÷ (L/100 km)`;
    if (to.id === 'l100') return `L/100 km = ${formatUcNumber(from.factor, 10)} ÷ (${from.symbol})`;
    return `Convert ${from.symbol} → L/100 km → ${to.symbol}`;
  }
  const ratio = from.factor / to.factor;
  if (ratio >= 1) {
    return `1 ${from.symbol} = ${formatUcNumber(ratio, 10)} ${to.symbol} · multiply by ${formatUcNumber(ratio, 10)}`;
  }
  return `1 ${from.symbol} = ${formatUcNumber(ratio, 10)} ${to.symbol} · divide by ${formatUcNumber(1 / ratio, 10)}`;
}

/** Returns a warning when a temperature is below absolute zero, otherwise an empty string. */
export function ucAbsoluteZeroWarning(categoryId: string, fromId: string, value: number): string {
  const cat = ucCategory(categoryId);
  if (!cat || cat.kind !== 'temperature' || !Number.isFinite(value)) return '';
  const c = tempToC(value, fromId);
  if (c < -273.15 - 1e-9) return 'This temperature is below absolute zero (−273.15 °C / −459.67 °F). Check the value or scale.';
  return '';
}

export type UcBatchRow = {
  line: number;
  input: string;
  ok: boolean;
  value?: number;
  formatted?: string;
  error?: string;
};

export function convertUcBatch(
  text: string,
  categoryId: string,
  fromId: string,
  toId: string,
  sig = 10,
  grouping = false,
): { rows: UcBatchRow[]; okCount: number; errorCount: number } {
  const lines = String(text ?? '').split(/\r?\n/);
  const rows: UcBatchRow[] = [];
  let okCount = 0;
  let errorCount = 0;
  lines.forEach((raw, i) => {
    const input = raw.trim();
    if (!input) return;
    const parsed = parseUcNumber(input);
    if (!parsed.ok) {
      rows.push({ line: i + 1, input, ok: false, error: parsed.message });
      errorCount++;
      return;
    }
    const res = convertUc(parsed.value, categoryId, fromId, toId);
    if (!res.ok) {
      rows.push({ line: i + 1, input, ok: false, error: res.message });
      errorCount++;
      return;
    }
    rows.push({ line: i + 1, input, ok: true, value: res.value, formatted: formatUcNumber(res.value, sig, grouping) });
    okCount++;
  });
  return { rows, okCount, errorCount };
}

export function ucDownloadName(categoryId: string, fromId: string, toId: string): string {
  return `unit-conversion-${categoryId}-${fromId}-to-${toId}.txt`;
}

export function formatUcReport(
  value: number,
  categoryId: string,
  fromId: string,
  toId: string,
  sig = 10,
  grouping = false,
): string {
  const cat = ucCategory(categoryId);
  if (!cat) return '';
  const from = cat.units.find((u) => u.id === fromId);
  const all = convertUcAll(value, categoryId, fromId, toId, sig, grouping);
  if (!from || !all.ok) return '';
  const lines: string[] = [];
  lines.push(`Unit conversion — ${cat.label}`);
  lines.push(`${formatUcNumber(value, sig, grouping)} ${from.symbol} converted to ${cat.units.length} units`);
  lines.push(`Formula: ${ucFormula(categoryId, fromId, toId)}`);
  lines.push('');
  for (const row of all.rows) {
    const mark = row.isFrom ? ' (from)' : row.isTo ? ' (to)' : '';
    lines.push(`${row.unit.label}${mark}: ${row.formatted} ${row.unit.symbol}`);
  }
  return lines.join('\n');
}

export function formatUcBatchTsv(rows: UcBatchRow[], toSymbol: string): string {
  const out = ['Line\tInput\tResult\tStatus'];
  for (const r of rows) {
    out.push(r.ok ? `${r.line}\t${r.input}\t${r.formatted} ${toSymbol}\tOK` : `${r.line}\t${r.input}\t\t${r.error || 'Error'}`);
  }
  return out.join('\n');
}

export type UcPreset = { label: string; category: string; from: string; to: string; value: string };

export const UC_PRESETS: UcPreset[] = [
  { label: '1 km → miles', category: 'length', from: 'km', to: 'mi', value: '1' },
  { label: '100 °C → °F', category: 'temperature', from: 'c', to: 'f', value: '100' },
  { label: '1 kg → pounds', category: 'weight', from: 'kg', to: 'lb', value: '1' },
  { label: '1 GB → MiB', category: 'data', from: 'gb', to: 'mib', value: '1' },
  { label: '70 mph → km/h', category: 'speed', from: 'mph', to: 'kmh', value: '70' },
  { label: '1 acre → m²', category: 'area', from: 'acre', to: 'm2', value: '1' },
  { label: '1 cup → mL', category: 'volume', from: 'cup', to: 'ml', value: '1' },
  { label: '1 bar → psi', category: 'pressure', from: 'bar', to: 'psi', value: '1' },
];