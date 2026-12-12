FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p uploads && chown -R node:node /app
USER node
EXPOSE 5000
# Applies the schema/migrations (idempotent), then starts the API.
CMD ["sh", "-c", "node scripts/seed.js && node server.js"]
