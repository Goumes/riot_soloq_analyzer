import { withElectronPreview } from "../desktop-preview/electron-preview.mjs";
import { withNativeRankPreview } from "../desktop-preview/native-rank-preview.ts";
import {
  dashboardViewport,
  runDashboardBenchmark,
  withChromiumDashboard,
} from "../../experiments/desktop-dashboard/benchmark.mjs";

const viewport = { ...dashboardViewport, scale: 1 };

const candidates = {
  chromium: withChromiumDashboard,
};
const health = (url) => new URL("api/health", url).href;

const tauriExecutable = process.env.SOLOQ_RANK_PREVIEW_EXE;
const electronExecutable = process.env.SOLOQ_RANK_ELECTRON_EXE;
if (tauriExecutable) {
  candidates.tauri = (url, visit) =>
    withNativeRankPreview(
      tauriExecutable,
      (page, _launchedAt, version) => visit(page, version),
      health(url),
    );
}
if (electronExecutable) {
  candidates.electron = (url, visit) =>
    withElectronPreview(
      electronExecutable,
      viewport,
      (page, _launchedAt, version) => visit(page, version),
      health(url),
    );
}

const report = await runDashboardBenchmark({ candidates });
console.log(JSON.stringify(report, null, 2));
