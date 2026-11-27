export class Autenticacao {
  async entrar(email, senha) {
    throw new Error('Implementar validação de credenciais');
  }
}

export class Matriculas {
  async matricular(ofertaId, opcao) {
    throw new Error('Implementar matrícula em oferta');
  }

  async cancelar(ofertaId) {
    throw new Error('Implementar cancelamento de matrícula');
  }
}

export class Secretaria {
  async gerarCurriculo(semestreId, ofertas) {
    throw new Error('Implementar publicação do currículo');
  }

  async encerrarPeriodo(semestreId) {
    throw new Error('Implementar fechamento do período');
  }
}
