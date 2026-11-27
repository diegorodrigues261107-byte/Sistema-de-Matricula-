import { estadoOferta, h, opcoes, painelVazio, tabela } from './interface.js';

export function mostrarProfessor(elemento, { ofertas, periodo }) {
  elemento.innerHTML = `
    <div class="section-heading"><h2>Minhas turmas</h2></div>
    ${ofertas.length ? `<div class="roster-list">${ofertas.map((oferta) => `
      <details class="surface roster">
        <summary>
          <span class="subject-code">${h(oferta.codigo)}</span>
          <span>
            <strong>${h(oferta.nome)}</strong>
            <small>${h(oferta.curso)} · ${oferta.alunos.length} matriculado(s)</small>
          </span>
          ${estadoOferta(oferta, periodo)}
        </summary>
        <div class="roster-body">
          ${oferta.alunos.length ? tabela(['Aluno', 'Opção'], oferta.alunos.map((aluno) => `
            <tr><td>${h(aluno.nome)}</td><td>${h(opcoes[aluno.opcao])}</td></tr>`), `Alunos de ${oferta.nome}`)
    : `<p class="text-secondary mb-0">${oferta.situacao === 'cancelada'
      ? 'Turma cancelada por ter menos de três inscritos.' : 'Ainda não há alunos matriculados.'}</p>`}
        </div>
      </details>`).join('')}</div>`
      : painelVazio('Nenhuma turma para este semestre', 'As disciplinas atribuídas a você pela secretaria aparecerão aqui.')}`;
}
