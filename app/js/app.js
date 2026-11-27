import { supabasePublicKey, supabaseUrl } from './config.js';
import { ApiAcademica, Autenticacao, Matriculas, Secretaria } from './servicos.js';
import { aviso, badge, formatarData, h, mensagemErro, papeis } from './interface.js';
import { mostrarAluno } from './aluno.js';
import { mostrarProfessor } from './professor.js';
import { mostrarSecretaria } from './secretaria.js';

const porId = (id) => document.getElementById(id);
const formularioLogin = porId('form-login');
const entrarBotao = formularioLogin.querySelector('button[type="submit"]');
const sairBotao = porId('sair');
const painel = porId('painel');
const conteudo = porId('conteudo');
const seletor = porId('semestre');
const editor = porId('editor');
const formularioEditor = porId('form-editor');

let autenticacao;
let api;
let matriculas;
let secretaria;
let perfil;
let dados;
let semestre = null;
let aba = 'curriculo';
let operacaoEmCurso = false;
let formularioEmEdicao;
let versaoSessao = 0;

const estados = {
  futuro: ['Inscrições programadas', 'neutral'],
  aberto: ['Inscrições abertas', 'good'],
  aguardando: ['Inscrições encerradas · em apuração', 'warning'],
  encerrado: ['Apuração concluída', 'neutral'],
};
const titulos = {
  aluno: 'Minhas matrículas',
  professor: 'Painel do professor',
  secretaria: 'Secretaria acadêmica',
};

function mostrarLogin() {
  versaoSessao += 1;
  perfil = null;
  dados = null;
  semestre = null;
  aba = 'curriculo';
  if (editor.open) editor.close();
  painel.hidden = true;
  conteudo.innerHTML = '';
  porId('periodo').innerHTML = '';
  porId('editor-campos').innerHTML = '';
  porId('sessao-nome').textContent = '';
  porId('sessao').hidden = true;
  porId('seletor-wrap').hidden = true;
  porId('login').hidden = false;
  aviso(porId('login-aviso'), '');
  aviso(porId('painel-aviso'), '');
}

function renderizar() {
  if (perfil.papel === 'aluno') {
    mostrarAluno(conteudo, dados, { servico: matriculas, executar });
  } else if (perfil.papel === 'professor') {
    mostrarProfessor(conteudo, dados);
  } else {
    mostrarSecretaria(conteudo, dados, {
      aba, servico: secretaria, executar, editar,
      mudarAba: (novaAba) => {
        aba = novaAba;
        renderizar();
        conteudo.querySelector(`[data-aba="${aba}"]`).focus();
      },
    });
  }
}

async function carregarPainel() {
  const versao = versaoSessao;
  const resposta = await api.painel(perfil.papel, semestre);
  if (versao !== versaoSessao) return;

  dados = resposta;
  semestre = dados.periodo?.id ?? null;
  seletor.innerHTML = dados.semestres.map((registro) =>
    `<option value="${registro.id}"${registro.id === semestre ? ' selected' : ''}>${h(registro.nome)}</option>`).join('');
  porId('seletor-wrap').hidden = dados.semestres.length === 0;

  const periodo = dados.periodo;
  porId('periodo').innerHTML = periodo ? `
    <div class="period-banner">
      ${badge(...estados[periodo.estado])}
      <div class="period-dates">
        <span>Abertura <strong>${formatarData(periodo.inicio)}</strong></span>
        <span>Encerramento <strong>${formatarData(periodo.fim)}</strong></span>
      </div>
    </div>` : '';

  renderizar();
}

async function executar(acao, sucesso, { noEditor = false, selecionarSemestre = false } = {}) {
  if (operacaoEmCurso) return;
  const versao = versaoSessao;
  operacaoEmCurso = true;
  seletor.disabled = true;
  sairBotao.disabled = true;
  conteudo.inert = true;
  conteudo.setAttribute('aria-busy', 'true');
  const feedback = porId(noEditor ? 'editor-aviso' : 'painel-aviso');
  aviso(porId('painel-aviso'), '');
  aviso(feedback, '');

  let salvo = false;
  try {
    const resultado = await acao();
    if (versao !== versaoSessao) return;
    salvo = true;
    if (noEditor) editor.close();
    if (selecionarSemestre) semestre = resultado;
    await carregarPainel();
    if (versao === versaoSessao && sucesso) {
      aviso(porId('painel-aviso'), sucesso, 'success');
    }
  } catch (erro) {
    if (versao === versaoSessao) {
      if (salvo && sucesso) {
        aviso(porId('painel-aviso'), `${sucesso} Atualize a página para ver os dados mais recentes.`, 'warning');
      } else {
        if (dados?.periodo) seletor.value = String(dados.periodo.id);
        semestre = dados?.periodo?.id ?? null;
        aviso(feedback, mensagemErro(erro));
      }
    }
  } finally {
    operacaoEmCurso = false;
    seletor.disabled = false;
    sairBotao.disabled = false;
    conteudo.inert = false;
    conteudo.setAttribute('aria-busy', 'false');
  }
}

function editar(configuracao) {
  formularioEmEdicao = configuracao;
  porId('editor-titulo').textContent = configuracao.titulo;
  porId('editor-campos').innerHTML = configuracao.campos;
  const ajuda = porId('editor-ajuda');
  ajuda.textContent = configuracao.ajuda || '';
  ajuda.hidden = !configuracao.ajuda;
  aviso(porId('editor-aviso'), '');
  configuracao.preparar?.(formularioEditor);
  editor.showModal();
}

formularioEditor.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const registro = formularioEmEdicao;
  const campos = new FormData(formularioEditor);
  const botao = formularioEditor.querySelector('button[type="submit"]');
  botao.disabled = true;
  await executar(() => registro.salvar(campos), 'Cadastro salvo.', {
    noEditor: true, selecionarSemestre: registro.selecionarSemestre,
  });
  botao.disabled = false;
});

for (const id of ['cancelar-editor', 'fechar-editor']) {
  porId(id).addEventListener('click', () => {
    if (!operacaoEmCurso) editor.close();
  });
}
editor.addEventListener('cancel', (evento) => {
  if (operacaoEmCurso) evento.preventDefault();
});

seletor.addEventListener('change', () => {
  semestre = Number(seletor.value);
  executar(() => Promise.resolve());
});

async function abrirSessao() {
  perfil = await api.perfil();
  if (!perfil || !titulos[perfil.papel]) {
    await autenticacao.sair();
    mostrarLogin();
    throw new Error('Sua conta ainda não tem um perfil acadêmico. Entre em contato com a secretaria.');
  }

  porId('login').hidden = true;
  painel.hidden = false;
  porId('sessao').hidden = false;
  porId('sessao-nome').textContent = perfil.nome;
  porId('perfil-papel').textContent = papeis[perfil.papel];
  porId('painel-titulo').textContent = titulos[perfil.papel];
  await executar(() => Promise.resolve());
  if (perfil) porId('painel-titulo').focus();
}

formularioLogin.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  entrarBotao.disabled = true;
  aviso(porId('login-aviso'), '');
  try {
    await autenticacao.entrar(porId('email').value.trim(), porId('senha').value);
    formularioLogin.reset();
    await abrirSessao();
  } catch (erro) {
    aviso(porId('login-aviso'), mensagemErro(erro));
  } finally {
    entrarBotao.disabled = false;
  }
});

sairBotao.addEventListener('click', async () => {
  sairBotao.disabled = true;
  try {
    await autenticacao.sair();
    mostrarLogin();
    porId('email').focus();
  } catch (erro) {
    aviso(porId('painel-aviso'), mensagemErro(erro));
  } finally {
    sairBotao.disabled = false;
  }
});

async function iniciar() {
  if (!supabaseUrl || !supabasePublicKey) {
    aviso(porId('login-aviso'), 'Configure o Supabase conforme o README para entrar.', 'warning');
    return;
  }
  if (!window.supabase) {
    aviso(porId('login-aviso'), 'Não foi possível carregar a biblioteca do Supabase. Atualize a página.');
    return;
  }

  try {
    const cliente = window.supabase.createClient(supabaseUrl, supabasePublicKey);
    autenticacao = new Autenticacao(cliente);
    api = new ApiAcademica(cliente);
    matriculas = new Matriculas(api);
    secretaria = new Secretaria(api);
    cliente.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_OUT' && perfil) mostrarLogin();
    });
    if (await autenticacao.sessao()) await abrirSessao();
  } catch (erro) {
    aviso(porId('login-aviso'), mensagemErro(erro));
  } finally {
    entrarBotao.disabled = !autenticacao;
  }
}

iniciar();
