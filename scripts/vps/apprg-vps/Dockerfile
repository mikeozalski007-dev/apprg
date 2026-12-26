# Site do APPRG em servidor próprio (Node), fora da Lovable.
# Dependências numa etapa só delas: enquanto o bun.lock não muda, essa camada é reaproveitada.
FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock* bunfig.toml* ./
RUN bun install --frozen-lockfile || bun install

FROM deps AS build
COPY . .
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
    VITE_SUPABASE_PROJECT_ID=apprg-vps NODE_OPTIONS=--max-old-space-size=4096
RUN rm -f .env && bunx vite build && bun run assets:bundle

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 TZ=America/Sao_Paulo
COPY --from=build /app/dist ./dist
COPY --from=build /app/scripts/vps/apprg-vps/servidor.mjs ./servidor.mjs
EXPOSE 3000
USER node
CMD ["node","servidor.mjs"]
