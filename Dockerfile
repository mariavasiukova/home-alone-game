FROM node:20-alpine

WORKDIR /app

# Сначала зависимости — этот слой кэшируется, пока не меняются package*.json
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

EXPOSE 3000

# HEALTHCHECK проверяет живость процесса внутри контейнера
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

CMD ["node", "src/index.js"]
