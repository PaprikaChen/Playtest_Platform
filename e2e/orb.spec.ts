import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = path.resolve(__dirname, "../docs/screenshots");
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });

// Issue #53: the floating particle mascot on creator pages.
test("creator mascot: opens the contact panel, drags, snaps to a side, fits a phone", async ({ page }) => {
  await page.goto("/projects");
  const orb = page.getByRole("button", { name: "Say hi to the team" });
  await expect(orb).toBeVisible();

  // Opens with a click, closes with Esc and gives focus back. Plain links only: nothing to type into.
  await orb.click();
  const panel = page.getByRole("dialog", { name: "Hi, we're the Playmur team" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link", { name: /See how it's built/ })).toHaveAttribute("href", /github\.com/);
  await expect(panel.locator("input, textarea")).toHaveCount(0);
  await page.waitForTimeout(700); // let the panel finish fading in before the screenshot
  await shot(page, "e2e-orb-creator-1440");
  await page.locator('[data-testid="particle-orb"]').screenshot({ path: path.join(SHOTS, "e2e-orb-closeup.png"), scale: "device" });
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(orb).toBeFocused();

  // Keyboard opens it too.
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();

  // Drag to the left half: on release it springs to the left side, and the drag doesn't open the panel.
  const vw = page.viewportSize()!.width;
  const box = (await orb.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(vw * 0.3, box.y - 200, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await orb.boundingBox())!.x, { timeout: 5_000 }).toBeLessThan(60);
  await expect(panel).toBeHidden();

  // Phone width: smaller orb, still inside the viewport, no horizontal scroll.
  await page.setViewportSize({ width: 375, height: 760 });
  await expect.poll(async () => (await orb.boundingBox())!.width).toBeLessThan(70);
  // It was on the left side; it stays there instead of sliding off (it springs over in ~0.6 s).
  await expect.poll(async () => { const x = (await orb.boundingBox())!.x; return x >= 0 && x < 40; }, { timeout: 5_000 }).toBe(true);
  const small = (await orb.boundingBox())!;
  expect(small.x).toBeGreaterThanOrEqual(0);
  expect(small.x + small.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await orb.click();
  await expect(panel).toBeVisible();
  const pb = (await panel.boundingBox())!;
  // 16 px gutter on both sides (CLAUDE.md UI checklist)
  expect(pb.x).toBeGreaterThanOrEqual(16);
  expect(pb.x + pb.width).toBeLessThanOrEqual(375 - 16);
  await page.waitForTimeout(700);
  await shot(page, "e2e-orb-creator-375");
});

test("reduced motion: the orb is drawn once and does not animate", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  let frames = 0;
  await page.exposeFunction("__countFrame", () => { frames++; });
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => { (window as unknown as { __countFrame: () => void }).__countFrame(); cb(t); });
  });
  await page.goto("/projects");
  await expect(page.getByRole("button", { name: "Say hi to the team" })).toBeVisible();
  const before = frames;
  await page.waitForTimeout(1500);
  // React and Next may request a few frames of their own; a running particle loop would add ~90.
  expect(frames - before).toBeLessThan(15);
  await ctx.close();
});
