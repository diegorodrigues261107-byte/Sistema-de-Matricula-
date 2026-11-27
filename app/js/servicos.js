export class Autenticacao {
  constructor(cliente) {
    this.cliente = cliente;
  }

  async entrar(email, senha) {
    const { error } = await this.cliente.auth.signInWithPassword({ email, password: senha });
    if (error?.code === 'invalid_credentials') throw new Error('E-mail ou senha inválidos.');
    if (error?.code === 'email_not_confirmed') throw new Error('Confirme o e-mail da conta para entrar.');
    if (error) throw error;
  }

  async sessao() {
    const { data, error } = await this.cliente.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  async sair() {
    const { error } = await this.cliente.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }
}

export class ApiAcademica {
  constructor(cliente) {
    this.cliente = cliente;
  }

  async chamar(nome, parametros = {}) {
    const { data, error } = await this.cliente.rpc(nome, parametros);
    if (error?.code === '23505') throw new Error('Já existe um cadastro com estes dados.');
    if (error?.code === '23514' || error?.code === '23502') {
      throw new Error('Confira os campos obrigatórios e os valores informados.');
    }
    if (error) throw error;
    return data;
  }

  perfil() {
    return this.chamar('meu_perfil');
  }

  painel(papel, semestre) {
    return this.chamar(`painel_${papel}`, { p_semestre: semestre });
  }
}

export class Matriculas {
  constructor(api) {
    this.api = api;
  }

  matricular(ofertaId, opcao) {
    return this.api.chamar('alterar_matricula', { p_oferta: ofertaId, p_opcao: opcao });
  }

  cancelar(ofertaId) {
    return this.api.chamar('alterar_matricula', { p_oferta: ofertaId, p_opcao: null });
  }
}

export class Secretaria {
  constructor(api) {
    this.api = api;
  }

  salvarCurso(id, nome, creditos) {
    return this.api.chamar('salvar_curso', { p_id: id, p_nome: nome, p_creditos: creditos });
  }

  salvarDisciplina(id, curso, codigo, nome, creditos) {
    return this.api.chamar('salvar_disciplina', {
      p_id: id, p_curso: curso, p_codigo: codigo, p_nome: nome, p_creditos: creditos,
    });
  }

  salvarPessoa(email, nome, papel, curso) {
    return this.api.chamar('salvar_pessoa', { p_email: email, p_nome: nome, p_papel: papel, p_curso: curso });
  }

  salvarSemestre(id, nome, inicio, fim) {
    return this.api.chamar('salvar_semestre', { p_id: id, p_nome: nome, p_inicio: inicio, p_fim: fim });
  }

  salvarOferta(id, semestre, disciplina, professor) {
    return this.api.chamar('salvar_oferta', {
      p_id: id, p_semestre: semestre, p_disciplina: disciplina, p_professor: professor,
    });
  }

  removerOferta(ofertaId) {
    return this.api.chamar('remover_oferta', { p_oferta: ofertaId });
  }

  encerrarPeriodo(semestreId) {
    return this.api.chamar('encerrar_semestre', { p_semestre: semestreId });
  }
}
