# Deploy to Railway

The app runs as **one** Docker container with **one** volume. SQLite, uploaded builds, recordings and the Whisper
model all live on the volume, so nothing is lost on redeploy. Keep it at one replica: SQLite is a single file.

## One-time setup (about 15 minutes)

1. **Create the service.** On railway.com: New Project → Deploy from GitHub repo → `PaprikaChen/Playtest_Platform`.
   Railway finds `railway.json` and builds the `Dockerfile` (first build takes several minutes).
2. **Add a volume.** In the service: right-click → Attach Volume (or ⌘K → "volume"). Mount path: **`/data`**.
3. **Set variables** (service → Variables). Put the values in yourself; never commit them.
   | Variable | Value |
   | --- | --- |
   | `CREATOR_PASSWORD` | a long password only you and Amilia know |
   | `ANTHROPIC_API_KEY` | your key |
   | `RECALL_PROVIDER` | `anthropic` |
   | `CONTACT_PHONE` | optional: phone shown on the public `/contact` card (QR code); kept out of the repo |
   | `CONTACT_WECHAT` | optional: WeChat ID shown on `/contact` |
   `PLAYTEST_DATA_DIR=/data/app`, `PLAYTEST_MODEL_DIR=/data/models`, `TRANSCRIBE_PROVIDER=local` and `FFMPEG_PATH` are
   already set in the Dockerfile.
4. **Get a public URL.** Service → Settings → Networking → Generate Domain. It is HTTPS, which the browser requires
   for microphone and screen capture.
5. **Check it.** Open the URL: you should land on "Creator login". Log in, create the game, upload the build, write the
   questions, create an invite and open the invite link in a private window (it must not ask for the password).

## Memory: use the Hobby plan

On the trial plan (1 GB) local Whisper ran out of memory on the first real recording (2026-12-04): the server was
killed and restarted. Upgrade to Hobby and set Settings → Replica Limits → Memory to at least 2 GB. Since that test,
a transcription that dies with the server is marked failed instead of retried (typed comments are still matched), so
it cannot crash-loop, but voice reminders need the memory.

## Before sending links to friends

- Do one full run yourself from another network (e.g. phone hotspot): consent → play and talk → Finish → questionnaire
  → reminders appear → replay on the creator page.
- The **first** recording after a deploy downloads the Whisper model to `/data/models` (a few hundred MB), so its
  reminders take longer. Do that run yourself.
- Transcription runs on the server's CPU: expect reminders to take several times the local figures. Testers can answer
  while they wait (#45).
- After Finish, testers wait on the "Wrapping up" screen for at least 10 s (`FINISH_MIN_WAIT_MS`, default 10000) so
  reminders get a head start before the questionnaire opens.
- Godot 4 web exports: export **without thread support** (the app does not send COOP/COEP headers yet, #24).

## Day to day

- Every push to `main` redeploys. A redeploy restarts the server; sessions in progress at that moment may need a
  retry, so avoid pushing while friends are playing.
- Logs: service → Deployments → View logs.
- Retention: sessions older than 7 days are deleted automatically, as locally.

## Not covered yet

Per-creator accounts (#18), Postgres/object storage (#19), a separate origin for game files (#20; the game already runs
in a sandboxed iframe without same-origin access), CI deploy gates (#21).
