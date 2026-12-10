import { defineConfig } from "tsup";
import pkg from "./package.json";

export default defineConfig([
  {
    entry: ["src/index.tsx"],
    format: ["cjs", "esm"],
    dts: true,
    clean: true,
    sourcemap: true,
    external: ["react", "react-dom", "react/jsx-runtime"],
    define: { __STAWI_IDENTITY_VERSION__: JSON.stringify(pkg.version) },
  },
  {
    entry: { "identity.iife": "src/bootstrap.ts" },
    format: ["iife"],
    globalName: "StawiIdentity",
    // tsup names IIFE output `*.global.js` by default; the published CDN
    // path (and the README) use the plain `identity.iife.js`.
    outExtension: () => ({ js: ".js" }),
    noExternal: [/.*/],
    minify: true,
    sourcemap: false,
    define: {
      __STAWI_IDENTITY_VERSION__: JSON.stringify(pkg.version),
      // React reads this at load; a browser has no `process`, so the bundled
      // copy must be the production build with the check compiled away.
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
  },
]);
