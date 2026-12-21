import { conversions } from "@/addons/conversions/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { augment } from "@/addons/augment/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { format } from "@/addons/format/index.js";
import { get } from "@/addons/get/index.js";
import { locales } from "@/addons/locales/index.js";
import { setters } from "@/addons/setters/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import * as module from "@/index.js";
import { yuga } from "@/index.js";
import { describe, expect, it } from "vitest";
import { describeSanity } from "../shared/sanity.js";

describe("Sanity", () => {
  it("Should be an yuga", () => expect(yuga.isYuga(yuga())).toBeTruthy());
});

describeSanity(module, [
  augment,
  bounds,
  conversions,
  diff,
  format,
  get,
  locales,
  setters,
  weeks,
  zoneNames,
]);
