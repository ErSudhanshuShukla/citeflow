import { describe, expect, it } from "vitest";
import {
  extractMathExpression,
  safeCalculate,
} from "@/lib/agent/helpers/calculator";

describe("safe calculator tool", () => {
  it("extracts arithmetic expressions from natural language prompts", () => {
    expect(extractMathExpression("what is 42 * (18 + 2)?")).toBe(
      "42 * (18 + 2)"
    );
    expect(extractMathExpression("Calculate 125 / 5 please")).toBe("125 / 5");
    expect(extractMathExpression("hello there")).toBeNull();
  });

  it("evaluates operator precedence, powers, decimals, and unary minus", () => {
    expect(safeCalculate("42 * (18 + 2)")).toBe(840);
    expect(safeCalculate("2 + 3 * 4")).toBe(14);
    expect(safeCalculate("2 ^ 5")).toBe(32);
    expect(safeCalculate("-3.5 + 1.5")).toBe(-2);
    expect(safeCalculate("10 % 3")).toBe(1);
  });

  it("rejects division by zero and unsafe input", () => {
    expect(safeCalculate("10 / 0")).toBeNull();
    expect(safeCalculate("process.exit(1)")).toBeNull();
    expect(safeCalculate("2 + (3 * 4")).toBeNull();
    expect(safeCalculate(`${"(".repeat(60)}1${")".repeat(60)}`)).toBeNull();
    expect(safeCalculate("1+".repeat(150) + "1")).toBeNull();
  });
});
