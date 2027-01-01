FROM node:22-alpine AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web ./
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/api
COPY api/package*.json ./
RUN npm ci --omit=dev
COPY api ./
COPY --from=web /app/web/dist ../web/dist
USER node
EXPOSE 4100
CMD ["npm", "start"]
