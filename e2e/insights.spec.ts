import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const ZIP = path.resolve(__dirname, "../samples/lantern-hop.zip");
const SHOTS = path.resolve(__dirname, "../docs/screenshots");

async function newGame(page: Page, name: string) {
  await page.goto("/projects");
  await page.getByLabel("Game name").fill(name);
  await page.getByRole("button", { name: "Create game" }).click();
  await page.waitForURL(/\/projects\//);
}

async function setUpInvite(page: Page) {
  await page.locator('input[type="file"]').setInputFiles(ZIP);
  await expect(page.getByText(/Published “Build 1”/)).toBeVisible();
  await page.getByRole("link", { name: /^Questions/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Saved as version 1/)).toBeVisible();
  await page.getByRole("link", { name: /^Share & builds/ }).click();
  await page.getByRole("button", { name: "Create link" }).click();
  const open = page.getByRole("link", { name: "Open" }).first();
  await expect(open).toBeVisible();
  return (await open.getAttribute("href"))!.replace("/t/", "");
}

/** A tester session with typed comments, through the tester API (the recorder flow is covered by playtest.spec). */
async function play(page: Page, token: string, name: string, comments: [string, number][]) {
  const res = await page.request.post("/api/sessions", { data: { token, consent: true, testerName: name, captureMode: "comments-only" } });
  expect(res.status()).toBe(201);
  const { session } = await res.json();
  const items = comments.map(([text, ms]) => ({ source: "typed", text, start_ms: ms }));
  expect((await page.request.post(`/api/sessions/${session.id}/comments`, { headers: { "x-invite-token": token }, data: { items } })).ok()).toBe(true);
  return session.id as string;
}

const overflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("insights: empty states before any comments", async ({ page }) => {
  await newGame(page, "Insights Empty");
  await page.goto(`${page.url().split("?")[0]}?tab=insights`);
  await expect(page.getByText("Upload a build and share it first.")).toBeVisible();
  await page.getByRole("link", { name: "Go to Share & builds" }).click();
  await setUpInvite(page);
  await page.goto(`${page.url().split("?")[0]}?tab=insights`);
  await expect(page.getByText("No comments on this build yet")).toBeVisible();
});

test("insights: topics across testers, verbatim quotes, decisions that persist through a regroup", async ({ page }) => {
  await newGame(page, "Lantern Hop Insights");
  const token = await setUpInvite(page);
  await play(page, token, "Mina", [["this jump is way too hard, I keep dying", 12_000], ["where am I supposed to go after the first platform", 40_000], ["the music is lovely", 70_000]]);
  await play(page, token, "Riley", [["the second jump is really hard", 15_000], ["I didn't know where the door was", 50_000]]);
  await play(page, token, "Sam", [["too hard for me", 20_000], ["the lantern keeps flickering", 30_000]]);
  await play(page, token, "王小明 with a very long nickname that keeps on going SuperLongWordWithoutSpaces", [["跳跃太难了", 8_000], ["the lantern is pretty", 25_000]]);

  const insights = `${page.url().split("?")[0]}?tab=insights`;
  await page.goto(insights);
  // First visit groups on its own (keyword fallback: E2E pins the fixture provider).
  await expect(page.getByText(/Grouped by keywords/)).toBeVisible({ timeout: 30_000 });
  const top = page.getByRole("region", { name: "Most mentioned" });
  const cards = top.getByRole("listitem");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0).getByRole("heading")).toHaveText("Difficulty");
  await expect(cards.nth(0)).toContainText("3 of 4 testers, 3 comments");
  await expect(cards.nth(2).getByRole("heading")).toHaveText("Mentions of “lantern”");
  // A long tester name must not stretch a card past its column.
  for (const i of [0, 1, 2]) expect(await cards.nth(i).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  // The deck shuffles to the next tester on its own…
  await expect(cards.nth(0).getByText("2 of 3")).toBeVisible({ timeout: 10_000 });
  // …and holds still with reduced motion (also keeps the screenshots sharp).
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cards.nth(0).getByRole("button", { name: "Previous quote" }).click();
  // Quotes are the testers' own words, with a link to the moment.
  await expect(cards.nth(0).getByText("“this jump is way too hard, I keep dying”")).toBeVisible();
  await expect(cards.nth(0).getByRole("link", { name: "Open session at 0:12" })).toHaveAttribute("href", /\/sessions\/ses_.+\?at=7000$/);
  await page.getByRole("region", { name: "Other topics" }).getByText("Sound and music").click();
  await expect(page.getByText("“the music is lovely”")).toBeVisible();
  await page.getByText("Show 1 comment").click();
  await expect(page.getByText("“跳跃太难了”")).toBeVisible();

  // Decision: save, survives a reload.
  const box = cards.nth(0).getByLabel("What we'll change");
  await box.fill("Lower the second gap by 20 px");
  await expect(cards.nth(0).getByText("Not saved yet")).toBeVisible();
  await cards.nth(0).getByRole("button", { name: "Save decision" }).dblclick(); // double click saves once
  await expect(cards.nth(0).getByText(/^Saved on/)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0)); // else the sticky header is drawn over the deck
  await page.screenshot({ path: path.join(SHOTS, "e2e-insights-1440.png"), fullPage: true });
  await page.reload();
  await expect(cards.nth(0).getByLabel("What we'll change")).toHaveValue("Lower the second gap by 20 px");

  // A new tester: their comments are shown as ungrouped until the developer regroups; the decision follows its topic.
  await play(page, token, "Ana", [["the jump is so hard", 9_000], ["music too loud", 11_000]]);
  await page.reload();
  await page.getByRole("button", { name: "Regroup with 2 new comments" }).click();
  await expect(page.getByRole("button", { name: "Regroup", exact: true })).toBeVisible();
  await expect(cards.nth(0)).toContainText("4 of 5 testers");
  await expect(cards.nth(0).getByLabel("What we'll change")).toHaveValue("Lower the second gap by 20 px");

  // The session link opens the review cued at that moment.
  await cards.nth(0).getByRole("link", { name: /^Open session at/ }).first().click();
  await page.waitForURL(/\/sessions\/ses_.+\?at=\d+/);
  await expect(page.getByRole("region", { name: "Recording" })).toBeVisible();

  await page.goto(insights);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForLoadState("networkidle");
  expect(await overflow(page), "horizontal overflow on Insights at 375 px").toBeLessThanOrEqual(1);
  await page.screenshot({ path: path.join(SHOTS, "e2e-insights-375.png"), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
});
