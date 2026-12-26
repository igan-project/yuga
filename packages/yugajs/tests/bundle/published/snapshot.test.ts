import { afterAll, describe, expect, it } from "vitest";
import { typesSnapshot } from "../../../scripts/types-snapshot.ts";
import { read } from "../helpers.js";
import { installApp } from "./app.js";

const app = installApp();

afterAll(app.remove);

describe("The snapshot of the public types", () => {
  it("should be current: run `pnpm --filter yugajs types:snapshot` after `pnpm build`", () => {
    expect(typesSnapshot(app.installed)).toBe(read("types-snapshot.txt"));
  });
});
