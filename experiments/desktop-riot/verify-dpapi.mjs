import { join } from "node:path";
import { readRiotCredential } from "../../desktop/riot-credential.mjs";

const data = join(process.env.LOCALAPPDATA, "SoloQ Lab", "candidate");
const restored = await readRiotCredential(data);
if (restored !== process.env.SOLOQ_RIOT_TEST_KEY)
  throw new Error("La credencial de prueba recuperada no coincide.");
