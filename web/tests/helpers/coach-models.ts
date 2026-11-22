import type { CoachModel } from "../../lib/domain/chat.ts";

export const TEST_MODEL = "catalog-free-fast";
export const TEST_EFFORT = "low";
export const TEST_ADVANCED_MODEL = "catalog-advanced";
export const TEST_MODELS: CoachModel[] = [
  {
    model: TEST_ADVANCED_MODEL,
    display_name: "Modelo avanzado",
    default_effort: "medium",
    efforts: ["medium", "high", "xhigh"],
    is_default: false,
  },
  {
    model: TEST_MODEL,
    display_name: "Modelo ligero",
    default_effort: TEST_EFFORT,
    efforts: [TEST_EFFORT],
    is_default: true,
  },
];
