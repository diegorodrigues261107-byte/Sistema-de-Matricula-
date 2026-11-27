import {
  badge, campoSelect, campoTexto, dataParaCampo, estadoOferta, formatarData, h, painelVazio, papeis, tabela,
} from './interface.js';

const abas = {
  curriculo: 'Currículo',
  cadastros: 'Cadastros',
  cobrancas: 'Cobranças',
};

function botao(texto, acao, id = '', classe = 'outline-primary') {
  return `<button type="button" class="btn btn-${classe} btn-sm" data-acao="${h(acao)}"
    data-id="${h(id)}">${h(texto)}</button>`;
}

function cabecalho(titulo, acoes = '') {
  return `<div class="section-heading"><h2>${h(titulo)}</h2><div class="button-group">${acoes}</div></div>`;
}

function curriculo({ ofertas, periodo, disciplinas, pessoas }) {
  let acoes = botao('Novo semestre', 'semestre', '', 'primary');
  if (!periodo) {
    return cabecalho('Currículo semestral', acoes)
      + painelVazio('Nenhum semestre cadastrado', 'Crie um semestre para informar o período de matrículas e montar o currículo.');
  }

  const editavel = periodo.estado === 'futuro';
  const temProfessor = pessoas.some(({ papel }) => papel === 'professor');
  const podeCriarOferta = disciplinas.length > ofertas.length && temProfessor;
  if (editavel) {
    acoes = botao('Editar período', 'semestre', periodo.id) + acoes;
    if (podeCriarOferta) acoes += botao('Adicionar oferta', 'oferta');
  }
  if (periodo.estado === 'aguardando') acoes += botao('Apurar matrículas', 'encerrar');

  return cabecalho('Currículo semestral', acoes)
    + (ofertas.length ? tabela(['Disciplina', 'Curso', 'Professor', 'Inscrições', 'Situação', 'Ações'], ofertas.map((oferta) => `
        <tr>
          <th scope="row">${h(oferta.nome)}<small class="cell-note">${h(oferta.codigo)}</small></th>
          <td>${h(oferta.curso)}</td><td>${h(oferta.professor)}</td>
          <td>${oferta.inscritos}/60</td><td>${estadoOferta(oferta, periodo)}</td>
          <td><div class="button-group">${editavel ? botao('Editar', 'oferta', oferta.id)
            + botao('Remover', 'remover', oferta.id, 'outline-danger') : '—'}</div></td>
        </tr>`), 'Ofertas do semestre')
      : painelVazio('Nenhuma oferta neste currículo', editavel && !podeCriarOferta
        ? 'Cadastre pelo menos uma disciplina e um professor na aba Cadastros para montar o currículo.'
        : 'As ofertas vinculam as disciplinas do curso aos professores deste semestre.'));
}

function cadastros({ cursos, disciplinas, pessoas }) {
  return `
    ${cabecalho('Cursos', botao('Novo curso', 'curso', '', 'primary'))}
    ${cursos.length ? tabela(['Nome', 'Créditos', 'Ações'], cursos.map((curso) => `
      <tr><th scope="row">${h(curso.nome)}</th><td>${curso.creditos}</td><td>${botao('Editar', 'curso', curso.id)}</td></tr>`),
  'Cursos cadastrados') : painelVazio('Nenhum curso cadastrado', 'Crie o curso e informe sua carga em créditos.')}
    ${cabecalho('Disciplinas', cursos.length ? botao('Nova disciplina', 'disciplina', '', 'primary') : '')}
    ${disciplinas.length ? tabela(['Código', 'Nome', 'Curso', 'Créditos', 'Ações'], disciplinas.map((disciplina) => `
      <tr><th scope="row">${h(disciplina.codigo)}</th><td>${h(disciplina.nome)}</td>
        <td>${h(cursos.find(({ id }) => id === disciplina.curso_id)?.nome)}</td>
        <td>${disciplina.creditos}</td><td>${botao('Editar', 'disciplina', disciplina.id)}</td></tr>`),
  'Disciplinas cadastradas') : painelVazio('Nenhuma disciplina cadastrada', 'Registre as disciplinas que compõem cada curso.')}
    ${cabecalho('Alunos e professores', botao('Vincular conta', 'pessoa', '', 'primary'))}
    ${pessoas.length ? tabela(['Nome', 'E-mail', 'Perfil', 'Ações'], pessoas.map((pessoa) => `
      <tr><th scope="row">${h(pessoa.nome)}</th><td>${h(pessoa.email)}</td>
        <td>${badge(papeis[pessoa.papel])}</td><td>${botao('Editar', 'pessoa', pessoa.id)}</td></tr>`),
  'Pessoas cadastradas') : painelVazio('Nenhum aluno ou professor vinculado', 'Vincule uma conta do Supabase Auth ao perfil acadêmico.')}`;
}

function cobrancas({ eventos }) {
  return `${cabecalho('Notificações de cobrança')}
    ${eventos.length ? tabela(['Evento', 'Aluno', 'Disciplinas', 'Envio', 'Recebimento'], eventos.map((evento) => `
      <tr><th scope="row">${evento.tipo === 'fechamento' ? 'Fechamento' : 'Seleção provisória'}</th>
        <td>${h(evento.aluno)}</td><td>${h(evento.disciplinas.map(({ codigo }) => codigo).join(', ') || '—')}</td>
        <td>${formatarData(evento.criado_em)}</td>
        <td>${evento.recebido_em ? badge('Recebida', 'good') : badge('Pendente', 'warning')}</td>
      </tr>`), 'Últimas 20 notificações de cobrança')
    : painelVazio('Nenhuma notificação neste semestre', 'As alterações de matrícula e o fechamento geram notificações para cobranças.')}`;
}

function formulario(acao, id, dados, servico) {
  const { cursos, disciplinas, pessoas, ofertas, periodo } = dados;
  const listaCursos = cursos.map(({ id: cursoId, nome }) => [cursoId, nome]);

  switch (acao) {
    case 'curso': {
      const registro = cursos.find((curso) => curso.id === id);
      return {
        titulo: registro ? 'Editar curso' : 'Novo curso',
        campos: campoTexto('nome', 'Nome do curso', registro?.nome)
          + campoTexto('creditos', 'Créditos', registro?.creditos, { tipo: 'number', max: 2_147_483_647 }),
        salvar: (form) => servico.salvarCurso(id, form.get('nome'), Number(form.get('creditos'))),
      };
    }
    case 'disciplina': {
      const registro = disciplinas.find((disciplina) => disciplina.id === id);
      return {
        titulo: registro ? 'Editar disciplina' : 'Nova disciplina',
        campos: campoSelect('curso', 'Curso', listaCursos, registro?.curso_id)
          + campoTexto('codigo', 'Código', registro?.codigo, { max: 24 })
          + campoTexto('nome', 'Nome da disciplina', registro?.nome)
          + campoTexto('creditos', 'Créditos', registro?.creditos, { tipo: 'number', max: 2_147_483_647 }),
        salvar: (form) => servico.salvarDisciplina(
          id, Number(form.get('curso')), form.get('codigo'), form.get('nome'), Number(form.get('creditos')),
        ),
      };
    }
    case 'pessoa': {
      const registro = pessoas.find((pessoa) => pessoa.id === id);
      return {
        titulo: registro ? 'Editar perfil acadêmico' : 'Vincular conta',
        ajuda: registro ? '' : 'A conta deve existir no Supabase Auth antes de ser vinculada.',
        campos: campoTexto('email', 'E-mail da conta', registro?.email, {
          tipo: 'email', max: 254, desabilitado: Boolean(registro),
        }) + campoTexto('nome', 'Nome completo', registro?.nome)
          + campoSelect('papel', 'Perfil', [['aluno', 'Aluno'], ['professor', 'Professor']], registro?.papel)
          + campoSelect('curso', 'Curso do aluno', listaCursos, registro?.curso_id),
        preparar: (form) => {
          const papel = form.elements.papel;
          const curso = form.elements.curso;
          const ajustarCurso = () => {
            curso.disabled = papel.value !== 'aluno';
            curso.parentElement.hidden = curso.disabled;
          };
          papel.addEventListener('change', ajustarCurso);
          ajustarCurso();
        },
        salvar: (form) => servico.salvarPessoa(
          form.get('email'), form.get('nome'), form.get('papel'),
          form.get('papel') === 'aluno' ? Number(form.get('curso')) : null,
        ),
      };
    }
    case 'semestre':
      return {
        titulo: id ? 'Editar período de matrículas' : 'Novo semestre',
        ajuda: 'Informe os horários no fuso deste dispositivo. O currículo pode ser editado até a abertura.',
        campos: campoTexto('nome', 'Nome do semestre', id ? periodo.nome : '', { max: 40 })
          + campoTexto('inicio', 'Abertura', dataParaCampo(id ? periodo.inicio : null), { tipo: 'datetime-local' })
          + campoTexto('fim', 'Encerramento', dataParaCampo(id ? periodo.fim : null), { tipo: 'datetime-local' }),
        salvar: (form) => servico.salvarSemestre(
          id, form.get('nome'), new Date(form.get('inicio')).toISOString(), new Date(form.get('fim')).toISOString(),
        ),
        selecionarSemestre: true,
      };
    case 'oferta': {
      const registro = ofertas.find((oferta) => oferta.id === id);
      const disponiveis = disciplinas.filter((disciplina) =>
        !ofertas.some((oferta) => oferta.id !== id && oferta.disciplina_id === disciplina.id));
      return {
        titulo: registro ? 'Editar oferta' : 'Adicionar oferta',
        campos: campoSelect('disciplina', 'Disciplina', disponiveis.map((disciplina) => [
          disciplina.id, `${disciplina.codigo} · ${disciplina.nome}`,
        ]), registro?.disciplina_id)
          + campoSelect('professor', 'Professor', pessoas.filter(({ papel }) => papel === 'professor')
            .map((pessoa) => [pessoa.id, pessoa.nome]), registro?.professor_id),
        salvar: (form) => servico.salvarOferta(id, periodo.id, Number(form.get('disciplina')), form.get('professor')),
      };
    }
  }
}

export function mostrarSecretaria(elemento, dados, contexto) {
  const { aba, mudarAba, servico, executar, editar } = contexto;

  elemento.innerHTML = `
    <nav class="dashboard-nav" aria-label="Seções da secretaria">
      ${Object.entries(abas).map(([id, titulo]) => `<button type="button" data-aba="${id}"
        class="nav-button" aria-pressed="${id === aba}">${titulo}</button>`).join('')}
    </nav>
    ${{ curriculo, cadastros, cobrancas }[aba](dados)}`;

  elemento.querySelectorAll('[data-aba]').forEach((botao) => {
    botao.addEventListener('click', () => mudarAba(botao.dataset.aba));
  });

  elemento.querySelectorAll('[data-acao]').forEach((botao) => {
    botao.addEventListener('click', () => {
      const { acao, id: valor } = botao.dataset;
      const id = valor ? (acao === 'pessoa' ? valor : Number(valor)) : null;

      if (acao === 'remover') {
        if (window.confirm('Remover esta oferta do currículo?')) {
          executar(() => servico.removerOferta(id), 'Oferta removida.');
        }
        return;
      }

      if (acao === 'encerrar') {
        if (window.confirm('Apurar as matrículas e confirmar o currículo do semestre?')) {
          executar(() => servico.encerrarPeriodo(dados.periodo.id), 'Apuração concluída.');
        }
        return;
      }

      editar(formulario(acao, id, dados, servico));
    });
  });
}
