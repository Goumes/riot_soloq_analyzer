import { readFileSync, writeFileSync } from "node:fs";
const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version || ""))
  throw new Error("Versión no válida.");
for (const file of ["desktop/app/package.json"]) {
  const value = JSON.parse(readFileSync(file, "utf8"));
  value.version = version;
  writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}
