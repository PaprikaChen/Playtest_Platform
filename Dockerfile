# Production image for Railway (or any Docker host with a persistent volume).
# Everything the app writes (SQLite, builds, recordings) goes to PLAYTEST_DATA_DIR, and the Whisper model is cached
# in PLAYTEST_MODEL_DIR; mount one volume at /data so both survive redeploys.
FROM node:24-bookworm-slim

# System ffmpeg (FFMPEG_PATH) instead of relying on ffmpeg-static's download script.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    PLAYTEST_DATA_DIR=/data/app \
    PLAYTEST_MODEL_DIR=/data/models \
    TRANSCRIBE_PROVIDER=local

# Fail the build here, not on the first tester, if a native dependency did not install.
RUN node -e "require('onnxruntime-node'); console.log('onnxruntime-node ok')" && ffmpeg -version | head -1
RUN npm run build

EXPOSE 3000
CMD ["sh", "-c", "npx next start -H 0.0.0.0 -p ${PORT:-3000}"]
