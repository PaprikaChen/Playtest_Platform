import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// "Hold to answer by voice" (#59). The fake mic plays e2e/fixtures/speech.wav; local Whisper transcribes it.
const ZIP = path.resolve(__dirname, "../samples/lantern-hop.zip");
const SHOTS = path.resolve(__dirname, "../docs/screenshots");

async function surveyUrl(page: Page, tester: Page) {
  await page.goto("/projects");
  await page.getByLabel("Game name").fill(`Voice ${Date.now()}`);
  await page.getByRole("button", { name: "Create game" }).click();
  await page.waitForURL(/\/projects\//);
  await page.locator('input[type="file"]').setInputFiles(ZIP);
  await expect(page.getByText(/Published “Build 1”/)).toBeVisible();
  await page.getByRole("link", { name: /^Questions/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Saved as version 1/)).toBeVisible();
  await page.getByRole("link", { name: /^Share & builds/ }).click();
  await page.getByRole("button", { name: "Create link" }).click();
  const open = page.getByRole("link", { name: "Open" }).first();
  await expect(open).toBeVisible();
  await tester.goto((await open.getAttribute("href"))!);
  await tester.getByRole("checkbox", { name: "Screen" }).uncheck();
  await tester.getByRole("checkbox", { name: "Microphone" }).uncheck();
  await tester.getByLabel(/I agree to the recording/).check();
  await tester.getByRole("button", { name: "Start playtest" }).click();
  await tester.getByRole("button", { name: "Finish and answer questions" }).click();
  await tester.waitForURL(/\/survey\//, { timeout: 60_000 });
  return tester.url();
}

test("hold to answer by voice: mouse, keyboard and touch append the tester's words; submitting never waits on it", async ({ page, context, browser }) => {
  const tester = await context.newPage();
  const url = await surveyUrl(page, tester);
  const q1 = tester.getByLabel("Answer to question 1");
  const mic1 = tester.getByTestId("voice-answer").first();
  const said = (p: Page) => p.waitForResponse((r) => r.url().includes("/voice-answer") && r.request().method() === "POST", { timeout: 120_000 });

  // A quick tap sends nothing and explains what to do.
  let posted = 0;
  tester.on("request", (r) => { if (r.url().includes("/voice-answer")) posted++; });
  await mic1.click();
  await expect(tester.getByText("Hold the button while you speak.")).toBeVisible();
  expect(posted).toBe(0);

  // Mouse: hold, speak, let go. The text goes after what was already typed.
  await q1.fill("Typed first.");
  const box = (await mic1.boundingBox())!;
  await tester.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tester.mouse.down();
  await expect(mic1).toHaveAccessibleName(/^Listening, let go to finish/);
  await expect(tester.getByTestId("voice-level")).toBeVisible();
  await tester.waitForTimeout(6000);
  await tester.screenshot({ path: path.join(SHOTS, "e2e-8-voice-listening.png") });
  const first = said(tester);
  await tester.mouse.up();
  await expect(mic1).toHaveAccessibleName(/^Writing it down/);
  expect((await first).status()).toBe(200);
  await expect(q1).toHaveValue(/^Typed first\. \S.{5,}/);
  await expect(tester.getByText(/Added what you said/).first()).toBeVisible();
  await tester.screenshot({ path: path.join(SHOTS, "e2e-8b-voice-added.png") });
  await expect(tester.getByText(/Draft saved/)).toBeVisible({ timeout: 10_000 });

  // Keyboard: Enter starts, Enter again finishes.
  const mic2 = tester.getByTestId("voice-answer").nth(1);
  await mic2.focus();
  await tester.keyboard.press("Enter");
  await expect(mic2).toHaveAccessibleName(/^Listening, press again to finish/);
  await tester.waitForTimeout(5000);
  const second = said(tester);
  await tester.keyboard.press("Enter");
  expect((await second).status()).toBe(200);
  await expect(tester.getByLabel("Answer to question 2")).not.toHaveValue("", { timeout: 10_000 });

  // Touch at phone width (hold = touchstart … touchend), in its own context.
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, permissions: ["microphone"] });
  const mobile = await phone.newPage();
  await mobile.goto(url);
  const mic3 = mobile.getByTestId("voice-answer").nth(2);
  await mic3.scrollIntoViewIfNeeded();
  const mb = (await mic3.boundingBox())!;
  const cdp = await phone.newCDPSession(mobile);
  const point = [{ x: mb.x + mb.width / 2, y: mb.y + mb.height / 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point });
  await expect(mic3).toHaveAccessibleName(/^Listening/);
  await mobile.waitForTimeout(5000);
  await mobile.screenshot({ path: path.join(SHOTS, "e2e-8c-voice-listening-375.png") });
  const third = said(mobile);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect((await third).status()).toBe(200);
  await expect(mobile.getByLabel("Answer to question 3")).not.toHaveValue("", { timeout: 10_000 });
  expect(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await mobile.screenshot({ path: path.join(SHOTS, "e2e-8d-voice-added-375.png") });
  await phone.close();

  // A failing transcription only shows a message on that question; submitting still works.
  await tester.route("**/voice-answer", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Internal server error." }) }));
  const mic4 = tester.getByTestId("voice-answer").nth(3);
  await mic4.focus();
  await tester.keyboard.press("Enter");
  await expect(mic4).toHaveAccessibleName(/^Listening/);
  await tester.waitForTimeout(1000);
  await tester.keyboard.press("Enter");
  await expect(tester.getByText("Internal server error.")).toBeVisible();
  // Retry resends the same clip (no new recording) and the text lands once the server is back.
  await tester.unroute("**/voice-answer");
  const retried = said(tester);
  await tester.getByRole("button", { name: "Try again (question 4)" }).click();
  expect((await retried).status()).toBe(200);
  await expect(tester.getByLabel("Answer to question 4")).not.toHaveValue("", { timeout: 10_000 });
  await expect(tester.getByRole("button", { name: /^Try again/ })).toHaveCount(0);
  await tester.getByRole("button", { name: "Submit feedback" }).click();
  await expect(tester.getByRole("heading", { name: /Thanks for playtesting/ })).toBeVisible();
});

test("voice answer: a double press opens the mic once, and a denied mic hides the button without touching typing", async ({ page, context }) => {
  const tester = await context.newPage();
  // Count microphone streams, and let the test deny the next request.
  await tester.addInitScript(() => {
    const w = window as unknown as { __streams: MediaStream[]; __deny: boolean };
    w.__streams = []; w.__deny = false;
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      if (w.__deny) throw new DOMException("denied", "NotAllowedError");
      const s = await orig(c); w.__streams.push(s); return s;
    };
  });
  await surveyUrl(page, tester);
  const mic1 = tester.getByTestId("voice-answer").first();
  let posted = 0;
  tester.on("request", (r) => { if (r.url().includes("/voice-answer")) posted++; });

  // Two presses in the same instant (a bouncy finger or double click) start one recording.
  await mic1.evaluate((b) => {
    for (let i = 0; i < 2; i++) b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, isPrimary: true }));
  });
  await expect(mic1).toHaveAccessibleName(/^Listening/);
  await tester.waitForTimeout(3000);
  const done = tester.waitForResponse((r) => r.url().includes("/voice-answer"), { timeout: 120_000 });
  await mic1.evaluate((b) => b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerId: 1, isPrimary: true })));
  await done;
  await expect(tester.getByText(/Added what you said|Didn't catch any words/).first()).toBeVisible({ timeout: 10_000 });
  expect(posted).toBe(1);
  expect(await tester.evaluate(() => (window as unknown as { __streams: MediaStream[] }).__streams.length)).toBe(1);
  expect(await tester.evaluate(() => (window as unknown as { __streams: MediaStream[] }).__streams.every((s) => s.getTracks().every((t) => t.readyState === "ended")))).toBe(true);

  // Denied: the message stays, every mic button goes away, and typing still works.
  await tester.evaluate(() => { (window as unknown as { __deny: boolean }).__deny = true; });
  const mic2 = tester.getByTestId("voice-answer").nth(1);
  await mic2.focus();
  await tester.keyboard.press("Enter");
  await expect(tester.getByText(/Microphone access is blocked/)).toBeVisible();
  await expect(tester.getByTestId("voice-answer")).toHaveCount(0);
  await tester.getByLabel("Answer to question 2").fill("Typed instead.");
  await expect(tester.getByLabel("Answer to question 2")).toHaveValue("Typed instead.");
  await tester.screenshot({ path: path.join(SHOTS, "e2e-8e-voice-denied.png") });
});
