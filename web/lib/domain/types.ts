import type { Agreement } from "./training-agreement.ts";
import type { Outcome } from "./training-outcomes.ts";
import type {
  TrainingReviewDefinition,
  CoachAssessment,
} from "./training-review.ts";
export type JsonRecord = Record<string, unknown>;
export interface Player {
  riot_id: string;
  puuid: string;
  platform: string;
  regional_routing: string;
  game_name?: string;
  tag_line?: string;
  previous_puuids?: string[];
}
export interface SampleState {
  snapshot_id: string;
  timestamp_seconds: number;
  player: {
    cs: number | null;
    total_gold: number | null;
    current_gold: number | null;
    xp: number | null;
    damage_to_champions?: number | null;
    x?: number;
    y?: number;
  } | null;
  lane_opponent?: SampleState["player"];
  deltas_vs_lane_opponent: {
    gold: number | null;
    cs: number | null;
    xp: number | null;
    level?: number | null;
  } | null;
  team_state: {
    gold_diff: number | null;
    ally_gold?: number | null;
    enemy_gold?: number | null;
    [key: string]: unknown;
  };
}
export interface SampleRef {
  snapshot_id: string;
  offset_seconds: number;
  sample_quality?: string;
}
export interface TimelineEvent {
  event_id: string;
  type: string;
  timestamp_seconds: number;
  killer_champion?: string;
  victim_champion?: string;
  killer_participant_id?: number;
  victim_participant_id?: number;
  killer_team_id?: number;
  victim_team_id?: number;
  assisting_participant_ids?: number[];
  monster_type?: string;
  building_type?: string;
  relation?: string;
  item_id?: number;
  participant_id?: number;
  position?: { x: number; y: number };
  [key: string]: unknown;
}
export interface Death extends TimelineEvent {
  state_before?: SampleRef | null;
  state_after?: SampleRef | null;
  enemy_kill_contributor_count?: number;
  seconds_since_previous_death?: number | null;
  short_death_interval_under_120s?: boolean;
  review_window_seconds?: number[];
  position_context?: JsonRecord;
}
export interface ReviewSequence {
  sequence_id: string;
  anchor_type: string;
  start_seconds: number;
  end_seconds: number;
  category: string;
  anchor_event_ids: string[];
  followup_event_ids: string[];
  player_death_event_ids: string[];
  player_takedown_event_ids: string[];
  window_complete: boolean;
  observed_window_seconds: number;
  review_window_seconds: number[];
  state_before?: SampleRef | null;
  state_at_window_end?: SampleRef | null;
  sampled_resource_changes?: JsonRecord;
  [key: string]: unknown;
}
export interface MatchTimeline {
  data_quality: { valid_for_event_metrics: boolean; [key: string]: unknown };
  derived: {
    deaths_before_or_at_14?: number;
    deaths_after_14?: number;
    deaths_at_or_after_20?: number;
    short_death_intervals_under_120s?: number;
    [key: string]: unknown;
  };
  snapshots: SampleState[];
  events: TimelineEvent[];
  player_deaths: Death[];
  review_sequences: ReviewSequence[];
  checkpoints: Record<
    string,
    { target_seconds: number; status: string; sample: SampleRef | null }
  >;
  phase_metrics?: JsonRecord[];
  [key: string]: unknown;
}
export interface MatchSummary {
  evidence_version?: string | null;
  match_id: string;
  game_start_timestamp: number;
  champion: string;
  champion_id?: number;
  profile_icon_id?: number | null;
  role: string;
  patch: string;
  side: string;
  win: boolean;
  game_duration_seconds: number;
  game_duration_minutes: number;
  kills: number;
  deaths: number;
  assists: number;
  cs: number | null;
  cs_per_min: number | null;
  damage_per_min: number | null;
  gold: number | null;
  turret_damage: number | null;
  kill_participation_percent: number | null;
  team_id: number;
  participant_id: number;
  items: number[];
  summoner_spells?:
    { spell1?: number | null; spell2?: number | null } | (number | null)[];
  keystone_id?: number | null;
  data_quality: {
    eligible_for_coaching: boolean;
    exclusion_reasons: string[];
    [key: string]: unknown;
  };
  bot_lane?: Record<string, { champion: string } | null>;
  lane_opponent?: { champion: string; [key: string]: unknown } | null;
  deltas_vs_lane_opponent?: Record<string, number | null> | null;
  timeline_available: boolean;
  timeline_valid_for_events?: boolean;
  metrics: Record<string, number | null>;
  checkpoint_deltas: Record<
    string,
    {
      gold: number | null;
      cs: number | null;
      xp: number | null;
      offset_seconds: number | null;
      status: string;
    }
  >;
  review_status?: string;
  note_count?: number;
  [key: string]: unknown;
}
export interface MatchDetail extends MatchSummary {
  timeline: MatchTimeline | null;
  [key: string]: unknown;
}
export interface Goal {
  agreement?: Agreement;
  personal_history?: import("./personal-records.ts").PersonalHistory;
  outcome?: Outcome;
  evolution_definition?: TrainingReviewDefinition;
  evolution_basis?: string;
  coach_assessment?: CoachAssessment;
  id: string;
  status: "active" | "completed" | "paused" | "retired";
  focus: string;
  exercise?: string;
  champion?: string;
  role?: string;
  after_game_start_timestamp?: number | null;
  review_after_games?: number | null;
  monitor_metrics?: string[];
  skill?: string;
  success_criterion?: string;
  [key: string]: unknown;
}
export interface CoachingContext {
  schema_version: number;
  player: { riot_id: string; platform: string };
  player_profile: {
    target_rank?: string;
    main_role?: string;
    primary_champion?: string;
    champion_pool?: string[];
    [key: string]: unknown;
  };
  active_goals: Goal[];
  hypotheses: JsonRecord[];
  coaching_history: JsonRecord[];
  player_feedback: JsonRecord[];
  [key: string]: unknown;
}
export interface Annotation {
  practice?: import("./personal-records.ts").Practice;
  id: string;
  match_id: string;
  event_id: string | null;
  goal_id: string | null;
  timestamp_seconds: number | null;
  kind: "reflection" | "positive" | "question" | "review";
  body: string;
  decision?: string;
  alternative?: string;
  exercise_applied: boolean | null;
  vod_url: string | null;
  vod_offset_seconds: number;
  created_at: string;
  updated_at: string;
}
export interface CoachSession {
  id: string;
  title: string;
  body: string;
  match_ids: string[];
  goal_ids: string[];
  created_at: string;
  proposals?: JsonRecord[];
}
export interface RefreshCoverage {
  scanned: number;
  boundary_found: boolean;
  exhausted: boolean;
  limit_reached: boolean;
  max_matches: number;
  results?: {
    saved: number;
    with_valid_timeline: number;
    unavailable: number;
    discarded: number;
  };
}
export const refreshActions = [
  "link",
  "open",
  "signal",
  "update",
  "continue",
  "older",
  "repair",
] as const;
export type RefreshAction = (typeof refreshActions)[number];
export interface HistorySummary {
  pending: number;
  gaps: number;
  confirmed?: string;
  end?: "exhausted" | "limit";
}
export interface RefreshJob {
  action?: RefreshAction;
  profile_id?: string;
  added_ids?: string[];
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  total: number;
  processed: number;
  added: number;
  skipped: number;
  errors: { match_id?: string; message: string }[];
  remaining: number;
  created_at: string;
  updated_at: string;
  retry_after_seconds?: number;
  message?: string;
  coverage?: RefreshCoverage;
}
export interface AppBootstrap {
  personal_training?: import("./personal-progress.ts").PersonalReport[];
  workspace: import("./workspace.ts").Workspace;
  profiles: import("./profiles.ts").TrainingProfile[];
  active_profile_id: string;
  player: Player | null;
  context: CoachingContext | null;
  matches: MatchSummary[];
  annotations: Annotation[];
  sessions: CoachSession[];
  rank_history: JsonRecord[];
  static_data: Record<string, JsonRecord>;
  settings: {
    riot_key_configured: boolean;
    riot_group_sync?: boolean;
    hosted?: boolean;
    replay_check?: boolean;
    replay_control?: boolean;
    segmented_backup?: boolean;
  };
  history?: HistorySummary;
  active_refresh: RefreshJob | null;
  updated_at: string | null;
}
export interface CohortStats {
  n: number;
  wins: number;
  winrate: number | null;
  metrics: Record<
    string,
    {
      n: number;
      mean: number | null;
      median: number | null;
      p25: number | null;
      p75: number | null;
    }
  >;
  death_rates: { post14: number | null; post20: number | null };
  match_ids: string[];
}
