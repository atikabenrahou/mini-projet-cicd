FROM node:22-alpine

ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
ENV PORT=3000

WORKDIR /app
COPY --chown=node:node package.json server.js ./

USER node
EXPOSE 3000

CMD ["node", "server.js"]
