// Bundle to plain JS. Bundling (instead of plain tsc) inlines @jt/shared, which
// ships as TS source, so the prod image needs no workspace packages at all.
import { build } from "esbuild";

await build({
  entryPoints: ["src/server.ts", "src/db/migrate.ts", "src/db/seed-demo.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  external: ["pg-native"], // optional native driver pg tries to require
  // ESM bundles of CJS deps (express, pg) need a real `require`
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
