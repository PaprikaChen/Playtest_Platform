import fs from "node:fs";
import path from "node:path";
import type { FullConfig } from "@playwright/test";

// `next dev` compiles each route on its first request and, every time it does, rewrites shared manifests
// (`.next-e2e/server/app-paths-manifest.json`, `pages-manifest.json`) in place. A request that lands while one is
// half-written gets Next's 500 "SyntaxError: Unexpected end of JSON input" (issue #63). A traced cold run showed
// routes compiling for the first time until minutes into the suite, and no manifest writes after the last one.
// So compile every route here, one request at a time, before any test runs. Not a retry: the tests then never
// share the server with a compile.

const APP_DIR = path.resolve(__dirname, "../src/app");

/** One URL per page/route file. Dynamic segments get a dummy value, so handlers just answer 404/405. */
export function warmupUrls(appDir = APP_DIR): string[] {
  const urls: string[] = [];
  const walk = (dir: string, segments: string[]) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const name = entry.name;
        if (name.startsWith("_")) continue; // private folders are not routes
        const seg = name.startsWith("(") ? null : name.startsWith("[...") || name.startsWith("[[...") ? "warmup/warmup" : name.startsWith("[") ? "warmup" : name;
        walk(path.join(dir, name), seg ? [...segments, seg] : segments);
      } else if (/^(page|route)\.(tsx?|jsx?)$/.test(entry.name)) {
        urls.push("/" + segments.join("/"));
      } else if (/^(favicon\.ico|(icon|apple-icon|opengraph-image|twitter-image)\.\w+|(robots|sitemap|manifest)\.\w+)$/.test(entry.name)) {
        // Metadata files are routes too; the browser asks for /favicon.ico on the first page.
        urls.push("/" + [...segments, entry.name.replace(/\.(tsx?|jsx?)$/, "")].join("/"));
      }
    }
  };
  walk(appDir, []);
  // An unknown path compiles the not-found and error pages, which also rewrite the manifests.
  urls.push("/__warmup-not-found");
  return urls.sort();
}

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("globalSetup: no baseURL");
  for (const url of warmupUrls()) {
    // Sequential on purpose: two compiles at once is the overlap this avoids. The status doesn't matter
    // (dummy ids give 404, POST-only handlers 405); the route is compiled once the response arrives.
    const res = await fetch(baseURL + url, { redirect: "manual" });
    await res.arrayBuffer();
  }
}
