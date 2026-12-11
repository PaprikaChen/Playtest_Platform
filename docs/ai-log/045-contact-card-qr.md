---
id: 045
date: 2026-12-10
issue: null
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [806a1fe, 4627c88, df8a1b2, 7843b21]
outcome: accepted
human_corrections: 3
caught_by: [browser-test]
---
## Requirement
Right before demo day: a small QR code that opens a nice-looking contact list (both founders' emails and LinkedIn,
Amilia's phone and WeChat, the code repo), shown from the team orb and the deck. Low risk.

## Prompt (translated from Chinese, faithful summary)
"How long would a QR code take, and is it risky before the demo?" Then: make the QR a "contact us" card with our two
emails, two LinkedIns, my phone and WeChat, plus the repo; make it look good. Later: point every repo link at
Paprika's GitHub; check the deck too; how do we set the Railway variables; commit and write the AI log. Finally, after
the QR opened Creator login (PR not deployed yet): "Can't you just deploy it? Or delete the QR, we don't really need it now."

## What the AI did
- `/contact` page (`src/app/contact/`, data in `src/lib/contact.ts`), made public in `isPublicPath` (test first).
- Phone and WeChat are read from `CONTACT_PHONE` / `CONTACT_WECHAT` at request time, so the number is not committed to
  the public repo (the AI raised this before building); documented in `.env.example` and `docs/deploy-railway.md`.
- Static QR `public/contact-qr.svg` generated once with `qrcode@1.5.4` in the scratchpad (no new dependency).
- QR row in the "Say hi to the team" orb panel; QR on the deck's last slide (`deck.html`, `deck-single.html`).
- All repo links switched to `github.com/PaprikaChen/Playtest_Platform`.
- Before the PR: merged main (conflicts in `shell.tsx` and the creator-auth test; now uses main's `REPO_URL` from
  `lib/site.ts`); the public homepage footer's "Contact the team" opens `/contact`; eslint ignores the deck's vendored
  three.js, which failed `npm run lint`.
- Then removed the QR everywhere (deck, orb panel, contact page, public path); the orb row became "Get in touch".
  The `/contact` card stays.

## Validation
- `SKIP_ASR=1 npm test`: 125 passed, 5 skipped (new `tests/contact.test.ts`, extended `creator-auth.test.ts`).
- `tsc` clean; eslint clean on the changed files.
- In-app browser: `/contact` at 375 px, no horizontal scroll; Chrome `BarcodeDetector` decoded the QR to the Railway
  `/contact` URL; orb panel and deck slide 15 checked by screenshot. A repo link that broke mid-word was fixed.
- `npm run e2e`: 20/22 passed. On rerun the invalid-ZIP test passed; the main playtest test failed again. The trace
  shows the Next dev indicator blocking "Show notes", caused by an uncommitted `devIndicators: top-right` change
  already on the branch (not part of this task).

- After the merge: `tsc` clean, vitest 131 passed / 5 skipped, `npm run lint` 0 errors. CI on PR #84: check, e2e,
  review all passed.
- After removing the QR: `tsc` clean, vitest 131 passed / 5 skipped, lint 0 errors; orb panel checked in the browser.

## Not verified
- The live Railway page: needs merge to `main`, and the two variables set in Railway. E2E not rerun after the merge.

## Human correction / what we learned
Repo URL changed twice (amilialiu25, then PaprikaChen), and the QR was dropped. A QR pointing at the deployed site
only works after a merge and deploy, which the AI should have flagged as a demo-day timing risk up front. Lesson: keep personal contact details in deploy variables,
not in a public repo, even for a demo page.
