#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
prefix=moderno-alta-$$
db=$prefix-db
go=$prefix-auth
mail=$prefix-mail
trap 'docker rm -f "$go" "$mail" "$db" >/dev/null 2>&1 || true; docker network rm "$prefix" >/dev/null 2>&1 || true' EXIT
docker network create "$prefix" >/dev/null
docker run -d --name "$db" --network "$prefix" -e POSTGRES_PASSWORD=isolated-only postgres:17-alpine >/dev/null
for i in $(seq 1 80); do docker exec "$db" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && break; sleep .2; done
docker exec -i "$db" psql -v ON_ERROR_STOP=1 -U postgres >/dev/null <<'SQL'
create role anon; create role authenticated; create role service_role; create schema auth; alter role postgres set search_path to auth,public;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.estudios(id uuid primary key default gen_random_uuid(), nombre text not null);
create table public.miembros(user_id uuid primary key, estudio_id uuid not null references public.estudios,rol text not null,role_id uuid);
create table public.invitaciones(estudio_id uuid not null references public.estudios,email text not null,rol text not null,role_id uuid,created_at timestamptz default now(),primary key(estudio_id,email));
SQL
docker run -d --name "$mail" --network "$prefix" -p 127.0.0.1::8025 axllent/mailpit:v1.27 >/dev/null
docker run -d --name "$go" --network "$prefix" -p 127.0.0.1::9999 \
  -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e API_EXTERNAL_URL=http://localhost:9999 \
  -e GOTRUE_SITE_URL=http://localhost:4101 -e GOTRUE_URI_ALLOW_LIST=http://localhost:4101/* \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="postgres://postgres:isolated-only@$db:5432/postgres?sslmode=disable" \
  -e GOTRUE_JWT_SECRET=isolated-test-secret-only-at-least-32-bytes -e GOTRUE_JWT_ADMIN_ROLES=service_role \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=false \
  -e GOTRUE_SMTP_HOST="$mail" -e GOTRUE_SMTP_PORT=1025 -e GOTRUE_SMTP_ADMIN_EMAIL=robot@moderno.example.invalid \
  supabase/gotrue:v2.184.0 >/dev/null
authPort=$(docker port "$go" 9999/tcp | sed 's/.*://')
mailPort=$(docker port "$mail" 8025/tcp | sed 's/.*://')
for i in $(seq 1 90); do curl -fsS "http://127.0.0.1:$authPort/health" >/dev/null 2>&1 && break; if [ "$i" = 90 ]; then docker logs "$go" --tail 12; exit 1; fi; sleep .25; done
docker exec -i "$db" psql -v ON_ERROR_STOP=1 -U postgres <supabase/migrations/20261129165144_altas_directas_protegidas.sql >/dev/null
docker exec -i "$db" psql -v ON_ERROR_STOP=1 -U postgres <SQL/aceptar-invitacion-estudio.sql >/dev/null
MODERNO_TEST_DB="$db" MODERNO_TEST_AUTH="http://127.0.0.1:$authPort" MODERNO_TEST_MAIL="http://127.0.0.1:$mailPort" node scripts/alta-directa-integration.mjs
