const DECIMAL_RE = /^\d+(?:\.\d+)?$/;

/**
 * Parses a decimal string into integer minor units (paise/cents) without float arithmetic.
 * Returns null if the string is invalid, negative, or exceeds 2 decimal places.
 */
export function parseDecimalToMinorUnits(rawInput: string): bigint | null {
  const raw = rawInput.trim();
  if (!raw || raw.startsWith("-") || !DECIMAL_RE.test(raw)) {
    return null;
  }
  const [wholeRaw, fracRaw = ""] = raw.split(".");
  if (fracRaw.length > 2) {
    return null;
  }
  const whole = wholeRaw.replace(/^0+/, "") || "0";
  const frac = fracRaw.padEnd(2, "0");
  return BigInt(whole) * 100n + BigInt(frac);
}

/**
 * Converts integer minor units to canonical decimal string (e.g. "50000.00").
 */
export function minorUnitsToDecimalString(minor: bigint): string {
  const isNeg = minor < 0n;
  const abs = isNeg ? -minor : minor;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${isNeg ? "-" : ""}${whole.toString()}.${frac}`;
}

/**
 * Sums an array of canonical decimal strings using BigInt minor units.
 */
export function sumDecimalStrings(values: string[]): string {
  let total = 0n;
  for (const val of values) {
    const minor = parseDecimalToMinorUnits(val);
    if (minor !== null) {
      total += minor;
    }
  }
  return minorUnitsToDecimalString(total);
}

/**
 * Computes initials from a full name (e.g. "Aarav Sharma" -> "AS").
 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Formats an exact decimal string (e.g. "50000.00") using Indian numbering grouping (₹50,000.00)
 * strictly via string manipulation (zero floating-point rounding).
 */
export function formatCurrency(decimalStr: string, symbol = "₹"): string {
  const minor = parseDecimalToMinorUnits(decimalStr);
  if (minor === null) {
    return `${symbol}0.00`;
  }
  const wholeStr = (minor / 100n).toString();
  const fracStr = (minor % 100n).toString().padStart(2, "0");

  // Indian comma grouping: last 3 digits, then groups of 2
  let formattedWhole = wholeStr;
  if (wholeStr.length > 3) {
    const lastThree = wholeStr.slice(-3);
    const rest = wholeStr.slice(0, -3);
    const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    formattedWhole = `${groupedRest},${lastThree}`;
  }

  return `${symbol}${formattedWhole}.${fracStr}`;
}

export function validateDecimalInput(
  rawInput: string,
  options: { allowZero?: boolean; maxMinorUnits?: bigint } = {}
): string | null {
  const { allowZero = false, maxMinorUnits } = options;
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return "Amount is required";
  }
  if (trimmed.startsWith("-")) {
    return "Amount cannot be negative";
  }
  if (!DECIMAL_RE.test(trimmed)) {
    return "Enter a valid numeric amount";
  }
  const [, frac = ""] = trimmed.split(".");
  if (frac.length > 2) {
    return "Maximum 2 decimal places allowed";
  }
  const minor = parseDecimalToMinorUnits(trimmed);
  if (minor === null) {
    return "Invalid amount";
  }
  if (!allowZero && minor <= 0n) {
    return "Amount must be greater than zero";
  }
  if (maxMinorUnits !== undefined && minor > maxMinorUnits) {
    return "Insufficient balance in source account";
  }
  return null;
}
