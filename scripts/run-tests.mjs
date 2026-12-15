import { register } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const loaderCode = `
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = ${JSON.stringify(rootDir)};

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const base = path.join(rootDir, "src", rel);
    for (const ext of ["", ".ts", ".tsx", "/index.ts"]) {
      const cand = base + ext;
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        return { url: pathToFileURL(cand).href, shortCircuit: true };
      }
    }
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`);

await import(pathToFileURL(path.join(rootDir, "src/tests/engine.test.ts")).href);
