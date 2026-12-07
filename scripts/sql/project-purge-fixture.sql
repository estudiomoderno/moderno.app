-- Disposable Postgres fixture. Never use as a migration in a hosted project.
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create schema storage;
create table storage.objects(bucket_id text not null,name text not null,primary key(bucket_id,name));
create table public.estudios(id uuid primary key);
create table public.miembros(estudio_id uuid references public.estudios(id),user_id uuid not null,rol text not null);
create table public.datos_estudio(estudio_id uuid not null references public.estudios(id),bloque text not null,contenido jsonb not null,updated_at timestamptz not null default clock_timestamp(),primary key(estudio_id,bloque));
create table public.app_operaciones(estudio_id uuid not null,proyecto_id text not null,tipo text not null,contenido jsonb);
create table public.app_operacion_eventos(estudio_id uuid not null,proyecto_id text not null,entrada jsonb,salida jsonb);
create table public.portal_respuestas(estudio_id uuid not null,token text not null,texto text);
create table public.app_archivos_compartidos(estudio_id uuid not null,nombre text not null);
create table public.app_archivos_privados(estudio_id uuid not null,nombre text not null);
create function public.app_rol(study uuid) returns text language sql stable security definer set search_path='' as $$
 select m.rol from public.miembros m where m.estudio_id=study and m.user_id=auth.uid()
$$;
