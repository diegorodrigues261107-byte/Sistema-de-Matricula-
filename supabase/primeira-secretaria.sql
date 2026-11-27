-- Crie a primeira conta em Authentication > Users antes de executar.
do $$
declare
  v_email text := 'secretaria@exemplo.com';
  v_nome text := 'Secretaria acadêmica';
  v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(v_email);
  if not found then
    raise exception 'Crie a conta % no Supabase Auth primeiro.', v_email;
  end if;

  insert into matriculas.perfis (id, nome, papel)
  values (v_id, v_nome, 'secretaria');
end;
$$;
