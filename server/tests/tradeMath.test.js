import { describe, test, expect } from "@jest/globals";
import { getSignedPnl, getRStats, withR } from "../src/utils/tradeMath.js";
import { toCents, fromCents } from "../src/utils/money.js";

describe("getSignedPnl", () => {
  test("long, price up: win (+)", () => {
    expect(getSignedPnl("long", 1.085, 1.0896, 92)).toBe(92);
  });
  test("long, price down: loss (-)", () => {
    expect(getSignedPnl("long", 1.085, 1.082, 50)).toBe(-50);
  });
  test("short, price down: win (+)", () => {
    expect(getSignedPnl("short", 1.09, 1.08, 50)).toBe(50);
  });
  test("short, price up: loss (-)", () => {
    expect(getSignedPnl("short", 1.08, 1.09, 50)).toBe(-50);
  });
  test("breakeven returns 0", () => {
    expect(getSignedPnl("long", 1.085, 1.085, 0)).toBe(0);
  });
  test("string inputs are converted", () => {
    expect(getSignedPnl("long", "1.0850", "1.0896", "92")).toBe(92);
  });
  test("bad direction throws 400", () => {
    expect(() => getSignedPnl("up", 1, 2, 3)).toThrow("Direction must be long or short");
  });
});

describe("getRStats", () => {
  test("long: planned 1:2, result +1.5R", () => {
    // risk = 1.0850 - 1.0820 = 0.0030, reward = 1.0910 - 1.0850 = 0.0060, profit = 0.0045
    expect(getRStats("long", 1.085, 1.082, 1.091, 1.0895)).toEqual({
      planned_rr: 2,
      result_r: 1.5,
    });
  });
  test("long stopped out: result -1R", () => {
    expect(getRStats("long", 1.085, 1.082, 1.091, 1.082).result_r).toBe(-1);
  });
  test("short: planned 1:2, result +1R", () => {
    // risk = 1.0880 - 1.0850 = 0.0030, reward = 1.0850 - 1.0790 = 0.0060, profit = 0.0030
    expect(getRStats("short", 1.085, 1.088, 1.079, 1.082)).toEqual({
      planned_rr: 2,
      result_r: 1,
    });
  });
  test("stop at entry: both null", () => {
    expect(getRStats("long", 1.085, 1.085, 1.091, 1.09)).toEqual({
      planned_rr: null,
      result_r: null,
    });
  });
  test("stop past entry (trailed): both null", () => {
    expect(getRStats("long", 1.085, 1.087, 1.091, 1.09).planned_rr).toBeNull();
  });
});

describe("withR", () => {
  test("keeps the trade fields and adds planned_rr and result_r", () => {
    const trade = {
      id: 7,
      direction: "long",
      entry_price: "1.08500000",
      stop_loss: "1.08200000",
      take_profit: "1.09100000",
      exit_price: "1.08950000",
    };
    expect(withR(trade)).toEqual({ ...trade, planned_rr: 2, result_r: 1.5 });
  });
});

describe("money helpers", () => {
  test("toCents with 2 decimals", () => {
    expect(toCents("92.50")).toBe(9250);
  });
  test("toCents negative", () => {
    expect(toCents("-50.00")).toBe(-5000);
  });
  test("fromCents", () => {
    expect(fromCents(9250)).toBe(92.5);
    expect(fromCents(-5000)).toBe(-50);
  });
});