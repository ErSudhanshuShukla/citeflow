import { NextResponse } from "next/server";
import { logger } from "@/lib/core/logger";

// Base application error for predictable HTTP responses across API routes.
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 500,
    public readonly code = "INTERNAL_ERROR"
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request.") {
    super(message, 400, "BAD_REQUEST");
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Please sign in to continue.") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found.") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ExternalServiceError extends AppError {
  constructor(message = "Upstream AI service failed.", statusCode = 502) {
    super(message, statusCode, "UPSTREAM_ERROR");
  }
}

// Single place to log errors with Winston and return safe, consistent JSON responses.
export function handleApiError(
  err: unknown,
  context: Record<string, unknown> = {}
) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, { code: err.code, ...context, error: err });
    } else {
      logger.warn(err.message, { code: err.code, ...context });
    }
    const responseHeaders: Record<string, string> = {};
    if ("retryAfterSeconds" in err && typeof err.retryAfterSeconds === "number") {
      responseHeaders["Retry-After"] = String(err.retryAfterSeconds);
    }
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.statusCode, headers: responseHeaders }
    );
  }

  logger.error("Unhandled API error", { ...context, error: err });
  return NextResponse.json(
    { error: "Something went wrong on the server.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
