import { describe, expect, it } from "vitest";
import {
  AppError,
  BadRequestError,
  ExternalServiceError,
  NotFoundError,
  UnauthorizedError,
  handleApiError,
} from "@/lib/core/errors";
import { RateLimitError } from "@/lib/security/rateLimit";

describe("errors", () => {
  it("creates AppError subclasses with expected HTTP statuses", () => {
    expect(new BadRequestError("bad").statusCode).toBe(400);
    expect(new UnauthorizedError().statusCode).toBe(401);
    expect(new NotFoundError().statusCode).toBe(404);
    expect(new ExternalServiceError().statusCode).toBe(502);
    expect(new AppError("boom", 503, "DOWN").code).toBe("DOWN");
  });

  it("sets Retry-After header for RateLimitError", async () => {
    const res = handleApiError(new RateLimitError(12), { route: "/test" });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("12");
    expect(await res.json()).toMatchObject({ code: "RATE_LIMITED" });
  });

  it("never leaks internal error details on unknown errors", async () => {
    const res = handleApiError(new Error("secret db password"));
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.error).not.toContain("secret");
    expect(body.code).toBe("INTERNAL_ERROR");
  });
});
