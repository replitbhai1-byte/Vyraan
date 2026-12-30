FROM node:22-slim

WORKDIR /app

# Install native build/runtime libs needed by sharp (WebP conversion, resizing, thumbnails)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json bun.lock* ./
RUN npm install --omit=dev=false

COPY . .

# Build frontend assets (also available when serving directly without Cloudflare)
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "run", "start"]
