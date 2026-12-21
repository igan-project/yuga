import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import * as module from "@/index.js";
import { yuga } from "@/index.js";
import { describe, expect, it } from "vitest";
import { describeSanity } from "../shared/sanity.js";

describe("Sanity", () => {
  it("Should be an yuga", () => expect(yuga.isYuga(yuga())).toBeTruthy());
});

describeSanity(module, [bounds, diff, format, locales, zoneNames]);
