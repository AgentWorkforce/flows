// These mirror ai-hist's types instead of importing them, so installing the
// authoring surface does not install ai-hist. tests/memory-types.test-d.ts
// fails when they drift from the pinned ai-hist version.
type HistorySource =
  | "claude" | "codex" | "cursor" | "grok" | "opencode" | "muse" | "devin"
  | "pi" | "hermes" | "omp" | "antigravity" | "copilot" | "qwen-code" | "kimi"
  | "cline" | "codebuddy" | "cortex" | "deepagents" | "droid" | "goose"
  | "junie" | "kilo" | "mistral-vibe" | "qoder" | "vtcode" | "grok-bot"
  | "openclaw" | "capy" | "claude-cowork" | "aside";

/**
 * One history row from `recall`. A learned finding that is not in the
 * ai-hist database uses `source: "trajectory"` and a negative `id`.
 */
export interface HistoryEntry {
  id: number;
  source: HistorySource | "trajectory";
  sessionId: string | null;
  project: string | null;
  prompt: string;
  timestampMs: number;
  locations: Array<"local" | "remote">;
}

/** One decision inside a learned trajectory. */
export interface TrajectoryDecision {
  question: string;
  chosen: string;
  reasoning: string;
  alternatives: string[];
}

/**
 * A decision record `why` reads from this flow's learned files.
 * ai-hist 0.63 no longer exports this type or stores trajectories.
 */
export interface TrajectoryEntry {
  id: string;
  version: number;
  personaId: string | null;
  projectId: string;
  task: { title: string | null; description: string | null };
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  decisions: TrajectoryDecision[];
  retrospective: {
    summary: string | null;
    approach: string | null;
    learnings: string[];
    confidence: string | null;
  };
  searchText: string;
  path: string;
  updatedMs: number;
  timestampMs: number;
}

/** Reads cannot widen the current flow's script scope or choose another database. */
export type MemoryRecallOptions = {
  scope?: "local" | "remote" | "all";
  source?: HistorySource;
  tag?: string;
  /**
   * Only rows strictly older than this timestamp.
   *
   * @deprecated Rows sharing the boundary timestamp are skipped. Page with
   * `after`, and bound a window with `sinceMs` / `untilMs`.
   */
  beforeMs?: number;
  /** Inclusive lower bound on `timestampMs`. */
  sinceMs?: number;
  /** Inclusive upper bound on `timestampMs`; must not be before `sinceMs`. */
  untilMs?: number;
  /** Continue strictly after this row in newest-first order. */
  after?: { timestampMs: number; id: number; matchSource?: "history" | "session_event" };
  limit?: number;
  /** Pass the query to SQLite FTS5 verbatim instead of matching quoted literal words. */
  rawFts?: boolean;
  /** `all` (default), `user`, `assistant`, or `prompt` rows only. */
  role?: "all" | "user" | "assistant" | "prompt";
  /** Restrict to one session id. */
  sessionId?: string;
  /** Restrict to these kinds (`history`, `text`, `thinking`, `tool_use`, `tool_result`). */
  kinds?: string[];
  /** Restrict to one origin. */
  origin?: "human" | "peer" | "system" | "synthetic" | "unknown";
  /**
   * Snippet window in codepoints, 40..2000 (default 320). When set, a row whose
   * text is longer returns the matching snippet in `prompt`. Learned findings
   * are always returned in full.
   */
  maxContentChars?: number;
  /**
   * Approximate budget in serialized JSON characters across the ai-hist
   * matches, 500..200000. A row whose full text does not fit returns the
   * matching snippet in `prompt`, and the first row is returned even when its
   * metadata alone exceeds the budget. Learned findings are always returned in
   * full and do not count toward it.
   */
  maxTotalContentChars?: number;
};

export interface MemoryFinding {
  question: string;
  chosen: string;
  reasoning: string;
  alternatives?: string[];
}

export interface MemoryHelper {
  /** Local script memory read; does not journal a step. */
  recall(query: string, options?: MemoryRecallOptions): Promise<HistoryEntry[]>;
  /** Newest learned decision for this script scope, or an empty array. No journal step. */
  why(task: string): Promise<TrajectoryEntry[]>;
  /** Journals the finding on the durable root run, then persists it to this flow's script memory; later runs see it via recall/why. Idempotent per finding. Must be awaited. */
  learn(finding: MemoryFinding): Promise<void>;
}
