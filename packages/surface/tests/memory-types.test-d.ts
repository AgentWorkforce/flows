import type { HistoryEntry as UpstreamEntry, SearchOptions } from "ai-hist";
import type { HistoryEntry, MemoryRecallOptions } from "../src/index.js";

// The surface declares these types itself so that ai-hist stays a development
// dependency. Any difference from the pinned ai-hist version fails to compile.
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Flat<T> = { [K in keyof T]: T[K] };

const recallOptions: Equal<
  Flat<MemoryRecallOptions>,
  Flat<Omit<SearchOptions, "project" | "dbPath">>
> = true;
const historyEntry: Equal<
  Flat<HistoryEntry>,
  Flat<Omit<UpstreamEntry, "source"> & { source: UpstreamEntry["source"] | "trajectory" }>
> = true;
void recallOptions;
void historyEntry;
