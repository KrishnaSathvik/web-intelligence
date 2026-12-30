FROM node:22-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browser NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npx playwright-core install --with-deps --only-shell chromium
COPY . .
RUN npm run build && mkdir -p /app/data && chown -R node:node /app/data
USER node
# The container is the wall around the browser here, because Chrome's own wall needs rights a container doesn't have.
ENV HOST=0.0.0.0 PORT=4310 DATA_DIR=/app/data BROWSER_SANDBOX=off
EXPOSE 4310
VOLUME /app/data
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:4310/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["npm", "run", "serve"]
