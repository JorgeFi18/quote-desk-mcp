FROM node:26.13.0-alpine AS base
WORKDIR /app

FROM base AS build
# Node 26 no longer ships Corepack. Keep this version in step with package.json.
RUN npm install --global --allow-scripts=pnpm pnpm@12.30.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build && pnpm prune --prod

FROM base
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
