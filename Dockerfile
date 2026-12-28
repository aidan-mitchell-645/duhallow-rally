FROM node:22-alpine
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/server.mjs ./
COPY game /app/game
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
