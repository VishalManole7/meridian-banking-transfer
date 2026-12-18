export class MoneyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyValidationError";
  }
}

const MAX_MINOR_UNITS = 999_999_999_999_999n; // NUMERIC(15, 2) max: 9,999,999,999,999.99
const POSITIVE_OR_ZERO_DECIMAL_RE = /^\d+(?:\.\d+)?$/;

/**
 * Parses a decimal string or finite JSON number strictly into integer minor units (paise/cents).
 * Never uses floating-point arithmetic for calculations or comparisons.
 */
export function parseMoneyToMinorUnits(
  input: string | number,
  options: { allowZero?: boolean; fieldName?: string } = {}
): bigint {
  const { allowZero = false, fieldName = "Amount" } = options;

  let raw: string;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) {
      throw new MoneyValidationError(`${fieldName} must be a finite number`);
    }
    if (input < 0) {
      throw new MoneyValidationError(`${fieldName} cannot be negative`);
    }
    raw = input.toString();
    if (raw.includes("e") || raw.includes("E")) {
      throw new MoneyValidationError(`${fieldName} must be provided in standard decimal notation`);
    }
  } else if (typeof input === "string") {
    raw = input.trim();
  } else {
    throw new MoneyValidationError(`${fieldName} must be a decimal string or number`);
  }

  if (raw.length === 0) {
    throw new MoneyValidationError(`${fieldName} is required`);
  }
  if (raw.startsWith("-")) {
    throw new MoneyValidationError(`${fieldName} cannot be negative`);
  }
  if (!POSITIVE_OR_ZERO_DECIMAL_RE.test(raw)) {
    throw new MoneyValidationError(`${fieldName} must be a valid non-negative decimal`);
  }

  const [wholePartRaw, fracPartRaw = ""] = raw.split(".");
  if (fracPartRaw.length > 2) {
    throw new MoneyValidationError(`${fieldName} must have at most 2 decimal places`);
  }

  const wholePart = wholePartRaw.replace(/^0+/, "") || "0";
  const fracPart = fracPartRaw.padEnd(2, "0");
  const minorUnits = BigInt(wholePart) * 100n + BigInt(fracPart);

  if (!allowZero && minorUnits <= 0n) {
    throw new MoneyValidationError(`${fieldName} must be greater than zero`);
  }
  if (minorUnits > MAX_MINOR_UNITS) {
    throw new MoneyValidationError(`${fieldName} exceeds maximum supported precision (NUMERIC(15, 2))`);
  }

  return minorUnits;
}

/**
 * Formats integer minor units (paise/cents) into an exact 2-decimal string (e.g. "50000.00").
 */
export function minorUnitsToDecimalString(minorUnits: bigint): string {
  if (minorUnits < 0n) {
    throw new MoneyValidationError("Monetary value cannot be negative");
  }
  const whole = minorUnits / 100n;
  const frac = (minorUnits % 100n).toString().padStart(2, "0");
  return `${whole.toString()}.${frac}`;
}

/**
 * Parses a PostgreSQL NUMERIC(15, 2) value into integer minor units.
 */
export function dbNumericToMinorUnits(value: string | number): bigint {
  return parseMoneyToMinorUnits(value, { allowZero: true, fieldName: "Balance" });
}

/**
 * Validates and normalizes an input monetary amount to canonical "XX.YY" string.
 */
export function normalizeDecimalString(
  input: string | number,
  options: { allowZero?: boolean; fieldName?: string } = {}
): string {
  const minor = parseMoneyToMinorUnits(input, options);
  return minorUnitsToDecimalString(minor);
}
