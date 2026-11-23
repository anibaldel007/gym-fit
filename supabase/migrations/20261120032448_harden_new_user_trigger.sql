-- =============================================================================
-- Fit IA — Solo las cuentas creadas por el flujo administrativo reciben perfil.
-- =============================================================================
-- Supabase Auth no permite escribir app_metadata desde el registro público.
-- Un signup anónimo (si estuviera habilitado) no obtiene perfil, rol ni acceso
-- a los datos del gimnasio. El script create-admin y el futuro panel de
-- usuarios asignan app_metadata.role desde el servidor.
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_full_name text;
begin
  v_role := new.raw_app_meta_data ->> 'role';

  if v_role is null or v_role not in ('admin', 'receptionist') then
    return new;
  end if;

  v_full_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.gym_users (id, full_name, role)
  values (
    new.id,
    coalesce(v_full_name, split_part(coalesce(new.email, 'usuario'), '@', 1)),
    v_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;
