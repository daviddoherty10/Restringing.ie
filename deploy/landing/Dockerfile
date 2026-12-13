FROM nginx:1.30.9-alpine-slim
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client zlib
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY year.js /usr/share/nginx/html/year.js
COPY index.html favicon.svg stringing-workbench.webp /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
