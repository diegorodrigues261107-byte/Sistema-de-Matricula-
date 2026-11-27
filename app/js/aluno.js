import { badge, estadoOferta, h, opcoes, painelVazio } from './interface.js';

function inscricao(oferta, periodo, limitePrimeira, limiteOptativa) {
  if (oferta.opcao) {
    const cancelar = periodo.estado === 'aberto' ? `
      <button class="btn btn-outline-danger btn-sm" data-cancelar="${oferta.id}"
        aria-label="Cancelar matrícula em ${h(oferta.nome)}">Cancelar</button>` : '';
    return `${badge(opcoes[oferta.opcao], 'blue')}${cancelar}`;
  }

  if (periodo.estado !== 'aberto' || oferta.inscritos >= 60 || (limitePrimeira && limiteOptativa)) {
    return '';
  }

  return `<form class="enrollment-form" data-matricular="${oferta.id}">
    <label class="visually-hidden" for="opcao-${oferta.id}">Opção para ${h(oferta.nome)}</label>
    <select class="form-select form-select-sm" id="opcao-${oferta.id}" name="opcao" required>
      <option value="">Escolha a opção</option>
      <option value="primeira" ${limitePrimeira ? 'disabled' : ''}>Primeira opção</option>
      <option value="optativa" ${limiteOptativa ? 'disabled' : ''}>Optativa</option>
    </select>
    <button type="submit" class="btn btn-primary btn-sm" aria-label="Matricular em ${h(oferta.nome)}">Matricular</button>
  </form>`;
}

export function mostrarAluno(elemento, dados, { servico, executar }) {
  const { ofertas, periodo } = dados;
  if (!periodo) {
    elemento.innerHTML = painelVazio('Nenhum semestre disponível', 'Os semestres cadastrados pela secretaria aparecerão aqui.');
    return;
  }

  const selecionadas = ofertas.filter((oferta) => oferta.opcao && oferta.situacao !== 'cancelada');
  const primeiras = selecionadas.filter((oferta) => oferta.opcao === 'primeira').length;
  const optativas = selecionadas.length - primeiras;
  const creditos = selecionadas.reduce((total, oferta) => total + oferta.creditos, 0);

  elemento.innerHTML = `
    <div class="metrics">
      <div class="surface metric"><span>Primeira opção</span><strong>${primeiras}<small> / 4</small></strong></div>
      <div class="surface metric"><span>Optativas</span><strong>${optativas}<small> / 2</small></strong></div>
      <div class="surface metric"><span>Créditos selecionados</span><strong>${creditos}</strong></div>
    </div>
    <div class="section-heading">
      <div><h2>Disciplinas do semestre</h2>${ofertas.length ? `<p>${h(ofertas[0].curso)}</p>` : ''}</div>
      ${badge(`${ofertas.length} ${ofertas.length === 1 ? 'disciplina' : 'disciplinas'}`)}
    </div>
    ${ofertas.length ? `<div class="surface discipline-list">${ofertas.map((oferta) => `
      <article class="discipline-row">
        <div class="discipline-main">
          <span class="subject-code">${h(oferta.codigo)}</span>
          <div>
            <h3>${h(oferta.nome)}</h3>
            <p>${h(oferta.professor)} · ${oferta.creditos} créditos</p>
          </div>
        </div>
        <div class="discipline-status">
          ${estadoOferta(oferta, periodo)}
          <span class="text-secondary">${oferta.inscritos}/60 inscritos</span>
        </div>
        <div class="discipline-actions">
          ${inscricao(oferta, periodo, primeiras >= 4, optativas >= 2)}
        </div>
      </article>`).join('')}</div>`
      : painelVazio('Nenhuma oferta cadastrada', 'As disciplinas do seu curso aparecerão aqui quando a secretaria montar o currículo.')}`;

  elemento.querySelectorAll('form[data-matricular]').forEach((form) => {
    form.addEventListener('submit', (evento) => {
      evento.preventDefault();
      const opcao = new FormData(form).get('opcao');
      executar(() => servico.matricular(Number(form.dataset.matricular), opcao), 'Matrícula registrada.');
    });
  });

  elemento.querySelectorAll('[data-cancelar]').forEach((botao) => {
    botao.addEventListener('click', () => {
      if (!window.confirm('Cancelar sua matrícula nesta disciplina?')) return;
      executar(() => servico.cancelar(Number(botao.dataset.cancelar)), 'Matrícula cancelada.');
    });
  });
}
