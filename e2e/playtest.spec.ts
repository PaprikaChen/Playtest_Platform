import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = path.resolve(__dirname, "../docs/screenshots");
const ZIP = path.resolve(__dirname, "../samples/lantern-hop.zip");
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });

test("creator setup → tester plays with screen + mic → recall questionnaire → developer review", async ({ page, context, browser }) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const log: Record<string, unknown> = {};

  // ---------- creator ----------
  await page.goto("/projects");
  await page.getByLabel("Game name").fill("Lantern Hop");
  await page.getByLabel("What are you testing?").fill("Levels 1–2, new jump tuning");
  await page.getByRole("button", { name: "Create game" }).click();
  await page.waitForURL(/\/projects\//);

  await page.getByLabel("Build name").fill("v0.3 jump tuning");
  await page.locator('input[type="file"]').setInputFiles(ZIP);
  await expect(page.getByText(/Published “v0.3 jump tuning”/)).toBeVisible();
  await page.getByRole("link", { name: /^Questions/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Saved as version 1/)).toBeVisible();
  await page.getByRole("link", { name: /^Share & builds/ }).click();
  await page.getByRole("button", { name: "Create link" }).click();
  const link = page.getByRole("link", { name: "Open" }).first();
  await expect(link).toBeVisible();
  const invitePath = (await link.getAttribute("href"))!;
  await shot(page, "e2e-1-creator-setup");
  // Empty feedback tab: Murmur points at the next step.
  await page.getByRole("link", { name: /^Feedback/ }).click();
  await expect(page.getByText("No feedback yet")).toBeVisible();
  await shot(page, "e2e-1b-no-feedback");
  await page.getByRole("link", { name: /^Share & builds/ }).click();

  // ---------- tester: consent ----------
  const tester = await context.newPage();
  // Keep a handle on the screen stream so the test can simulate "Stop sharing".
  await tester.addInitScript(() => {
    const orig = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getDisplayMedia = async (o) => ((window as unknown as { __screen: MediaStream }).__screen = await orig(o));
  });
  const sessionsCreated: string[] = [];
  tester.on("request", (r) => r.method() === "POST" && r.url().endsWith("/api/sessions") && sessionsCreated.push(r.url()));
  await tester.goto(invitePath);
  await tester.getByLabel("Your name or nickname").fill("Sam");
  await tester.getByLabel(/I agree to the recording/).check();
  await shot(tester, "e2e-2-tester-consent");
  // Double-click must not start two sessions.
  await tester.getByRole("button", { name: "Start playtest" }).dblclick();

  // ---------- tester: play ----------
  await expect(tester.getByText("Recording", { exact: true })).toBeVisible({ timeout: 60_000 });
  const game = tester.frameLocator('iframe[title="Game"]');
  await expect(game.locator("canvas")).toBeVisible();
  await expect(tester.getByText("Nothing yet")).toBeVisible(); // empty notes, with Murmur
  await shot(tester, "e2e-3a-notes-empty");
  await game.locator("canvas").click();
  const t0 = Date.now();
  // Move right and jump for a few seconds so the recording has real gameplay.
  for (let i = 0; i < 6; i++) {
    await tester.keyboard.down("ArrowRight");
    await tester.keyboard.press("Space");
    await tester.waitForTimeout(400);
    await tester.keyboard.up("ArrowRight");
  }
  const box = tester.getByPlaceholder("Type a comment, press Enter");
  await box.click();
  await box.pressSequentially("the door is hard to see");
  await box.press("Enter");
  // Simulate the tester clicking Chrome's "Stop sharing" at ~8 s; the mic must keep recording.
  await tester.waitForTimeout(Math.max(0, 8_000 - (Date.now() - t0)));
  await tester.evaluate(() => {
    const track = (window as unknown as { __screen: MediaStream }).__screen.getVideoTracks()[0];
    track.stop();
    track.dispatchEvent(new Event("ended"));
  });
  await expect(tester.getByText(/Your voice is still being recorded/)).toBeVisible();
  await expect(tester.getByText("Recording", { exact: true })).toBeVisible();
  // Let the synthesized speech (≈26 s) play through the fake mic.
  await tester.waitForTimeout(Math.max(0, 24_000 - (Date.now() - t0)));
  await shot(tester, "e2e-3-tester-playing");
  // Notes panel can be hidden to give the game the full width, and brought back.
  await tester.getByRole("button", { name: "Hide notes" }).click();
  await expect(tester.locator("#notes-panel")).toBeHidden();
  await tester.getByRole("button", { name: "Show notes" }).click();
  await expect(tester.locator("#notes-panel")).toBeVisible();
  log.sidePanel = await tester.locator("aside").innerText();

  // The floating orb must never sit on top of the game (issue #53).
  await expect(tester.getByTestId("particle-orb")).toHaveCount(0);
  await tester.getByRole("button", { name: "Finish and answer questions" }).click();
  await expect(tester.getByRole("dialog", { name: "Wrapping up your playtest" })).toBeVisible();
  await shot(tester, "e2e-3b-wrapping-up");
  await tester.waitForURL(/\/survey\//, { timeout: 60_000 });
  const sessionId = tester.url().split("/").pop()!;

  // ---------- tester: questionnaire ----------
  await expect(tester.getByText(/Reminders are based only on what you said/)).toBeVisible({ timeout: 60_000 });
  const cards = tester.getByRole("button", { name: "Add to my answer" });
  log.recallCards = await cards.count();
  expect(log.recallCards).toBeGreaterThan(0);
  // Voice → transcript → recall card: something the tester only *said* must appear as a card.
  await expect(tester.getByText("you said").first()).toBeVisible();
  log.spokenCards = await tester.locator("p", { hasText: "you said" }).allInnerTexts();
  expect((log.spokenCards as string[]).join(" ").toLowerCase()).toMatch(/too hard|floaty|where to go/);
  await cards.first().click();
  // Server-rendered thumbnails (ffmpeg) must actually load for visible cards.
  const thumb = tester.locator('img[alt^="Frame at"]').first();
  await expect(thumb).toBeVisible();
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth), { timeout: 15_000 }).toBeGreaterThan(0);
  await shot(tester, "e2e-4-recall-questionnaire");

  // Drafts autosave and survive a reload.
  const firstAnswer = tester.getByLabel("Answer to question 1");
  await firstAnswer.fill("After the first platform I had no idea where the door was.");
  await expect(tester.getByText(/Draft saved/)).toBeVisible({ timeout: 10_000 });
  await tester.reload();
  await expect(tester.getByLabel("Answer to question 1")).toHaveValue(/no idea where the door was/);

  // "Your moments" orb (issue #53): sits above the footer, so it never covers Submit, and lists the tester's own words.
  const orb = tester.getByRole("button", { name: /^Your moments/ });
  await expect(orb).toBeVisible();
  const orbBox = (await orb.boundingBox())!;
  const footerBox = (await tester.locator("footer").boundingBox())!;
  expect(orbBox.y + orbBox.height).toBeLessThanOrEqual(footerBox.y);
  await orb.click();
  const moments = tester.getByRole("dialog", { name: "Your moments" });
  await expect(moments).toContainText(/too hard|floaty|where to go/i);
  await tester.waitForTimeout(700); // let the panel finish fading in
  await shot(tester, "e2e-4b-your-moments");
  await tester.keyboard.press("Escape");
  await expect(moments).toBeHidden();
  await expect(orb).toBeFocused();

  // ---------- tester: point at the frame (#57) ----------
  const pinSaves = (method: string) => tester.waitForResponse((r) => r.url().includes(`/api/sessions/${sessionId}/pins`) && r.request().method() === method && r.ok());
  const clip = tester.getByTestId("clip-frame").first();
  // Slow network: a second click while the clip is still loading is ignored, not a restart (was flaky on CI).
  await tester.route(/\/recording\?/, async (r) => { await new Promise((res) => setTimeout(res, 1500)); await r.continue(); });
  await clip.click(); // play
  await expect(clip).toHaveAccessibleName("Loading clip…");
  await clip.click();
  await expect(clip).toHaveAccessibleName("Pause clip", { timeout: 20_000 });
  await tester.unroute(/\/recording\?/);
  await tester.waitForTimeout(1200);
  const frame = clip;
  await clip.click(); // pause: the same button now points
  await expect(frame).toHaveAccessibleName(/^Point at what you meant/);
  await expect(tester.getByTestId("pin-note").first()).toHaveText(/Tap the picture to point/);
  const fb = (await frame.boundingBox())!;
  let saved = pinSaves("PUT");
  await tester.mouse.click(fb.x + fb.width * 0.75, fb.y + fb.height * 0.3);
  const placed = (await (await saved).json()).pin;
  expect(placed.x_pct).toBeGreaterThan(60);
  expect(placed.y_pct).toBeLessThan(45);
  await expect(tester.getByTestId("pin-marker")).toHaveCount(1);
  // Pointing again moves the one pin; the keyboard moves and removes it.
  saved = pinSaves("PUT");
  await tester.mouse.click(fb.x + fb.width * 0.25, fb.y + fb.height * 0.7);
  const moved = (await (await saved).json()).pin;
  expect(moved.id).toBe(placed.id);
  expect(moved.x_pct).toBeLessThan(40);
  await expect(tester.getByTestId("pin-marker")).toHaveCount(1);
  await frame.focus();
  saved = pinSaves("PUT");
  await tester.keyboard.press("ArrowRight");
  const nudged = (await (await saved).json()).pin;
  expect(nudged.x_pct).toBeCloseTo(moved.x_pct + 5, 1);
  await shot(tester, "e2e-4b-frame-pin");
  saved = pinSaves("DELETE");
  await tester.keyboard.press("Delete");
  await saved;
  await expect(tester.getByTestId("pin-marker")).toHaveCount(0);
  saved = pinSaves("PUT");
  await tester.keyboard.press("Enter"); // Enter places one in the middle
  expect((await (await saved).json()).pin).toMatchObject({ x_pct: 50, y_pct: 50 });
  // "Remove the marker" undoes it; a final pin by mouse stays for the developer.
  saved = pinSaves("DELETE");
  await tester.getByRole("button", { name: "Remove the marker" }).first().click();
  await saved;
  saved = pinSaves("PUT");
  await tester.mouse.click(fb.x + fb.width * 0.75, fb.y + fb.height * 0.3);
  await saved;
  // The pin survives a reload (shown on the poster frame).
  await tester.reload();
  await expect(tester.getByTestId("pin-marker")).toHaveCount(1);
  await expect(tester.getByRole("button", { name: "Remove the marker" })).toHaveCount(1);

  // Touch, at phone width, in its own context (the invite link is all a tester needs).
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const mobile = await phone.newPage();
  await mobile.goto(tester.url());
  await expect(mobile.getByTestId("pin-marker")).toHaveCount(1);
  const mclip = mobile.getByTestId("clip-frame").first();
  await mclip.scrollIntoViewIfNeeded();
  await mclip.tap();
  await expect(mclip).toHaveAccessibleName("Pause clip", { timeout: 20_000 });
  await mobile.waitForTimeout(1200);
  await mclip.tap();
  await expect(mclip).toHaveAccessibleName(/^Point at what you meant/);
  const mb = (await mclip.boundingBox())!;
  const tapSaved = mobile.waitForResponse((r) => r.url().includes("/pins") && r.request().method() === "PUT" && r.ok());
  await mobile.touchscreen.tap(mb.x + mb.width * 0.5, mb.y + mb.height * 0.5);
  expect((await (await tapSaved).json()).pin.x_pct).toBeCloseTo(50, 0);
  await expect(mobile.getByTestId("pin-marker")).toHaveCount(1);
  expect(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(mobile, "e2e-4c-frame-pin-375");
  await phone.close();

  // Recording must be seekable and contain both video and audio.
  const media = await tester.evaluate(async (sid) => {
    const token = location.pathname.split("/")[2];
    const v = document.createElement("video");
    v.src = `/api/sessions/${sid}/recording?t=${token}`;
    v.muted = true;
    document.body.appendChild(v);
    await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error("media error")); });
    v.currentTime = Math.min(18, v.duration - 3); // after the screen share stopped at ~8 s
    await new Promise((r) => (v.onseeked = r));
    await v.play();
    await new Promise((r) => setTimeout(r, 1500));
    const anyV = v as unknown as { webkitAudioDecodedByteCount: number; webkitVideoDecodedByteCount: number };
    const out = { duration: v.duration, width: v.videoWidth, audioBytes: anyV.webkitAudioDecodedByteCount, videoBytes: anyV.webkitVideoDecodedByteCount };
    v.remove();
    return out;
  }, sessionId);
  log.media = media;
  // Audio continued after the screen share stopped at ~8 s, so the file covers the whole session.
  expect(media.duration).toBeGreaterThan(20);
  expect(sessionsCreated).toHaveLength(1);
  expect(media.width).toBeGreaterThan(0);
  expect(media.audioBytes).toBeGreaterThan(0);

  await tester.getByRole("button", { name: "Submit feedback" }).click();
  await expect(tester.getByRole("heading", { name: /Thanks for playtesting/ })).toBeVisible();
  await shot(tester, "e2e-5a-thanks");

  // ---------- developer review ----------
  await page.goto(`/sessions/${sessionId}`);
  await expect(page.getByRole("heading", { name: "Sam" })).toBeVisible();
  const timeline = page.locator("aside ol li");
  log.timeline = await timeline.allInnerTexts();
  expect((log.timeline as string[]).some((t) => t.includes("Spoken") && /jump is way too hard/i.test(t))).toBe(true);
  await shot(page, "e2e-5-developer-review");

  // Frame pins on the review: listed with the tester's own words, shown on the paused frame.
  const pinsPanel = page.getByTestId("review-pins");
  await expect(pinsPanel.getByRole("button")).toHaveCount(1);
  const pinnedQuote = (await pinsPanel.getByRole("button").innerText()).match(/“(.+)”/)![1];
  expect((log.timeline as string[]).some((t) => t.includes(pinnedQuote))).toBe(true); // verbatim from utterances
  await expect(page.getByText("Pointed at the screen").first()).toBeVisible();
  await pinsPanel.getByRole("button").click();
  await expect(page.getByTestId("pin-marker")).toHaveCount(1);
  await expect(page.getByTestId("pin-marker")).toContainText(pinnedQuote.slice(0, 10));
  await shot(page, "e2e-6-review-pin");
  await page.setViewportSize({ width: 375, height: 812 });
  await pinsPanel.getByRole("button").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, "e2e-6b-review-pin-375");
  await page.setViewportSize({ width: 1440, height: 900 });

  fs.writeFileSync(path.join(SHOTS, "e2e-run.json"), JSON.stringify(log, null, 2));
  console.log(JSON.stringify(log, null, 2));
});
