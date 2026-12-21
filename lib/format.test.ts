import { describe, expect, it } from "vitest";
import {
  formatPercentChange,
  formatPrice,
  formatRate,
  formatSlippage,
  formatTokenAmount,
  formatTokenUnits,
  formatUsd,
  fromBaseUnits,
  isValidDecimalAmount,
  normalizeAmountInput,
  shortHash,
  toBaseUnits,
} from "./format";

describe("toBaseUnits", () => {
  it("converts whole amounts respecting decimals", () => {
    expect(toBaseUnits("100", 6)).toBe("100000000");
    expect(toBaseUnits("1", 18)).toBe("1000000000000000000");
  });

  it("converts fractional amounts", () => {
    expect(toBaseUnits("1.5", 18)).toBe("1500000000000000000");
    expect(toBaseUnits("0.000001", 6)).toBe("1");
  });

  it("handles BTC-style 8 decimal tokens", () => {
    expect(toBaseUnits("0.00000001", 8)).toBe("1");
    expect(toBaseUnits("1", 8)).toBe("100000000");
  });

  it("rejects zero, negative, empty, and malformed input", () => {
    expect(() => toBaseUnits("0", 18)).toThrow();
    expect(() => toBaseUnits("0.0", 18)).toThrow();
    expect(() => toBaseUnits("-1", 18)).toThrow();
    expect(() => toBaseUnits("", 18)).toThrow();
    expect(() => toBaseUnits("1e18", 18)).toThrow();
    expect(() => toBaseUnits("abc", 18)).toThrow();
    expect(() => toBaseUnits("1,5", 18)).toThrow();
  });
});

describe("fromBaseUnits", () => {
  it("converts base units back to human amounts", () => {
    expect(fromBaseUnits("100000000", 6)).toBe("100");
    expect(fromBaseUnits("1500000000000000000", 18)).toBe("1.5");
    expect(fromBaseUnits("1", 8)).toBe("0.00000001");
  });

  it("rejects non-integer or malformed base units", () => {
    expect(() => fromBaseUnits("1.5", 18)).toThrow();
    expect(() => fromBaseUnits("-1", 18)).toThrow();
    expect(() => fromBaseUnits("abc", 18)).toThrow();
  });
});

describe("isValidDecimalAmount", () => {
  it("accepts positive decimals and integers", () => {
    expect(isValidDecimalAmount("1")).toBe(true);
    expect(isValidDecimalAmount("0.5")).toBe(true);
    expect(isValidDecimalAmount("1000000")).toBe(true);
  });

  it("rejects zero in any form, and invalid formats", () => {
    expect(isValidDecimalAmount("0")).toBe(false);
    expect(isValidDecimalAmount("0.0")).toBe(false);
    expect(isValidDecimalAmount("0.000")).toBe(false);
    expect(isValidDecimalAmount("-1")).toBe(false);
    expect(isValidDecimalAmount("1e5")).toBe(false);
    expect(isValidDecimalAmount("")).toBe(false);
    expect(isValidDecimalAmount(".5")).toBe(false);
  });
});

describe("formatTokenAmount (es-419)", () => {
  it("stables use exactly 2 decimals and a floor", () => {
    expect(formatTokenAmount("248.5", "USDC")).toBe("248.50");
    expect(formatTokenAmount("1705.4412", "USDC")).toBe("1,705.44");
    expect(formatTokenAmount("0.004", "DAI")).toBe("< 0.01");
    expect(formatTokenAmount("0", "USDC")).toBe("0");
  });

  it("ETH-like tokens keep 4 significant digits, trim zeros and cap at 8 decimals", () => {
    expect(formatTokenAmount("0.5", "ETH")).toBe("0.5");
    expect(formatTokenAmount("0.8421", "ETH")).toBe("0.8421");
    expect(formatTokenAmount("0.0014659", "ETH")).toBe("0.001466");
    expect(formatTokenAmount("0.00000000123", "WETH")).toBe("< 0.00000001");
    expect(formatTokenAmount("1234.5", "ETH")).toBe("1,234.50");
  });

  it("BTC-like tokens allow up to 6 decimals", () => {
    expect(formatTokenAmount("0.00315", "cbBTC")).toBe("0.00315");
    expect(formatTokenAmount("0.0031549", "WBTC")).toBe("0.003155");
  });

  it("truncates minimums and balances instead of rounding", () => {
    expect(formatTokenAmount("1696.9099", "USDC", { truncate: true })).toBe("1,696.90");
    expect(formatTokenAmount("0.0014586", "ETH", { truncate: true })).toBe("0.001458");
    expect(formatTokenUnits(BigInt("842199999999999999"), 18, "ETH", { truncate: true })).toBe("0.8421");
  });
});

describe("other display formats", () => {
  it("formats USD with the US$ prefix and a floor", () => {
    expect(formatUsd(1706.287)).toBe("US$1,706.29");
    expect(formatUsd(0.004)).toBe("< US$0.01");
    expect(formatUsd(0)).toBe("US$0.00");
  });

  it("formats percent changes with NBSP and a real minus sign", () => {
    expect(formatPercentChange(2.1449)).toBe("+2.14 %");
    expect(formatPercentChange(-1.07)).toBe("−1.07 %");
  });

  it("formats slippage with 0 to 2 decimals", () => {
    expect(formatSlippage(0.5)).toBe("0.5 %");
    expect(formatSlippage(1)).toBe("1 %");
  });

  it("formats rates with at least 4 significant digits", () => {
    expect(formatRate("0.5", "1705.435", "ETH", "USDC")).toBe("1 ETH = 3,410.87 USDC");
    expect(formatRate("1705.435", "0.5", "USDC", "ETH")).toBe("1 USDC = 0.0002932 ETH");
    expect(formatRate("100", "99.98", "DAI", "USDC")).toBe("1 DAI = 0.9998 USDC");
    expect(formatRate("1", "0.5", "ETH", "WETH")).toBe("1 ETH = 0.5000 WETH");
    expect(formatRate("1", "0.0326", "ETH", "cbBTC")).toBe("1 ETH = 0.03260 cbBTC");
  });

  it("formats sub-dollar reference prices with 4 significant digits", () => {
    expect(formatPrice(0.2)).toBe("0.2000");
    expect(formatPrice(0.06009)).toBe("0.06009");
    expect(formatPrice(3412.578)).toBe("3,412.58");
  });

  it("shortens hashes", () => {
    expect(shortHash("0x5e1d00000000000000000000000000000000000000000000000000000000a07b")).toBe("0x5e1d…a07b");
  });
});

describe("normalizeAmountInput", () => {
  it("turns a comma into a dot and prefixes a bare dot", () => {
    expect(normalizeAmountInput("0,5", 18)).toBe("0.5");
    expect(normalizeAmountInput(",5", 18)).toBe("0.5");
    expect(normalizeAmountInput("007", 18)).toBe("7");
    expect(normalizeAmountInput("", 18)).toBe("");
  });

  it("rejects letters, a second separator and extra decimals", () => {
    expect(normalizeAmountInput("1a", 18)).toBeNull();
    expect(normalizeAmountInput("1.2.3", 18)).toBeNull();
    expect(normalizeAmountInput("1.1234567", 6)).toBeNull();
  });
});
