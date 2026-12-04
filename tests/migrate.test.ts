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
});
