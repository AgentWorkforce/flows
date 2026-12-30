import type { HistoryEntry as UpstreamEntry, SearchOptions } from "ai-hist";
import type { HistoryEntry, MemoryRecallOptions } from "../src/index.js";

// The surface declares these types itself so that ai-hist stays a development
// dependency. Any difference from the pinned ai-hist version fails to compile,
// except the fields named here: recall does not return `eventUid`, and it has
// no separate snippet field for `snippetOnly` to leave the text in.
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Flat<T> = { [K in keyof T]: T[K] };

const recallOptions: Equal<
  Flat<MemoryRecallOptions>,
  Flat<Omit<SearchOptions, "project" | "dbPath" | "snippetOnly">>
> = true;
const historyEntry: Equal<
  Flat<HistoryEntry>,
  Flat<Omit<UpstreamEntry, "source" | "eventUid"> & { source: UpstreamEntry["source"] | "trajectory" }>
> = true;
void recallOptions;
void historyEntry;
