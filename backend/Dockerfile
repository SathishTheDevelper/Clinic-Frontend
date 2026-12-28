# One service for Cloud Run: the API and the website in ./client (made with "npm run client").
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY scripts ./scripts
COPY client ./client
USER node
EXPOSE 8080
CMD ["node", "src/server.js"]
