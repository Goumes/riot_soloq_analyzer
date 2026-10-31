import { readFileSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function hasProductChanges(previous, messages) {
  return (
    !previous ||
    messages.some((message) => {
      const title = message.trim().split("\n")[0];
      return title && !/^(?:docs|test|style|ci)(?:\([^)]*\))?:/.test(title);
    })
  );
}

export function nextVersion(previous, baseline, messages, requested = "auto") {
  if (!previous) return baseline;
  if (!/^\d+\.\d+\.\d+$/.test(previous))
    throw new Error("Versión publicada no válida.");
  const breaking = messages.some(
    (message) =>
      /^[^\n]*!:/m.test(message) || /^BREAKING[ -]CHANGE:/m.test(message),
  );
  const kind =
    requested !== "auto"
      ? requested
      : breaking
        ? "major"
        : messages.some((message) => /^feat(?:\([^)]*\))?:/m.test(message))
          ? "minor"
          : "patch";
  if (!["major", "minor", "patch"].includes(kind))
    throw new Error("Incremento de versión no válido.");
  let [major, minor, patch] = previous.split(".").map(Number);
  if (kind === "major") {
    major++;
    minor = 0;
    patch = 0;
  }
  if (kind === "minor") {
    minor++;
    patch = 0;
  }
  if (kind === "patch") patch++;
  return [major, minor, patch].join(".");
}
async function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || ""))
    throw new Error("Repositorio no válido.");
  const response = await fetch(
    `https://api.github.com/repos/${repository}/releases?per_page=100`,
    {
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
    },
  );
  if (!response.ok)
    throw new Error("No se han podido consultar las releases existentes.");
  const releases = (await response.json()).filter(
    (release) =>
      !release.draft &&
      !release.prerelease &&
      /^v\d+\.\d+\.\d+$/.test(release.tag_name),
  );
  const latest = releases.sort((a, b) => {
    const left = a.tag_name.slice(1).split(".").map(Number),
      right = b.tag_name.slice(1).split(".").map(Number);
    return right[0] - left[0] || right[1] - left[1] || right[2] - left[2];
  })[0];
  const range = latest ? [`${latest.tag_name}..HEAD`] : [];
  const messages = execFileSync("git", ["log", ...range, "--format=%B%x00"], {
    encoding: "utf8",
  }).split("\0");
  const baseline = JSON.parse(readFileSync("package.json", "utf8")).version;
  if (
    process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" &&
    !hasProductChanges(latest?.tag_name, messages)
  ) {
    appendFileSync(process.env.GITHUB_OUTPUT, "release=false\n");
    console.log(
      "Sin cambios del producto desde la última release; no se publica otro instalador.",
    );
    return;
  }
  const version = nextVersion(
    latest?.tag_name.slice(1),
    baseline,
    messages,
    process.env.RELEASE_BUMP || "auto",
  );
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `release=true\nversion=${version}\ntag=v${version}\n`,
  );
  console.log(`Preparando SoloQ Lab v${version}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
