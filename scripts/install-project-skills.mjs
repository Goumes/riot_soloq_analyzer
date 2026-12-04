import { copyFile, mkdir, readdir } from "node:fs/promises";

const source = new URL("../skills/", import.meta.url);
const target = new URL("../.agents/skills/", import.meta.url);

for (const entry of await readdir(source, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const skill = new URL(`${entry.name}/`, source);
  const destination = new URL(`${entry.name}/`, target);
  await mkdir(destination, { recursive: true });
  await copyFile(new URL("SKILL.md", skill), new URL("SKILL.md", destination));
  console.log(`Skill instalada para Codex: ${entry.name}`);
}
