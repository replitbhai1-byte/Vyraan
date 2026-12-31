FROM node:22-slim

WORKDIR /app

# Runtime certs & libs for outbound TLS (Neon PostgreSQL, Firebase certs, Gemini API) and sharp
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
# Reproducible install including devDependencies so tsx and vite are available for build & start
RUN npm ci --include=dev

COPY . .

# Build frontend assets (also served directly if accessed without Cloudflare)
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "run", "start"]
