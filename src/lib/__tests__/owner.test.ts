import { describe, expect, it } from "vitest";
import { OWNER_SYSTEM_INFO } from "@/lib/ai/owner";

describe("OWNER_SYSTEM_INFO", () => {
  it("contains owner identity and clickable contact links", () => {
    expect(OWNER_SYSTEM_INFO).toContain("Sudhanshu Shukla");
    expect(OWNER_SYSTEM_INFO).toContain("github.com/ersudhanshushukla");
    expect(OWNER_SYSTEM_INFO).toContain("linkedin.com/in/ersudhanshushukla");
    expect(OWNER_SYSTEM_INFO).toContain("sudhanshushukla.vercel.app");
    expect(OWNER_SYSTEM_INFO).toContain("er.sudhanshushukla@gmail.com");
  });
});
