import { createRoot } from "react-dom/client";
import { RankTrajectoryView } from "@/components/soloq/rank-trajectory-view";
import { demoAt, demoProfile } from "./profile";
import "@/app/globals.css";
import "@/app/evolution-workspace.css";
import "./preview.css";

createRoot(document.getElementById("root")!).render(
  <main className="desktop-preview">
    <header>
      <img src="/favicon.svg" alt="" width="44" height="44" />
      <div>
        <h1>SoloQ Lab</h1>
        <p>{demoProfile.label} · Partidas y observaciones sintéticas</p>
      </div>
    </header>
    <RankTrajectoryView
      history={demoProfile.history}
      matches={demoProfile.matches}
      demoAt={demoAt}
    />
  </main>,
);

const measurementDeadline = performance.now() + 10_000;
function markRankPreviewReady() {
  const points = document.querySelectorAll(".rank-point-demo");
  const gap = document.querySelector(
    ".rank-coverage-band .recharts-reference-area-rect",
  );
  if (points.length === 4 && gap?.getBoundingClientRect().width) {
    requestAnimationFrame(() => performance.mark("rank-preview-ready"));
  } else if (performance.now() < measurementDeadline) {
    requestAnimationFrame(markRankPreviewReady);
  }
}
requestAnimationFrame(markRankPreviewReady);
