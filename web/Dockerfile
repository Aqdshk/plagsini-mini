# ── deps ─────────────────────────────────────────────────────────────────────
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ── build ────────────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ── migrate ──────────────────────────────────────────────────────────────────
# The runner image below carries no dev dependencies, so it cannot migrate
# itself. This stage keeps the builder's node_modules and the drizzle/ folder
# purely to run drizzle-kit once at deploy time. Compose makes `web` wait for
# it to exit cleanly, so the app can never come up against a schema that was
# never created, which is exactly how the first VPS deploy served 500s on
# every login.
FROM builder AS migrator
WORKDIR /app
CMD ["npx", "drizzle-kit", "migrate"]

# ── run ──────────────────────────────────────────────────────────────────────
# Only the standalone bundle ships, so the image carries no build toolchain and
# no dev dependencies.
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
