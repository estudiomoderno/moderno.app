-- Solo para revertir el alta de suscripciones de calendario en moderno-pruebas,
-- donde se comprobó que estos objetos no existían antes del despliegue.
-- Retirar primero la Edge Function calendario-ics para reactivar el fallback ICS.
begin;
do $$
begin
 if to_regclass('public.calendario_tokens') is not null then
  lock table public.calendario_tokens in access exclusive mode;
  if exists(select 1 from public.calendario_tokens) then
   raise exception 'Se conservan los enlaces emitidos. Revísalos antes de retirar el esquema.';
  end if;
 end if;
end $$;

drop function if exists public.app_calendario_consultar(text);
drop function if exists public.app_calendario_revocar(uuid);
drop function if exists public.app_calendario_suscripcion(uuid);
drop function if exists public.calendario_token(boolean);
drop function if exists public.calendario_token(uuid,boolean);
drop table if exists public.calendario_tokens;
commit;
