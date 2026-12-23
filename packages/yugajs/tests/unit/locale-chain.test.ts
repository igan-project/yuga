import cldr from "cldr-core/supplemental/parentLocales.json" with { type: "json" };
import { chainOf } from "@/shared/locale-chain.js";
import { describe, expect, it } from "vitest";

// NOTE: CLDR's locale `parentLocales`, the ones that aren't a truncation, as `parent: children`.
const parents = Object.entries(cldr.supplemental.parentLocales.parentLocale).filter(
  ([, parent]) => parent !== "und" && parent !== "fr-HT"
);

describe("chainOf", () => {
  it("should truncate a tag to its language, with the likely script and region", () => {
    expect(chainOf("fr-CA")).toEqual(["fr-CA", "fr-Latn-CA", "fr-Latn", "fr"]);
    expect(chainOf("de")).toEqual(["de-Latn-DE", "de-Latn", "de"]);
    expect(chainOf("zh-TW")).toEqual(["zh-TW", "zh-Hant-TW", "zh-Hant"]);
    expect(chainOf("sr-Latn")).toEqual(["sr-Latn-RS", "sr-Latn"]);
  });

  it("should continue with the chain of CLDR's parent locale, not the language's", () => {
    expect(chainOf("en-KE")).toEqual([
      "en-KE",
      "en-Latn-KE",
      "en-001",
      "en-Latn-001",
      "en-Latn",
      "en",
    ]);
    expect(chainOf("en-DE")).toContain("en-150");
    expect(chainOf("en-DE").indexOf("en-150")).toBeLessThan(chainOf("en-DE").indexOf("en-001"));
    expect(chainOf("es-GT")).toContain("es-419");
    expect(chainOf("pt-AO")).toContain("pt-PT");
    expect(chainOf("zh-Hant-MO")).toContain("zh-HK");
    expect(chainOf("hi-Latn")).toContain("en-IN");
    expect(chainOf("nb")).toContain("no");
    expect(chainOf("nn")).toContain("no");
  });

  it.each(parents)("should have %s's parent %s in its chain", (child, parent) => {
    expect(chainOf(child)).toContain(parent);
  });

  it("should not follow a parent for a language alone, or a script that isn't its own", () => {
    expect(chainOf("en")).not.toContain("en-001");
    expect(chainOf("es")).not.toContain("es-419");
    expect(chainOf("az-Cyrl")).not.toContain("az");
    expect(chainOf("pa-Arab")).not.toContain("pa");
  });

  it("should ignore an extension and the private use part of a tag", () => {
    expect(chainOf("en-x-gb")).toEqual(chainOf("en"));
    expect(chainOf("en-KE-u-ca-gregory")).toEqual(chainOf("en-KE"));
  });

  it("should throw for a tag that isn't one", () => {
    expect(() => chainOf("en_US")).toThrow(RangeError);
  });
});
