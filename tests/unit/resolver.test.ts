import { describe, expect, it } from "vitest";
import {
  resolveAssetById,
  resolveAssetStrict,
  searchAssets,
} from "@/src/modules/assets/resolver";
import { AppError } from "@/src/shared/errors";

describe("asset identity resolver (CMC ID disambiguation)", () => {
  it("resolves unambiguous ticker BTC to CMC ID 1", async () => {
    const { asset } = await resolveAssetStrict("BTC");
    expect(asset.cmcId).toBe(1);
    expect(asset.symbol).toBe("BTC");
    expect(asset.name).toBe("Bitcoin");
  });

  it("flags duplicate ticker symbols as ambiguous and refuses silent guess in strict mode", async () => {
    const search = await searchAssets("SUI");
    expect(search.ambiguous).toBe(true);
    expect(search.exactSymbolMatches).toBeGreaterThan(1);
    expect(search.candidates.length).toBeGreaterThan(1);

    await expect(resolveAssetStrict("SUI")).rejects.toMatchObject({
      code: "ASSET_AMBIGUOUS",
    });
  });

  it("resolves directly by numeric CMC ID without ambiguity", async () => {
    const { asset } = await resolveAssetById(20947);
    expect(asset.cmcId).toBe(20947);
    expect(asset.symbol).toBe("SUI");
  });

  it("throws ASSET_NOT_FOUND for unknown asset queries", async () => {
    await expect(
      resolveAssetStrict("NONEXISTENT_TOKEN_XYZ_999")
    ).rejects.toBeInstanceOf(AppError);
    await expect(
      resolveAssetStrict("NONEXISTENT_TOKEN_XYZ_999")
    ).rejects.toMatchObject({
      code: "ASSET_NOT_FOUND",
    });
  });
});
