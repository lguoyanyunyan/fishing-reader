import { cpSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve("dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(resolve("index.html"), resolve(dist, "index.html"));
cpSync(resolve("src"), resolve(dist, "src"), { recursive: true });

console.log("Built static prototype into dist/");
