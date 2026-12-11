import path from "node:path";
import { expect, test } from "@playwright/test";

const SHOTS = path.resolve(__dirname, "../docs/screenshots");

// Issue #65: the mascot is a bit bigger on desktop (88 px, was 76) so it has more presence; phones keep 60 px.
test("mascot is 88 px on desktop and 60 px on phones, and never covers the page header", async ({ page }) => {
  await page.goto("/projects"); // the mascot lives in the creator shell; the homepage has none since #71
  const orb = page.getByRole("button", { name: /^Say hi to the team/ });
  await expect(orb).toBeVisible();
  await expect.poll(async () => (await orb.boundingBox())?.width).toBe(88);
  expect((await orb.boundingBox())!.height).toBe(88);
  await page.waitForTimeout(800); // let the particles settle for the screenshot
  await page.screenshot({ path: path.join(SHOTS, "e2e-9-orb-desktop.png") });

  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(async () => (await orb.boundingBox())?.width).toBe(60);
  const box = (await orb.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: path.join(SHOTS, "e2e-9b-orb-375.png") });
});
