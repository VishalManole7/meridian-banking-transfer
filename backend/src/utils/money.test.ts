import { describe, expect, it } from "vitest";
import {
  minorUnitsToDecimalString,
  MoneyValidationError,
  normalizeDecimalString,
  parseMoneyToMinorUnits,
} from "./money.js";

describe("money utilities (exact minor-unit arithmetic)", () => {
  it("parses exact decimal strings and avoids IEEE-754 float precision bugs", () => {
    const a = parseMoneyToMinorUnits("0.1");
    const b = parseMoneyToMinorUnits("0.2");
    expect(a + b).toBe(30n);
    expect(minorUnitsToDecimalString(a + b)).toBe("0.30");
  });

  it("normalizes integer and 1-decimal inputs to 2 decimal places", () => {
    expect(normalizeDecimalString("50000")).toBe("50000.00");
    expect(normalizeDecimalString("12.5")).toBe("12.50");
    expect(normalizeDecimalString("0", { allowZero: true })).toBe("0.00");
  });

  it("rejects negative values and zero when disallowed", () => {
    expect(() => parseMoneyToMinorUnits("-10.00", { allowZero: true })).toThrow(
      MoneyValidationError
    );
    expect(() => parseMoneyToMinorUnits(-1, { allowZero: true })).toThrow(
      MoneyValidationError
    );
    expect(() => parseMoneyToMinorUnits("0.00")).toThrow(MoneyValidationError);
  });

  it("rejects amounts with more than 2 decimal places", () => {
    expect(() => parseMoneyToMinorUnits("10.123")).toThrow(
      MoneyValidationError
    );
    expect(() => parseMoneyToMinorUnits(10.129)).toThrow(MoneyValidationError);
  });
});
