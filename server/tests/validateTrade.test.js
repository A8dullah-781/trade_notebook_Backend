import { describe, test, expect } from "@jest/globals";
import { toUtc } from "../src/utils/tradeTime.js";
import { validateTrade } from "../src/utils/validateTrade.js";

const baseLong = {
  pair: "EURUSD",
  direction: "long",
  entry_time: "2026-10-28T09:15",
  exit_time: "2026-10-28T11:40",
  entry_price: 1.085,
  exit_price: 1.0896,
  stop_loss: 1.082,
  take_profit: 1.091,
  amount: 92,
  strategy_id: 51,
  followed_strategy: true,
  notes: "  waited for retest  ",
};

const make = (changes) => ({ ...baseLong, ...changes });

describe("toUtc", () => {
  test("London in late October (GMT) stays 09:15Z", () => {
    expect(toUtc("2026-10-28T09:15", "Europe/London").toISOString()).toBe("2026-10-28T09:15:00.000Z");
  });
  test("New York in late October (EDT, UTC-4) becomes 13:15Z", () => {
    expect(toUtc("2026-10-28T09:15", "America/New_York").toISOString()).toBe("2026-10-28T13:15:00.000Z");
  });
  test("Karachi (UTC+5) becomes 04:15Z", () => {
    expect(toUtc("2026-10-28T09:15", "Asia/Karachi").toISOString()).toBe("2026-10-28T04:15:00.000Z");
  });
  test("a trailing Z is rejected", () => {
    expect(() => toUtc("2026-10-28T09:15Z", "UTC")).toThrow("Time must not include Z or an offset");
  });
  test("invalid time is rejected", () => {
    expect(() => toUtc("abc", "UTC")).toThrow("Invalid time or timezone");
  });
  test("invalid zone is rejected", () => {
    expect(() => toUtc("2026-10-28T09:15", "Mars/Base")).toThrow("Invalid time or timezone");
  });
});

describe("validateTrade", () => {
  test("valid long trade: cleans notes, converts times, keeps amount", () => {
    const out = validateTrade(baseLong, "UTC");
    expect(out.notes).toBe("waited for retest");
    expect(out.strategy_id).toBe(51);
    expect(out.entry_time.toISOString()).toBe("2026-10-28T09:15:00.000Z");
    expect(out.exit_time.toISOString()).toBe("2026-10-28T11:40:00.000Z");
    expect(out.amount).toBe(92);
  });
  test("valid short trade passes", () => {
    const body = make({
      direction: "short",
      stop_loss: 1.088,
      take_profit: 1.079,
      exit_price: 1.082,
      amount: 50,
    });
    expect(validateTrade(body, "UTC").direction).toBe("short");
  });
  test("blank notes become null", () => {
    expect(validateTrade(make({ notes: "   " }), "UTC").notes).toBeNull();
  });
  test("missing field", () => {
    const body = make({});
    delete body.pair;
    expect(() => validateTrade(body, "UTC")).toThrow("All fields are required");
  });
  test("bad direction", () => {
    expect(() => validateTrade(make({ direction: "up" }), "UTC")).toThrow("Direction must be long or short");
  });
  test("price of 0", () => {
    expect(() => validateTrade(make({ entry_price: 0 }), "UTC")).toThrow("Prices must be positive numbers");
  });
  test("negative amount", () => {
    expect(() => validateTrade(make({ amount: -5 }), "UTC")).toThrow("Amount must be a number, 0 or more");
  });
  test("blank amount", () => {
    expect(() => validateTrade(make({ amount: "" }), "UTC")).toThrow("Amount must be a number, 0 or more");
  });
  test("long with take profit below entry", () => {
    expect(() => validateTrade(make({ take_profit: 1.08 }), "UTC")).toThrow("For a long trade");
  });
  test("breakeven with an amount above 0", () => {
    expect(() => validateTrade(make({ exit_price: 1.085, amount: 5 }), "UTC")).toThrow("Breakeven trade must have amount 0");
  });
  test("win or loss with amount 0", () => {
    expect(() => validateTrade(make({ amount: 0 }), "UTC")).toThrow("Amount must be above 0 for a win or a loss");
  });
  test("exit time before entry time", () => {
    expect(() => validateTrade(make({ exit_time: "2026-10-28T08:00" }), "UTC")).toThrow("Exit time must be after entry time");
  });
  test("strategy id 0", () => {
    expect(() => validateTrade(make({ strategy_id: 0 }), "UTC")).toThrow("Invalid strategy");
  });
  test("followed_strategy must be a boolean", () => {
    expect(() => validateTrade(make({ followed_strategy: "yes" }), "UTC")).toThrow("Followed strategy must be true or false");
  });
  test("notes over 1000 characters", () => {
    expect(() => validateTrade(make({ notes: "a".repeat(1001) }), "UTC")).toThrow("Text should be under 1000 characters");
  });
});