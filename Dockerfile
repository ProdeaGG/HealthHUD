FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat openssl tzdata
WORKDIR /app

# Install dependencies only when needed
FROM base AS deps

# Install dependencies based on the preferred package manager
COPY package.json package-lock.json* ./
RUN npm ci

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate prisma client before building
RUN npx prisma generate
RUN npm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV production
# Uncomment the following line in case you want to disable telemetry during runtime.
# ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma

COPY --from=builder /app/start.sh ./
RUN chmod +x ./start.sh

# Install prisma CLI to run db push on startup.
# MUST match the @prisma/client version in package.json — newer major versions
# reject our schema format and silently fail to create tables.
RUN npm install -g prisma@5.22.0

# Expose port
EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

ARG BUILD_SHA=""
ARG BUILD_MESSAGE=""
ENV HEALTHHUD_BUILD_SHA=$BUILD_SHA
ENV HEALTHHUD_BUILD_MESSAGE=$BUILD_MESSAGE

CMD ["./start.sh"]
