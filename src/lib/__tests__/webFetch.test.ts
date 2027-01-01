import { beforeEach, describe, expect, it, vi } from "vitest";

const lookupMock = vi.fn();

vi.mock("node:dns/promises", () => ({
  lookup: (...args: unknown[]) => lookupMock(...args),
}));

import {
  createPinnedLookup,
  resolveAndValidatePublicIp,
} from "@/agent/tools/webFetch";

describe("webFetch DNS rebinding defense", () => {
  beforeEach(() => {
    lookupMock.mockReset();
  });

  it("returns the validated public IP when all DNS records are public", async () => {
    lookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    const pinned = await resolveAndValidatePublicIp("https://example.com/page");
    expect(pinned).toEqual({ address: "93.184.216.34", family: 4 });
  });

  it("rejects when any returned DNS record is private or loopback", async () => {
    lookupMock.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    expect(
      await resolveAndValidatePublicIp("https://rebind.example.com")
    ).toBeNull();
  });

  it("pins socket lookup to the pre-validated IP without re-querying DNS", () => {
    const pinnedLookup = createPinnedLookup({
      address: "93.184.216.34",
      family: 4,
    });

    const singleCb = vi.fn();
    pinnedLookup("evil-rebind.example", {}, singleCb);
    expect(singleCb).toHaveBeenCalledWith(null, "93.184.216.34", 4);

    const allCb = vi.fn();
    pinnedLookup("evil-rebind.example", { all: true }, allCb);
    expect(allCb).toHaveBeenCalledWith(null, [
      { address: "93.184.216.34", family: 4 },
    ]);
    expect(lookupMock).not.toHaveBeenCalled();
  });
});
