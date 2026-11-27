begin;

create schema matriculas;
revoke all on schema matriculas from public, anon, authenticated;

create type matriculas.papel as enum ('aluno', 'professor', 'secretaria');
create type matriculas.opcao as enum ('primeira', 'optativa');
create type matriculas.situacao as enum ('pendente', 'ativa', 'cancelada');
create type matriculas.tipo_evento as enum ('atualizacao', 'fechamento');

create table matriculas.cursos (
  id bigint generated always as identity primary key,
  nome text not null unique check (length(trim(nome)) between 1 and 120),
  creditos integer not null check (creditos > 0)
);

create table matriculas.perfis (
  id uuid primary key references auth.users (id),
  nome text not null check (length(trim(nome)) between 1 and 120),
  papel matriculas.papel not null,
  curso_id bigint references matriculas.cursos (id),
  check ((papel = 'aluno') = (curso_id is not null))
);

create table matriculas.disciplinas (
  id bigint generated always as identity primary key,
  curso_id bigint not null references matriculas.cursos (id),
  codigo text not null unique check (length(trim(codigo)) between 1 and 24),
  nome text not null check (length(trim(nome)) between 1 and 120),
  creditos integer not null check (creditos > 0)
);

create table matriculas.semestres (
  id bigint generated always as identity primary key,
  nome text not null unique check (length(trim(nome)) between 1 and 40),
  inicio timestamptz not null,
  fim timestamptz not null,
  fechado_em timestamptz,
  check (inicio < fim),
  check (fechado_em >= fim)
);

create table matriculas.ofertas (
  id bigint generated always as identity primary key,
  semestre_id bigint not null references matriculas.semestres (id),
  disciplina_id bigint not null references matriculas.disciplinas (id),
  professor_id uuid not null references matriculas.perfis (id),
  situacao matriculas.situacao not null default 'pendente',
  unique (semestre_id, disciplina_id)
);

create table matriculas.inscricoes (
  aluno_id uuid not null references matriculas.perfis (id),
  oferta_id bigint not null references matriculas.ofertas (id),
  opcao matriculas.opcao not null,
  criada_em timestamptz not null default now(),
  primary key (aluno_id, oferta_id)
);

create index inscricoes_por_oferta on matriculas.inscricoes (oferta_id);
create index ofertas_por_professor on matriculas.ofertas (professor_id, semestre_id);

create table matriculas.eventos_cobranca (
  id bigint generated always as identity primary key,
  aluno_id uuid not null references matriculas.perfis (id),
  semestre_id bigint not null references matriculas.semestres (id),
  tipo matriculas.tipo_evento not null,
  disciplinas jsonb not null,
  criado_em timestamptz not null default now(),
  recebido_em timestamptz
);

create index eventos_por_semestre on matriculas.eventos_cobranca (semestre_id, id desc);
create unique index um_fechamento_por_aluno
  on matriculas.eventos_cobranca (semestre_id, aluno_id) where tipo = 'fechamento';

alter table matriculas.cursos enable row level security;
alter table matriculas.perfis enable row level security;
alter table matriculas.disciplinas enable row level security;
alter table matriculas.semestres enable row level security;
alter table matriculas.ofertas enable row level security;
alter table matriculas.inscricoes enable row level security;
alter table matriculas.eventos_cobranca enable row level security;

create function matriculas.exigir_papel(p_papel matriculas.papel)
returns matriculas.perfis
language plpgsql stable set search_path = ''
as $$
declare
  v_perfil matriculas.perfis;
begin
  select * into v_perfil from matriculas.perfis where id = auth.uid();
  if v_perfil.papel is distinct from p_papel then
    raise exception using errcode = '42501', message = 'Seu perfil não tem acesso a esta operação.';
  end if;
  return v_perfil;
end;
$$;

create function matriculas.publicar_cobranca(
  p_aluno uuid, p_semestre bigint, p_tipo matriculas.tipo_evento
)
returns void
language plpgsql set search_path = ''
as $$
declare
  v_evento bigint;
begin
  insert into matriculas.eventos_cobranca (aluno_id, semestre_id, tipo, disciplinas)
  select p_aluno, p_semestre, p_tipo,
    coalesce(jsonb_agg(jsonb_build_object(
      'oferta_id', o.id, 'codigo', d.codigo, 'nome', d.nome,
      'creditos', d.creditos, 'opcao', i.opcao
    ) order by d.codigo), '[]'::jsonb)
  from matriculas.inscricoes i
  join matriculas.ofertas o on o.id = i.oferta_id
  join matriculas.disciplinas d on d.id = o.disciplina_id
  where i.aluno_id = p_aluno and o.semestre_id = p_semestre
    and (p_tipo = 'atualizacao' or o.situacao = 'ativa')
  returning id into v_evento;

  perform pg_notify('matriculas_cobrancas', v_evento::text);
end;
$$;

create function matriculas.encerrar(p_semestre bigint)
returns boolean
language plpgsql set search_path = ''
as $$
declare
  v_periodo matriculas.semestres;
  v_aluno uuid;
begin
  select * into strict v_periodo from matriculas.semestres
  where id = p_semestre for update;

  if v_periodo.fechado_em is not null or clock_timestamp() < v_periodo.fim then
    return false;
  end if;

  update matriculas.ofertas o
  set situacao = case when (
    select count(*) from matriculas.inscricoes i where i.oferta_id = o.id
  ) >= 3 then 'ativa'::matriculas.situacao else 'cancelada'::matriculas.situacao end
  where o.semestre_id = p_semestre;

  -- Inclui quem ficou sem disciplinas ativas para substituir a seleção provisória.
  for v_aluno in
    select distinct e.aluno_id from matriculas.eventos_cobranca e
    where e.semestre_id = p_semestre and e.tipo = 'atualizacao'
  loop
    perform matriculas.publicar_cobranca(v_aluno, p_semestre, 'fechamento');
  end loop;

  update matriculas.semestres set fechado_em = clock_timestamp() where id = p_semestre;
  return true;
end;
$$;

create function matriculas.encerrar_vencidos()
returns void
language plpgsql set search_path = ''
as $$
declare
  v_semestre bigint;
begin
  for v_semestre in
    select id from matriculas.semestres
    where fechado_em is null and fim <= statement_timestamp()
    order by id for update skip locked
  loop
    perform matriculas.encerrar(v_semestre);
  end loop;
end;
$$;

create function public.meu_perfil()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select to_jsonb(p) from matriculas.perfis p where p.id = auth.uid();
$$;

create function matriculas.semestre_selecionado(p_semestre bigint)
returns bigint
language sql stable set search_path = ''
as $$
  select id from matriculas.semestres
  where p_semestre is null or id = p_semestre
  order by
    case when statement_timestamp() >= inicio and statement_timestamp() < fim then 0
         when inicio > statement_timestamp() then 1 else 2 end,
    case when inicio > statement_timestamp() then inicio end asc nulls last,
    inicio desc, id desc
  limit 1;
$$;

create function matriculas.resumo_periodos(p_semestre bigint)
returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'semestres', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome)
      order by inicio desc, id desc) from matriculas.semestres), '[]'::jsonb),
    'periodo', (select to_jsonb(s) || jsonb_build_object('estado', case
      when s.fechado_em is not null then 'encerrado'
      when statement_timestamp() >= s.fim then 'aguardando'
      when statement_timestamp() < s.inicio then 'futuro'
      else 'aberto' end)
      from matriculas.semestres s where s.id = p_semestre)
  );
$$;

create view matriculas.detalhes_ofertas as
select o.id, o.semestre_id, o.disciplina_id, o.professor_id, o.situacao,
  d.curso_id, d.codigo, d.nome, d.creditos, p.nome as professor, c.nome as curso,
  (select count(*)::integer from matriculas.inscricoes i where i.oferta_id = o.id) as inscritos
from matriculas.ofertas o
join matriculas.disciplinas d on d.id = o.disciplina_id
join matriculas.perfis p on p.id = o.professor_id
join matriculas.cursos c on c.id = d.curso_id;

create function public.painel_aluno(p_semestre bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_perfil matriculas.perfis := matriculas.exigir_papel('aluno');
  v_semestre bigint := matriculas.semestre_selecionado(p_semestre);
  v_ofertas jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(o) - 'professor_id' || jsonb_build_object('opcao', i.opcao)
    order by o.nome, o.id), '[]'::jsonb) into v_ofertas
  from matriculas.detalhes_ofertas o
  left join matriculas.inscricoes i on i.oferta_id = o.id and i.aluno_id = v_perfil.id
  where o.semestre_id = v_semestre and o.curso_id = v_perfil.curso_id;

  return matriculas.resumo_periodos(v_semestre) || jsonb_build_object('ofertas', v_ofertas);
end;
$$;

create function public.alterar_matricula(p_oferta bigint, p_opcao text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_aluno matriculas.perfis := matriculas.exigir_papel('aluno');
  v_periodo matriculas.semestres;
  v_oferta matriculas.ofertas;
  v_total integer;
  v_opcao matriculas.opcao := p_opcao::matriculas.opcao;
  v_agora timestamptz;
begin
  -- A ordem dos bloqueios permite fechar o semestre sem concorrer com inscrições.
  select s.* into v_periodo
  from matriculas.semestres s
  join matriculas.ofertas o on o.semestre_id = s.id
  where o.id = p_oferta for share of s;

  if not found then
    raise exception 'Oferta não encontrada.';
  end if;

  select * into v_aluno from matriculas.perfis where id = v_aluno.id for update;
  select * into v_oferta from matriculas.ofertas where id = p_oferta for update;

  v_agora := clock_timestamp();
  if v_periodo.fechado_em is not null
    or v_agora < v_periodo.inicio or v_agora >= v_periodo.fim then
    raise exception 'A matrícula só pode ser alterada durante o período de inscrições.';
  end if;

  if v_aluno.papel is distinct from 'aluno' or not exists (
    select 1 from matriculas.disciplinas
    where id = v_oferta.disciplina_id and curso_id = v_aluno.curso_id
  ) then
    raise exception using errcode = '42501', message = 'Esta disciplina não pertence ao seu curso.';
  end if;

  if p_opcao is null then
    delete from matriculas.inscricoes where aluno_id = v_aluno.id and oferta_id = p_oferta;
    if not found then
      return;
    end if;
  else
    if exists (select 1 from matriculas.inscricoes
      where aluno_id = v_aluno.id and oferta_id = p_oferta) then
      raise exception 'Você já está inscrito nesta disciplina.';
    end if;

    select count(*) into v_total
    from matriculas.inscricoes i
    join matriculas.ofertas o on o.id = i.oferta_id
    where i.aluno_id = v_aluno.id and i.opcao = v_opcao and o.semestre_id = v_periodo.id;

    if p_opcao = 'primeira' and v_total >= 4 then
      raise exception 'O limite é de 4 disciplinas de primeira opção por semestre.';
    elsif p_opcao = 'optativa' and v_total >= 2 then
      raise exception 'O limite é de 2 disciplinas optativas por semestre.';
    end if;

    if (select count(*) from matriculas.inscricoes where oferta_id = p_oferta) >= 60 then
      raise exception 'A disciplina atingiu o limite de 60 alunos.';
    end if;

    insert into matriculas.inscricoes (aluno_id, oferta_id, opcao)
    values (v_aluno.id, p_oferta, v_opcao);
  end if;

  perform matriculas.publicar_cobranca(v_aluno.id, v_periodo.id, 'atualizacao');
end;
$$;

create function public.painel_professor(p_semestre bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_perfil matriculas.perfis := matriculas.exigir_papel('professor');
  v_semestre bigint := matriculas.semestre_selecionado(p_semestre);
  v_ofertas jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('alunos', (
    select coalesce(jsonb_agg(jsonb_build_object('nome', p.nome, 'opcao', i.opcao)
      order by p.nome, p.id), '[]'::jsonb)
    from matriculas.inscricoes i
    join matriculas.perfis p on p.id = i.aluno_id
    where i.oferta_id = o.id and o.situacao <> 'cancelada'
  )) order by o.nome, o.id), '[]'::jsonb)
  into v_ofertas from matriculas.detalhes_ofertas o
  where o.semestre_id = v_semestre and o.professor_id = v_perfil.id;

  return matriculas.resumo_periodos(v_semestre) || jsonb_build_object('ofertas', v_ofertas);
end;
$$;

create function public.painel_secretaria(p_semestre bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_semestre bigint := matriculas.semestre_selecionado(p_semestre);
begin
  perform matriculas.exigir_papel('secretaria');
  return matriculas.resumo_periodos(v_semestre) || jsonb_build_object(
    'ofertas', coalesce((select jsonb_agg(to_jsonb(o) order by o.nome, o.id)
      from matriculas.detalhes_ofertas o where o.semestre_id = v_semestre), '[]'::jsonb),
    'cursos', coalesce((select jsonb_agg(to_jsonb(c) order by c.nome)
      from matriculas.cursos c), '[]'::jsonb),
    'disciplinas', coalesce((select jsonb_agg(to_jsonb(d) order by d.nome, d.id)
      from matriculas.disciplinas d), '[]'::jsonb),
    'pessoas', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('email', u.email)
      order by p.nome, p.id)
      from matriculas.perfis p join auth.users u on u.id = p.id
      where p.papel in ('aluno', 'professor')), '[]'::jsonb),
    'eventos', coalesce((select jsonb_agg(to_jsonb(e) order by e.id desc) from (
      select e.id, e.tipo, e.criado_em, e.recebido_em, e.disciplinas, p.nome as aluno
      from matriculas.eventos_cobranca e join matriculas.perfis p on p.id = e.aluno_id
      where e.semestre_id = v_semestre order by e.id desc limit 20
    ) e), '[]'::jsonb)
  );
end;
$$;

create function public.salvar_curso(p_id bigint, p_nome text, p_creditos integer)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_id bigint;
begin
  perform matriculas.exigir_papel('secretaria');
  if p_id is null then
    insert into matriculas.cursos (nome, creditos) values (trim(p_nome), p_creditos) returning id into v_id;
  else
    update matriculas.cursos set nome = trim(p_nome), creditos = p_creditos
    where id = p_id returning id into strict v_id;
  end if;
  return v_id;
end;
$$;

create function public.salvar_disciplina(
  p_id bigint, p_curso bigint, p_codigo text, p_nome text, p_creditos integer
)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_disciplina matriculas.disciplinas;
begin
  perform matriculas.exigir_papel('secretaria');
  if p_id is null then
    insert into matriculas.disciplinas (curso_id, codigo, nome, creditos)
    values (p_curso, upper(trim(p_codigo)), trim(p_nome), p_creditos)
    returning * into v_disciplina;
  else
    select * into strict v_disciplina from matriculas.disciplinas where id = p_id for update;
    if p_curso is distinct from v_disciplina.curso_id and exists (
      select 1 from matriculas.ofertas where disciplina_id = p_id
    ) then
      raise exception 'O curso de uma disciplina com ofertas cadastradas não pode ser alterado.';
    end if;

    update matriculas.disciplinas
    set curso_id = p_curso, codigo = upper(trim(p_codigo)), nome = trim(p_nome), creditos = p_creditos
    where id = p_id;
  end if;
  return v_disciplina.id;
end;
$$;

create function public.salvar_pessoa(
  p_email text, p_nome text, p_papel text, p_curso bigint
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_perfil matriculas.perfis;
begin
  perform matriculas.exigir_papel('secretaria');
  if p_papel is null or p_papel not in ('aluno', 'professor') then
    raise exception 'Escolha o perfil de aluno ou professor.';
  end if;

  -- O bloqueio em auth.users também serializa dois cadastros para o mesmo e-mail.
  select id into v_id from auth.users
  where lower(email) = lower(trim(p_email)) for no key update;
  if not found then
    raise exception 'Crie primeiro uma conta com este e-mail no Supabase Auth.';
  end if;

  select * into v_perfil from matriculas.perfis where id = v_id for update;
  if v_perfil.papel = 'secretaria' then
    raise exception 'O perfil de secretaria é gerenciado fora deste painel.';
  end if;

  if (v_perfil.papel::text is distinct from p_papel or v_perfil.curso_id is distinct from p_curso)
    and (exists (select 1 from matriculas.inscricoes where aluno_id = v_id)
      or exists (select 1 from matriculas.ofertas where professor_id = v_id)) then
    raise exception 'Este perfil possui vínculos em turmas. Apenas o nome pode ser atualizado.';
  end if;

  insert into matriculas.perfis (id, nome, papel, curso_id)
  values (v_id, trim(p_nome), p_papel::matriculas.papel, p_curso)
  on conflict (id) do update set nome = excluded.nome, papel = excluded.papel, curso_id = excluded.curso_id;
  return v_id;
end;
$$;

create function public.salvar_semestre(p_id bigint, p_nome text, p_inicio timestamptz, p_fim timestamptz)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_periodo matriculas.semestres;
begin
  perform matriculas.exigir_papel('secretaria');
  if p_id is not null then
    select * into strict v_periodo from matriculas.semestres where id = p_id for update;
    if v_periodo.inicio <= clock_timestamp() then
      raise exception 'O período só pode ser editado antes da abertura.';
    end if;
  end if;

  if p_inicio is null or p_fim is null or p_inicio <= clock_timestamp() or p_fim <= p_inicio then
    raise exception 'Informe uma abertura futura e um encerramento posterior à abertura.';
  end if;

  if p_id is null then
    insert into matriculas.semestres (nome, inicio, fim)
    values (trim(p_nome), p_inicio, p_fim) returning * into v_periodo;
  else
    update matriculas.semestres set nome = trim(p_nome), inicio = p_inicio, fim = p_fim where id = p_id;
  end if;

  return v_periodo.id;
end;
$$;

create function public.salvar_oferta(p_id bigint, p_semestre bigint, p_disciplina bigint, p_professor uuid)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_periodo matriculas.semestres;
  v_id bigint;
begin
  perform matriculas.exigir_papel('secretaria');
  select * into strict v_periodo from matriculas.semestres where id = p_semestre for update;
  if v_periodo.inicio <= clock_timestamp() then
    raise exception 'O currículo só pode ser alterado antes da abertura do período.';
  end if;

  perform 1 from matriculas.disciplinas where id = p_disciplina for share;
  if not found then
    raise exception 'Selecione uma disciplina do cadastro.';
  end if;
  perform 1 from matriculas.perfis where id = p_professor and papel = 'professor' for share;
  if not found then
    raise exception 'Selecione um professor cadastrado.';
  end if;

  if p_id is null then
    insert into matriculas.ofertas (semestre_id, disciplina_id, professor_id)
    values (p_semestre, p_disciplina, p_professor) returning id into v_id;
  else
    update matriculas.ofertas set disciplina_id = p_disciplina, professor_id = p_professor
    where id = p_id and semestre_id = p_semestre returning id into strict v_id;
  end if;
  return v_id;
end;
$$;

create function public.remover_oferta(p_oferta bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_periodo matriculas.semestres;
begin
  perform matriculas.exigir_papel('secretaria');
  select s.* into strict v_periodo from matriculas.semestres s
  join matriculas.ofertas o on o.semestre_id = s.id where o.id = p_oferta for update of s;

  if v_periodo.inicio <= clock_timestamp() then
    raise exception 'O currículo só pode ser alterado antes da abertura do período.';
  end if;

  delete from matriculas.ofertas where id = p_oferta and semestre_id = v_periodo.id;
end;
$$;

create function public.encerrar_semestre(p_semestre bigint)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform matriculas.exigir_papel('secretaria');
  return matriculas.encerrar(p_semestre);
end;
$$;

create function public.listar_eventos_cobranca()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(e) order by e.id), '[]'::jsonb)
  from (select * from matriculas.eventos_cobranca
    where recebido_em is null order by id limit 100) e;
$$;

create function public.confirmar_evento_cobranca(p_evento bigint)
returns void
language sql security definer set search_path = ''
as $$
  update matriculas.eventos_cobranca set recebido_em = statement_timestamp()
  where id = p_evento and recebido_em is null;
$$;

revoke all on all tables in schema matriculas from public, anon, authenticated;
revoke all on all functions in schema matriculas from public, anon, authenticated;
revoke all on function public.listar_eventos_cobranca(), public.confirmar_evento_cobranca(bigint) from public, anon, authenticated;
grant execute on function public.listar_eventos_cobranca(), public.confirmar_evento_cobranca(bigint) to service_role;

revoke all on function public.meu_perfil(), public.painel_aluno(bigint),
  public.painel_professor(bigint), public.painel_secretaria(bigint),
  public.alterar_matricula(bigint, text), public.salvar_curso(bigint, text, integer),
  public.salvar_disciplina(bigint, bigint, text, text, integer),
  public.salvar_pessoa(text, text, text, bigint),
  public.salvar_semestre(bigint, text, timestamptz, timestamptz),
  public.salvar_oferta(bigint, bigint, bigint, uuid), public.remover_oferta(bigint),
  public.encerrar_semestre(bigint) from public, anon, authenticated;

grant execute on function public.meu_perfil(), public.painel_aluno(bigint),
  public.painel_professor(bigint), public.painel_secretaria(bigint),
  public.alterar_matricula(bigint, text), public.salvar_curso(bigint, text, integer),
  public.salvar_disciplina(bigint, bigint, text, text, integer),
  public.salvar_pessoa(text, text, text, bigint),
  public.salvar_semestre(bigint, text, timestamptz, timestamptz),
  public.salvar_oferta(bigint, bigint, bigint, uuid), public.remover_oferta(bigint),
  public.encerrar_semestre(bigint) to authenticated;

commit;
