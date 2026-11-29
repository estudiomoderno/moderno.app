-- The public address is a contact, never an authorization identity.
begin;
create schema if not exists moderno_registro;
revoke all on schema moderno_registro from public, anon, authenticated;

create table moderno_registro.cuentas (
  contacto text primary key check (contacto = lower(btrim(contacto)) and length(contacto) <= 254),
  usuario uuid not null unique references auth.users(id) on delete cascade,
  acceso text not null unique check (acceso ~ '^[a-f0-9-]{36}@acceso[.]moderno[.]invalid$')
);
create table moderno_registro.dispositivos (
  usuario uuid not null references moderno_registro.cuentas(usuario) on delete cascade,
  huella bytea not null,
  primary key (usuario, huella)
);
create table moderno_registro.intentos (
  minuto timestamptz not null,
  clave text not null,
  total integer not null,
  primary key (minuto, clave)
);
alter table moderno_registro.cuentas enable row level security;
alter table moderno_registro.intentos enable row level security;
alter table moderno_registro.dispositivos enable row level security;
revoke all on all tables in schema moderno_registro from public, anon, authenticated;

create function moderno_registro.registrar_cuenta() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  correo text;
begin
  if new.raw_app_meta_data->'moderno_direct_signup' is distinct from 'true'::jsonb then
    return new;
  end if;
  if tg_op='UPDATE' and old.email like '%@acceso.moderno.invalid' and new.email not like '%@acceso.moderno.invalid' then
    delete from moderno_registro.cuentas where usuario=new.id;
    return new;
  end if;
  correo := lower(btrim(new.raw_app_meta_data->>'moderno_contact_email'));
  if correo is null or correo !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
     or correo like '%@acceso.moderno.invalid'
     or new.email is null or new.email !~ '^[a-f0-9-]{36}@acceso[.]moderno[.]invalid$' then
    raise exception 'Cuenta directa no válida' using errcode='22023';
  end if;
  insert into moderno_registro.cuentas(contacto, usuario, acceso) values(correo, new.id, new.email)
    on conflict (usuario) do update set contacto=excluded.contacto,acceso=excluded.acceso;
  return new;
end $$;
revoke all on function moderno_registro.registrar_cuenta() from public, anon, authenticated;
create trigger moderno_registro_cuenta
after insert or update of raw_app_meta_data, email on auth.users for each row execute function moderno_registro.registrar_cuenta();

-- These addresses are internal identifiers. Existing invitations retain their
-- links and still verify a real mailbox through the existing Auth flow.
alter table public.invitaciones
  add constraint app_invitacion_correo_entregable
  check (lower(btrim(email)) not like '%@acceso.moderno.invalid') not valid;

create function public.app_altas_directas_dispositivo(p_usuario uuid, p_dispositivo text) returns void
language sql security definer set search_path='' as $$
  insert into moderno_registro.dispositivos(usuario,huella)
    select c.usuario, sha256(convert_to(p_dispositivo,'UTF8'))
    from moderno_registro.cuentas c
    where c.usuario=p_usuario and p_dispositivo ~ '^[a-f0-9]{64}$'
    on conflict do nothing;
$$;
revoke all on function public.app_altas_directas_dispositivo(uuid,text) from public, anon, authenticated;
grant execute on function public.app_altas_directas_dispositivo(uuid,text) to service_role;

create function public.app_altas_directas_contexto(p_email text, p_accion text, p_dispositivo text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  momento timestamptz := date_trunc('minute', clock_timestamp());
  total integer;
  acceso text;
  correo_registrado boolean;
  correo_confirmado boolean;
  password_anterior boolean;
  solo_prueba_correo boolean;
  dispositivo_conocido boolean;
  max_por_contacto integer;
begin
  if p_email is null or length(p_email)>254 or p_email<>lower(btrim(p_email))
     or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
     or p_email like '%@acceso.moderno.invalid'
     or p_accion is null or p_accion not in ('signup','login','recovery') then
    raise exception 'Entrada no válida' using errcode='22023';
  end if;

  -- Return the throttle state so denied attempts can commit their counters.
  insert into moderno_registro.intentos(minuto, clave, total) values(momento, p_accion, 1)
    on conflict (minuto, clave) do update set total=moderno_registro.intentos.total+1
    where moderno_registro.intentos.total<300
    returning moderno_registro.intentos.total into total;
  if total is null then return jsonb_build_object('limited', true); end if;
  max_por_contacto := case p_accion when 'signup' then 4 when 'recovery' then 5 else 12 end;
  insert into moderno_registro.intentos(minuto, clave, total)
    values(momento, p_accion||':'||md5(p_email), 1)
    on conflict (minuto, clave) do update set total=moderno_registro.intentos.total+1
    where moderno_registro.intentos.total<max_por_contacto
    returning moderno_registro.intentos.total into total;
  if total is null then return jsonb_build_object('limited', true); end if;
  if total=1 and pg_try_advisory_xact_lock(634790) then
    delete from moderno_registro.intentos where minuto<momento-interval '10 minutes';
  end if;

  select c.acceso, exists(select 1 from moderno_registro.dispositivos d
    where d.usuario=c.usuario and d.huella=sha256(convert_to(p_dispositivo,'UTF8')))
    into acceso,dispositivo_conocido from moderno_registro.cuentas c
    join auth.users u on u.id=c.usuario and u.email=c.acceso
    where c.contacto=p_email;
  select true, u.email_confirmed_at is not null,
    u.email_confirmed_at is not null and coalesce(u.encrypted_password,'')<>'',
    u.raw_app_meta_data->'moderno_mailbox_proof'='true'::jsonb and coalesce(u.encrypted_password,'')=''
    into correo_registrado,correo_confirmado,password_anterior,solo_prueba_correo
    from auth.users u where u.email=p_email
    order by u.email_confirmed_at nulls last, u.created_at limit 1;
  return jsonb_build_object('login',acceso,'mailbox_registered',coalesce(correo_registrado,false),
    'already_verified',coalesce(correo_confirmado,false),'mailbox_proof_only',coalesce(solo_prueba_correo,false),
    'legacy_password',coalesce(password_anterior,false),'known_device',coalesce(dispositivo_conocido,false),'limited',false);
end $$;
revoke all on function public.app_altas_directas_contexto(text,text,text) from public, anon, authenticated;
grant execute on function public.app_altas_directas_contexto(text,text,text) to service_role;
commit;
