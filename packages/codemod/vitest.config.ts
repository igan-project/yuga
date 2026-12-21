import { defineConfig } from "vitest/config";

// NOTE: The end-to-end test runs the output against the library's built bundle (`packages/yugajs/dist`),
// so `pnpm build` comes first (see `turbo.json`). The same time zone as the library's tests.
export default defineConfig({
  test: {
    name: "codemod",
    include: ["test/**/*.test.ts"],
    env: { TZ: process.env["YUGA_TZ"] || "America/New_York" },
    // NOTE: The CLI tests run the codemod as a child process over a folder of files, which takes
    // over 5 s on a loaded CI machine.
    testTimeout: 20_000,
  },
});
