import { authorizedDevice } from "./devices.ts";
import { createRiotSyncService } from "./service.ts";
import { RiotSyncCoordinator } from "./coordinator.ts";

export { RiotSyncCoordinator };

interface Env {
  RIOT_SYNC_STATE: DurableObjectNamespace<RiotSyncCoordinator>;
  RIOT_API_KEY?: string;
  RIOT_SYNC_MEMBERS?: string;
}

export default {
  fetch(request: Request, env: Env) {
    return createRiotSyncService({
      authenticate: token => authorizedDevice(token, env.RIOT_SYNC_MEMBERS),
      stateFor: (region) => env.RIOT_SYNC_STATE.getByName(region),
      key: () => env.RIOT_API_KEY,
    })(request);
  },
} satisfies ExportedHandler<Env>;
