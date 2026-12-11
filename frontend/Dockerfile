# Static React/Vite build. Build context: ./frontend
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_POSTHOG_PROJECT_TOKEN
ARG VITE_POSTHOG_HOST
ARG VITE_RELEASE
ARG POSTHOG_PROJECT_ID
ARG POSTHOG_HOST
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN --mount=type=secret,id=posthog_api_key \
    POSTHOG_API_KEY="$(cat /run/secrets/posthog_api_key 2>/dev/null || true)" npm run build

FROM nginx:1.30.9-alpine-slim AS web
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client zlib
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
