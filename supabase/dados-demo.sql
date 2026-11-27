-- Use em um ambiente de demonstração, após a migração principal.
-- Crie primeiro as seis contas abaixo no Supabase Auth, com senhas próprias.
begin;

do $$
declare
  v_curso bigint;
  v_aberto bigint;
  v_futuro bigint;
  v_professor uuid;
begin
  if (select count(*) from auth.users where email in (
    'secretaria@exemplo.com', 'professor@exemplo.com', 'professora@exemplo.com',
    'aluno1@exemplo.com', 'aluno2@exemplo.com', 'aluno3@exemplo.com'
  )) <> 6 then
    raise exception 'Crie as seis contas de demonstração no Supabase Auth antes de executar este script.';
  end if;

  insert into matriculas.cursos (nome, creditos)
  values ('Engenharia de Software', 240) returning id into v_curso;

  insert into matriculas.perfis (id, nome, papel, curso_id)
  select u.id, dados.nome, dados.papel::matriculas.papel,
    case when dados.papel = 'aluno' then v_curso end
  from (values
    ('secretaria@exemplo.com', 'Secretaria acadêmica', 'secretaria'),
    ('professor@exemplo.com', 'Rafael Lima', 'professor'),
    ('professora@exemplo.com', 'Clara Alves', 'professor'),
    ('aluno1@exemplo.com', 'Ana Ribeiro', 'aluno'),
    ('aluno2@exemplo.com', 'Bruno Torres', 'aluno'),
    ('aluno3@exemplo.com', 'Camila Souza', 'aluno')
  ) dados(email, nome, papel)
  join auth.users u on u.email = dados.email
  on conflict (id) do nothing;

  select id into v_professor from auth.users where email = 'professor@exemplo.com';

  insert into matriculas.disciplinas (curso_id, codigo, nome, creditos) values
    (v_curso, 'DIW', 'Desenvolvimento de Interfaces Web', 4),
    (v_curso, 'AED', 'Algoritmos e Estruturas de Dados', 4),
    (v_curso, 'BDI', 'Banco de Dados I', 4),
    (v_curso, 'IHC', 'Interação Humano-Computador', 4),
    (v_curso, 'APS', 'Arquitetura e Projeto de Software', 4),
    (v_curso, 'EST', 'Estatística Aplicada', 4),
    (v_curso, 'EMP', 'Empreendedorismo', 2),
    (v_curso, 'ETI', 'Ética e Tecnologia', 2);

  insert into matriculas.semestres (nome, inicio, fim)
  values ('Semestre de demonstração', now() - interval '1 day', now() + interval '7 days')
  returning id into v_aberto;

  insert into matriculas.semestres (nome, inicio, fim)
  values ('Próximo semestre', now() + interval '30 days', now() + interval '37 days')
  returning id into v_futuro;

  insert into matriculas.ofertas (semestre_id, disciplina_id, professor_id)
  select v_aberto, d.id,
    case when d.codigo in ('BDI', 'EST', 'ETI')
      then (select id from auth.users where email = 'professora@exemplo.com')
      else v_professor end
  from matriculas.disciplinas d where d.curso_id = v_curso;

  insert into matriculas.ofertas (semestre_id, disciplina_id, professor_id)
  select v_futuro, id, v_professor from matriculas.disciplinas where codigo = 'DIW';
end;
$$;

commit;
