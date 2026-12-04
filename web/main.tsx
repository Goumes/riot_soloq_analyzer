import { createRoot } from "react-dom/client";
import { LabApp } from "./components/soloq/lab-app";
import "./app/globals.css";
import "./app/ux.css";
import "./app/coach-workspace.css";
import "./app/evolution-workspace.css";

createRoot(document.getElementById("root")!).render(<LabApp />);
