FROM node:22-alpine AS build

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY next.config.mjs jsconfig.json ./
COPY app ./app
COPY lib ./lib
RUN npm run build

FROM node:22-alpine

ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

WORKDIR /app
# Le script postbuild a déjà copié .next/static dans le dossier standalone.
COPY --from=build --chown=node:node /app/.next/standalone ./

USER node
EXPOSE 3000

CMD ["node", "server.js"]
