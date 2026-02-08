import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";

// ============================================
// Calculator Tool
// ============================================

/**
 * A safe math expression evaluator.
 *
 * Supports: +, -, *, /, **, %, parentheses, and common Math functions
 * (sqrt, abs, round, floor, ceil, sin, cos, tan, log, PI, E).
 *
 * Does NOT use `eval()` — expressions are parsed and validated first.
 */
export const calculatorTool = new DynamicStructuredTool({
  name: "calculator",
  description:
    "Evaluate a mathematical expression and return the result. " +
    "Supports basic arithmetic (+, -, *, /, **), modulo (%), parentheses, " +
    "and common functions (sqrt, abs, round, floor, ceil, sin, cos, tan, log, PI, E). " +
    "Use this whenever you need to perform calculations.",
  schema: z.object({
    expression: z
      .string()
      .describe(
        'The mathematical expression to evaluate. Examples: "2 + 2", "sqrt(144)", "3.14 * (10 ** 2)"',
      ),
  }),
  func: async ({ expression }): Promise<string> => {
    try {
      const result = safeEvaluate(expression);
      return `${expression} = ${result}`;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return `Error evaluating "${expression}": ${message}`;
    }
  },
});

// ============================================
// Safe math evaluator (no eval!)
// ============================================

/** Allowed identifiers that map to Math properties/functions */
const MATH_CONTEXT: Record<string, number | ((...args: number[]) => number)> = {
  PI: Math.PI,
  E: Math.E,
  abs: Math.abs,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log,
  log2: Math.log2,
  log10: Math.log10,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  random: Math.random,
};

/**
 * Safely evaluates a math expression by:
 * 1. Validating it only contains allowed characters
 * 2. Replacing named functions/constants with their Math equivalents
 * 3. Using `Function()` constructor with a restricted scope
 */
function safeEvaluate(expression: string): number {
  // Strip whitespace for validation
  const cleaned = expression.trim();

  if (cleaned.length === 0) {
    throw new Error("Empty expression");
  }

  // Allow: digits, operators, parentheses, dots, commas, whitespace, and known identifiers
  const allowedPattern = /^[\d\s+\-*/().,%^a-zA-Z]+$/;
  if (!allowedPattern.test(cleaned)) {
    throw new Error("Expression contains invalid characters");
  }

  // Replace ^ with ** for exponentiation
  let prepared = cleaned.replace(/\^/g, "**");

  // Replace named identifiers with their scoped references
  for (const name of Object.keys(MATH_CONTEXT)) {
    const regex = new RegExp(`\\b${name}\\b`, "g");
    prepared = prepared.replace(regex, `__ctx.${name}`);
  }

  // Ensure no other identifiers snuck in (security check)
  // Strip out all valid __ctx.XXX references, then check for remaining identifiers
  const stripped = prepared.replace(/__ctx\.\w+/g, "0");
  const suspiciousIdent = stripped.match(/\b[a-zA-Z_]\w*\b/);
  if (suspiciousIdent) {
    throw new Error(`Unknown identifier: "${suspiciousIdent[0]}"`);
  }

  // Evaluate in restricted scope
  try {
    const fn = new Function("__ctx", `"use strict"; return (${prepared});`);
    const result = fn(MATH_CONTEXT);

    if (typeof result !== "number" || !isFinite(result)) {
      throw new Error("Expression did not produce a finite number");
    }

    return result;
  } catch (error) {
    if (error instanceof Error && error.message.includes("Expression")) {
      throw error;
    }
    throw new Error(`Invalid expression: "${expression}"`);
  }
}
