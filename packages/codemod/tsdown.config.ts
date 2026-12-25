import { defineConfig } from "tsdown";

// NOTE: What npm gets. Node.js doesn't strip types in `node_modules`, so the package ships JavaScript.
// `transform` is an entry of its own, jscodeshift loads it by its path.
export default defineConfig({
  entry: ["src/cli.ts", "src/transform.ts"],
  platform: "node",
  fixedExtension: false,
});
