const caracteres = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export const papeis = { aluno: 'Aluno', professor: 'Professor', secretaria: 'Secretaria' };
export const opcoes = { primeira: 'Primeira opção', optativa: 'Optativa' };

export function h(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (caractere) => caracteres[caractere]);
}

export function formatarData(valor) {
  return valor ? dataHora.format(new Date(valor)) : '—';
}

export function dataParaCampo(valor) {
  if (!valor) return '';
  const data = new Date(valor);
  return new Date(data.getTime() - data.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function aviso(elemento, mensagem, tipo = 'danger') {
  elemento.hidden = !mensagem;
  elemento.className = `alert alert-${tipo}`;
  elemento.textContent = mensagem || '';
}

export function mensagemErro(erro) {
  if (erro?.code === '42501' || erro?.code === 'P0001') return erro.message;
  if (erro?.status === 429) return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
  if (erro instanceof Error && erro.name === 'Error' && !erro.message.startsWith('Failed to fetch')) {
    return erro.message;
  }
  return 'Não foi possível concluir a operação. Atualize a página ou tente novamente.';
}

export function badge(texto, estilo = 'neutral') {
  return `<span class="tag tag-${estilo}">${h(texto)}</span>`;
}

export function estadoOferta(oferta, periodo) {
  if (oferta.situacao === 'ativa') return badge('Ativa', 'good');
  if (oferta.situacao === 'cancelada') return badge('Cancelada', 'bad');
  if (periodo.estado === 'futuro') return badge('Programada');
  if (periodo.estado === 'aguardando') return badge('Em apuração', 'warning');
  if (oferta.inscritos >= 60) return badge('Lotada', 'warning');
  return badge('Disponível', 'good');
}

export function painelVazio(titulo, texto) {
  return `<div class="surface empty"><h3>${h(titulo)}</h3><p>${h(texto)}</p></div>`;
}

export function tabela(colunas, linhas, legenda) {
  return `<div class="table-responsive surface">
    <table class="table align-middle mb-0">
      <caption class="visually-hidden">${h(legenda)}</caption>
      <thead><tr>${colunas.map((coluna) => `<th scope="col">${h(coluna)}</th>`).join('')}</tr></thead>
      <tbody>${linhas.join('')}</tbody>
    </table>
  </div>`;
}

export function campoTexto(nome, titulo, valor, { tipo = 'text', max = 120, min = 1, desabilitado = false } = {}) {
  const limites = tipo === 'number' ? `min="${h(min)}" max="${h(max)}"` : `maxlength="${h(max)}"`;
  return `<div class="mb-3">
    <label class="form-label" for="campo-${h(nome)}">${h(titulo)}</label>
    <input class="form-control" id="campo-${h(nome)}" name="${h(nome)}" type="${h(tipo)}"
      value="${h(valor)}" ${limites} ${desabilitado ? 'readonly' : ''} required>
  </div>`;
}

export function campoSelect(nome, titulo, opcoes, selecionado) {
  return `<div class="mb-3">
    <label class="form-label" for="campo-${h(nome)}">${h(titulo)}</label>
    <select class="form-select" id="campo-${h(nome)}" name="${h(nome)}" required>
      <option value="">Selecione</option>
      ${opcoes.map(([valor, texto]) => `<option value="${h(valor)}"${String(valor) === String(selecionado) ? ' selected' : ''}>${h(texto)}</option>`).join('')}
    </select>
  </div>`;
}
