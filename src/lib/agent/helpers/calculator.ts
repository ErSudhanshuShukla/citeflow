// Safe recursive-descent arithmetic evaluator (no eval / Function)
// Supports +, -, *, /, %, ^, parentheses, decimals, and unary minus.

export function extractMathExpression(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match explicit math-style prompts or standalone expressions
  const match = trimmed.match(/[\d().][\d\s+\-*/%^().]*[\d)]/);
  if (!match) return null;

  const candidate = match[0].trim();
  if (!/[+\-*/%^]/.test(candidate)) return null;
  if (!/\d/.test(candidate)) return null;

  return candidate;
}

const MAX_EXPRESSION_LENGTH = 200;
const MAX_NESTING_DEPTH = 32;

class Parser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly input: string) {}

  parse(): number {
    const value = this.parseAddSub();
    this.skipWhitespace();
    if (this.pos < this.input.length) {
      throw new Error("Unexpected token in expression.");
    }
    if (!Number.isFinite(value)) {
      throw new Error("Expression result is not finite.");
    }
    return value;
  }

  private skipWhitespace() {
    while (this.pos < this.input.length && /\s/.test(this.input[this.pos])) {
      this.pos += 1;
    }
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (true) {
      this.skipWhitespace();
      const ch = this.input[this.pos];
      if (ch === "+" || ch === "-") {
        this.pos += 1;
        const right = this.parseMulDiv();
        left = ch === "+" ? left + right : left - right;
      } else {
        return left;
      }
    }
  }

  private parseMulDiv(): number {
    let left = this.parsePower();
    while (true) {
      this.skipWhitespace();
      const ch = this.input[this.pos];
      if (ch === "*" || ch === "/" || ch === "%") {
        this.pos += 1;
        const right = this.parsePower();
        if ((ch === "/" || ch === "%") && right === 0) {
          throw new Error("Division by zero.");
        }
        if (ch === "*") left *= right;
        else if (ch === "/") left /= right;
        else left %= right;
      } else {
        return left;
      }
    }
  }

  private parsePower(): number {
    const base = this.parseUnary();
    this.skipWhitespace();
    if (this.input[this.pos] === "^") {
      this.pos += 1;
      const exp = this.parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  private parseUnary(): number {
    this.skipWhitespace();
    const ch = this.input[this.pos];
    if (ch === "-") {
      this.pos += 1;
      return -this.parseUnary();
    }
    if (ch === "+") {
      this.pos += 1;
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    this.skipWhitespace();
    if (this.input[this.pos] === "(") {
      if (this.depth >= MAX_NESTING_DEPTH) {
        throw new Error("Expression nesting too deep.");
      }
      this.depth += 1;
      this.pos += 1;
      const value = this.parseAddSub();
      this.depth -= 1;
      this.skipWhitespace();
      if (this.input[this.pos] !== ")") {
        throw new Error("Missing closing parenthesis.");
      }
      this.pos += 1;
      return value;
    }

    const start = this.pos;
    while (
      this.pos < this.input.length &&
      /[\d.]/.test(this.input[this.pos])
    ) {
      this.pos += 1;
    }
    if (this.pos === start) {
      throw new Error("Expected number.");
    }
    const raw = this.input.slice(start, this.pos);
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      throw new Error("Invalid number.");
    }
    return num;
  }
}

export function safeCalculate(expression: string): number | null {
  if (!expression || expression.length > MAX_EXPRESSION_LENGTH) return null;
  try {
    const result = new Parser(expression).parse();
    return Number(result.toPrecision(12));
  } catch {
    return null;
  }
}
