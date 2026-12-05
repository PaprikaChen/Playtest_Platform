import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "@/lib/db";

describe("migrate", () => {
  it("marks AI wording on cards from before 'on request' as already opened", () => {
    const conn = new DatabaseSync(":memory:");
    // recall_prompts as it was before also_json / summary_revealed existed.
    conn.exec(`CREATE TABLE sessions (id TEXT PRIMARY KEY, language TEXT);
      CREATE TABLE recall_prompts (id TEXT PRIMARY KEY, summary TEXT NOT NULL DEFAULT '', inserted_as TEXT);
      INSERT INTO recall_prompts (id, summary, inserted_as) VALUES ('with', 'I found it hard.', 'summary'), ('without', '', NULL);`);
    migrate(conn);
    const rows = conn.prepare("SELECT id, summary_revealed, also_json FROM recall_prompts ORDER BY id").all();
    expect(rows.map((r) => ({ ...r }))).toEqual([
      { id: "with", summary_revealed: 1, also_json: "[]" },
      { id: "without", summary_revealed: 0, also_json: "[]" },
    ]);
    // Running again must not reset cards opened since.
    conn.exec("UPDATE recall_prompts SET summary_revealed=0 WHERE id='with'");
    migrate(conn);
    expect((conn.prepare("SELECT summary_revealed FROM recall_prompts WHERE id='with'").get() as { summary_revealed: number }).summary_revealed).toBe(0);
  });

  it("adds other_groups_json as NULL, so older sessions keep the length rule (#48)", () => {
    const conn = new DatabaseSync(":memory:");
    conn.exec(`CREATE TABLE sessions (id TEXT PRIMARY KEY, language TEXT); INSERT INTO sessions (id) VALUES ('old');
      CREATE TABLE recall_prompts (id TEXT PRIMARY KEY, summary TEXT NOT NULL DEFAULT '', inserted_as TEXT);`);
    migrate(conn);
    expect((conn.prepare("SELECT other_groups_json FROM sessions WHERE id='old'").get() as { other_groups_json: unknown }).other_groups_json).toBeNull();
    // Stage timings (#45): old sessions have none, so they are never speed samples.
    expect({ ...(conn.prepare("SELECT transcript_started_at, transcript_ms, prompts_started_at, prompts_ms FROM sessions WHERE id='old'").get() as object) })
      .toEqual({ transcript_started_at: null, transcript_ms: null, prompts_started_at: null, prompts_ms: null });
  });
});
