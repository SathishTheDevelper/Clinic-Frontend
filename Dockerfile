# One service: the API also sends the web app.
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
# The address clinics live under, for example clinicos.com
ARG VITE_ROOT_DOMAIN
ENV VITE_ROOT_DOMAIN=$VITE_ROOT_DOMAIN
RUN test -n "$VITE_ROOT_DOMAIN" && npm run build

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY backend/src ./src
COPY backend/scripts ./scripts
COPY --from=web /web/dist /app/frontend/dist
USER node
EXPOSE 8080
CMD ["node", "src/server.js"]
