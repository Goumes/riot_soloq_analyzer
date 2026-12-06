import { arch, cpus, release, totalmem } from "node:os";
import { measureWindowsIdle } from "../web/scripts/windows-runtime-resources.mjs";

const [root, duration = "60", ...extra] = process.argv.slice(2);
const seconds = Number(duration);
if (extra.length || !/^\d+$/.test(root ?? "") || !Number.isInteger(seconds) || seconds < 1 || seconds > 300) {
  console.error("Uso: node scripts/measure-desktop-windows.mjs <PID-del-lanzador> [segundos, 1–300]");
  process.exitCode = 1;
} else {
  try {
    const sample = await measureWindowsIdle([Number(root)], { idleMs: seconds * 1000 });
    console.log(JSON.stringify({
      windows: release(),
      architecture: arch(),
      cpu: cpus()[0]?.model,
      memoryBytes: totalmem(),
      sample,
    }, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
