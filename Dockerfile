FROM node:24-bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./

RUN npm ci --omit=dev --ignore-scripts \
    && npm rebuild better-sqlite3

COPY --chown=node:node src ./src
COPY --chown=node:node packages ./packages

RUN chown node:node /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ARG APP_SHA
ENV APP_SHA=${APP_SHA}
USER node

EXPOSE 3000

CMD ["node", "src/server.js"]