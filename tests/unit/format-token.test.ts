import { yuga } from "@/index.js";
import moment from "moment";
import "moment/locale/fr.js";
import { describe, expect, it } from "vitest";

// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

/**
 * Adding tokens changes every template, so these tests have a file of their own.
 */
describe("yuga.$.formatToken", () => {
  const instance = yuga("2024-05-15T00:30:45");

  it("should format a token added after templates with it were used", () => {
    expect(instance.format("k:mm")).toBe("k:30");

    yuga.$.formatToken("k", ({ h }) => h || 24);

    expect(instance.format("k:mm")).toBe("24:30");
    expect(yuga("2024-05-15T13:00").format("k")).toBe(moment("2024-05-15T13:00").format("k"));
  });

  it("should prefer longer tokens that share a prefix", () => {
    yuga.$.formatToken("kk", ({ h }) => String(h || 24).padStart(2, "0"));

    expect(instance.format("kk k")).toBe(moment(instance.valueOf()).format("kk k"));
  });

  it("should keep bracketed text", () => {
    expect(instance.format("[k] k")).toBe("k 24");
  });

  it("should replace a token", () => {
    yuga.$.formatToken("kk", () => "replaced");

    expect(instance.format("kk")).toBe("replaced");
  });

  it("should pass the instance's locale", () => {
    yuga.$.formatToken("LANG", (_, locale) => locale.name);

    expect(instance.format("LANG")).toBe("en");
    expect(instance.locale("fr").format("LANG")).toBe("fr");
  });

  it("should stand for a template in each locale by formatting it", () => {
    const templates: Record<string, string> = { en: "MMMM D, YYYY", fr: "D MMMM YYYY" };

    yuga.$.formatToken("LL", (date, locale) => date.format(templates[locale.name] ?? "YYYY-MM-DD"));

    for (const name of ["en", "fr"]) {
      expect(instance.locale(name).format("LL [at] HH:mm")).toBe(
        moment(instance.valueOf()).locale(name).format("LL [at] HH:mm")
      );
    }
    expect(instance.locale("de").format("LL")).toBe("2024-05-15");
  });

  it("should still format invalid instances as Invalid Date", () => {
    expect(yuga(null).format("k LL")).toBe("Invalid Date");
  });

  it("should match names with regex characters as written", () => {
    for (const name of ["+", "(", "*", ".", "|", "\\", "$", "a?"]) {
      yuga.$.formatToken(name, () => `<${name}>`);

      expect(instance.format(name)).toBe(`<${name}>`);
    }

    // NOTE: `.` is a dot, not any character, and `a?` isn't an optional `a`.
    expect(instance.format("YYYY.MM-DD")).toBe("2024<.>05-15");
    expect(instance.format("a")).toBe("am");
    expect(instance.format("1+1 (x) [+]")).toBe("1<+>1 <(>x) +");
    expect(() => yuga.$.formatToken("k", ({ h }) => h || 24)).not.toThrow();
    expect(instance.format("k:mm")).toBe("24:30");

    // NOTE: The tests after this one read `YYYY-MM-DD` and `(`-free templates only.
    for (const name of ["+", "(", "*", ".", "|", "\\", "$", "a?"])
      yuga.$.formatToken(name, () => name);
  });

  it("should match text in brackets before tokens", () => {
    yuga.$.formatToken("[", () => "<");
    yuga.$.formatToken("]", () => ">");

    expect(instance.format("[k] k [")).toBe("k 24 <");
    expect(instance.format("] [[] [k")).toBe("> [ <24");

    // NOTE: Only a token named as the whole bracket replaces it.
    yuga.$.formatToken("[kk]", () => "whole");

    expect(instance.format("[k] [kk] [kkk]")).toBe("k whole kkk");
  });

  it("should ignore an empty name and keep the tokens as they were", () => {
    expect(yuga.$.formatToken("", () => "empty")).toBeUndefined();
    expect(yuga.$.formatToken(<never>1, () => "number")).toBeUndefined();
    expect(yuga.$.formatToken("kkkk", <never>1)).toBeUndefined();
    expect(instance.format("YYYY-MM-DD k")).toBe("2024-05-15 24");
    expect(() => yuga.$.formatToken("kkk", () => "three")).not.toThrow();
    expect(instance.format("kkk")).toBe("three");
  });

  it("should drop every template for a new token, however many were compiled", () => {
    // NOTE: More than the cache holds (1000), so the token is added to a cache filled twice over.
    for (let index = 0; index < 1500; index += 1)
      expect(instance.format(`[${index}] J`)).toBe(`${index} J`);

    yuga.$.formatToken("J", ({ D }) => `day ${D}`);

    for (let index = 0; index < 1500; index += 1)
      expect(instance.format(`[${index}] J`)).toBe(`${index} day 15`);

    // NOTE: And again once those filled it.
    yuga.$.formatToken("J", () => "replaced");

    for (let index = 1500; index--;)
      expect(instance.format(`[${index}] J`)).toBe(`${index} replaced`);
  });

  it("should return the formatter it replaced", () => {
    expect(yuga.$.formatToken("previous", () => "first")).toBeUndefined();

    const first = yuga.$.formatToken("previous", () => "second")!;

    expect(first(instance, yuga.en, <never>undefined)).toBe("first");
    expect(instance.format("[a] previous")).toBe("a second");
    // NOTE: A formatter can fall back to the one it replaced for the instances it leaves alone.
    const month = yuga.$.formatToken("MMMM", (that, locale, format) =>
      that.year() === 1999 ? "millennium" : month!(that, locale, format)
    );

    expect(instance.format("MMMM")).toBe("May");
    expect(yuga("1999-05-15").format("MMMM")).toBe("millennium");
  });

  it("should set the month names of a template with a day before the month apart", () => {
    const russian = yuga("2024-05-15").locale("ru");

    expect(russian.format("D MMMM")).toBe("15 мая");

    const inDate = yuga.$.formatToken("MMMM", () => "in a date", true);

    expect(inDate!(russian, yuga.locales["ru"]!, <never>undefined)).toBe("мая");
    expect(russian.format("D MMMM")).toBe("15 in a date");
    // NOTE: The standalone one is the locale's.
    expect(russian.format("MMMM")).toBe("май");
    expect(yuga.$.formatToken("MMM", () => "short", true)).toBeTypeOf("function");
    expect(russian.format("D MMM MMMM")).toBe("15 short in a date");
  });

  it("should work from an extension", () => {
    yuga.extend(() => yuga.$.formatToken("TEST", ({ y }) => `year ${y}`));

    expect(instance.format("TEST")).toBe("year 2024");
  });
});
