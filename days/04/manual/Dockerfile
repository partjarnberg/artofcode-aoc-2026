FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY days/04/manual/package.json days/04/manual/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY days/04/manual/tsconfig.json ./
COPY days/04/manual/src/ ./src/
COPY days/04/manual/tests/ ./tests/
RUN npm test

FROM node:26-bookworm-slim
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/dist/src/ ./dist/src/
USER node
ENTRYPOINT ["node", "--enable-source-maps", "dist/src/main.js"]
