import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const ZIP = path.resolve(__dirname, "../samples/lantern-hop.zip");
const SHOTS = path.resolve(__dirname, "../docs/screenshots");

async function inviteLink(page: Page) {
  await page.goto("/projects");
  await page.getByLabel("Game name").fill("Homepage Join");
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
  return new URL((await open.getAttribute("href"))!, page.url()).href;
}

test("homepage: one front door for developers and invited players", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hear what players murmur.");
  // No game names or counts on a public page.
  await expect(page.getByText(/Sessions|Builds/)).toHaveCount(0);
  // Without CREATOR_PASSWORD (E2E) everyone is a creator, so the header goes straight to the games.
  await page.getByRole("banner").getByRole("link", { name: "Your games" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { name: "Your games" })).toBeVisible();

  const link = await inviteLink(page);
  await page.goto("/");
  await page.screenshot({ path: path.join(SHOTS, "e2e-home-1440.png"), fullPage: true });

  // Something that isn't an invite: stays on the homepage with a clear error.
  const box = page.getByRole("textbox", { name: "Invite link" });
  await box.fill("hello, I was told to come here");
  await page.getByRole("button", { name: "Open playtest" }).click();
  await expect(page.getByRole("alert")).toContainText("doesn't look like a playtest link");

  // The whole pasted link (with stray whitespace) opens the consent page.
  await page.getByRole("textbox", { name: "Invite link" }).fill(`  ${link}\n`);
  await page.getByRole("button", { name: "Open playtest" }).click();
  await expect(page.getByText("You're invited to playtest a game")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Homepage Join" })).toBeVisible();

  // A turned-off or made-up invite lands on the tester page's own message, with a way home.
  await page.goto("/join?link=" + encodeURIComponent("https://example.com/t/AAAAAAAAAAAAAAAAAAAAAAAA"));
  await expect(page.getByText(/isn.t active/)).toBeVisible();
  await page.getByRole("link", { name: "Go to Playmur home" }).click();
  await expect(page).toHaveURL(/\/$/);

  // Phone width: no horizontal scroll, the join box is reachable without the header nav.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await expect(page.getByRole("textbox", { name: "Invite link" })).toBeVisible();
  await page.screenshot({ path: path.join(SHOTS, "e2e-home-375.png"), fullPage: true });
});
