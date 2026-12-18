import { describe, expect, it } from "vitest";
import {
  formatCurrency,
  parseDecimalToMinorUnits,
  sumDecimalStrings,
  validateDecimalInput,
} from "./money.js";

describe("frontend exact money helpers", () => {
  it("formats Indian currency accurately without float drift", () => {
    expect(formatCurrency("50000.00")).toBe("₹50,000.00");
    expect(formatCurrency("1250000.5")).toBe("₹12,50,000.50");
    expect(formatCurrency("0.00")).toBe("₹0.00");
  });

  it("sums balances using BigInt minor units", () => {
    expect(sumDecimalStrings(["50000.00", "25000.10", "10000.20"])).toBe(
      "85000.30"
    );
  });

  it("validates over-balance and decimal precision", () => {
    const balance = parseDecimalToMinorUnits("500.00")!;
    expect(
      validateDecimalInput("500.01", { maxMinorUnits: balance })
    ).toMatch(/Insufficient balance/i);
    expect(validateDecimalInput("10.123")).toMatch(/2 decimal places/i);
    expect(validateDecimalInput("100.00", { maxMinorUnits: balance })).toBeNull();
  });
});
