# Sistema de Matrículas

<table>
  <tr>
    <td width="780">
      Protótipo do Laboratório 03 de Desenvolvimento de Interfaces Web. A secretaria monta o currículo de cada semestre, alunos fazem suas matrículas e professores acompanham as próprias turmas. O PostgreSQL valida as regras de matrícula e registra as notificações de cobrança.
    </td>
    <td><img src="app/logo.png" alt="Logo do Sistema de Matrículas" width="96"></td>
  </tr>
</table>

## 🚧 Status do Projeto

Protótipo funcional para apresentação. A aplicação usa um projeto Supabase configurado localmente ou na nuvem. O consumidor de cobranças fornecido é demonstrativo.

## 📚 Índice

- [Sobre o Projeto](#-sobre-o-projeto)
- [Funcionalidades e Histórias de Usuário](#-funcionalidades-e-histórias-de-usuário)
- [Tecnologias Utilizadas](#-tecnologias-utilizadas)
- [Arquitetura](#-arquitetura)
- [Instalação e Execução](#-instalação-e-execução)
- [Deploy](#-deploy)
- [Estrutura de Pastas](#-estrutura-de-pastas)
- [Demonstração e Testes](#-demonstração-e-testes)
- [Documentações e Links Úteis](#-documentações-e-links-úteis)

## 📝 Sobre o Projeto

O sistema centraliza a matrícula semestral em um portal com acesso por e-mail e senha. Cada curso tem um nome, uma carga em créditos e suas disciplinas. Uma oferta vincula disciplina, professor e semestre. A secretaria publica o currículo ao cadastrar essas ofertas e definir o período de inscrições.

## ✨ Funcionalidades e Histórias de Usuário

| ID | História de usuário | Critério de aceite |
| --- | --- | --- |
| HU01 | Como usuário, quero entrar com e-mail e senha para acessar meu painel. | Supabase Auth valida a senha e o perfil acadêmico define o painel disponível. |
| HU02 | Como aluno, quero consultar as disciplinas do meu curso para decidir o que cursar. | O catálogo mostra professor, créditos, vagas, situação e a opção escolhida para cada oferta. |
| HU03 | Como aluno, quero me matricular nas opções de minha preferência. | Durante o período, o sistema aceita até 4 disciplinas de primeira opção e 2 optativas por semestre, uma inscrição por oferta e até 60 inscritos por oferta. |
| HU04 | Como aluno, quero cancelar uma matrícula para ajustar minhas escolhas. | Durante o período, o cancelamento libera a vaga e atualiza os limites do aluno e a lista enviada a cobranças. |
| HU05 | Como professor, quero ver os alunos das minhas turmas para preparar as aulas. | O painel lista apenas as ofertas atribuídas ao professor e os respectivos alunos. |
| HU06 | Como integrante da secretaria, quero manter cursos, disciplinas, alunos e professores para organizar a oferta acadêmica. | O painel cadastra e edita cursos e disciplinas e vincula contas do Supabase Auth a alunos e professores. |
| HU07 | Como integrante da secretaria, quero montar o currículo semestral para disponibilizar as disciplinas. | O painel mantém as datas do período e permite adicionar, editar ou remover ofertas até a abertura das inscrições. |
| HU08 | Como integrante da secretaria, quero apurar as turmas quando o período terminar. | Alterações de matrícula cessam no horário de encerramento. Ofertas com 3 ou mais inscritos ficam ativas e as demais são canceladas. |
| HU09 | Como sistema de cobranças, quero receber a seleção do aluno para preparar a cobrança do semestre. | Alterações geram avisos provisórios. Ao fechar o período, o aviso final contém as disciplinas ativas do aluno. O consumidor pode confirmar cada recebimento. |
| HU10 | Como integrante da secretaria, quero consultar as notificações de cobrança para acompanhar a entrega. | O painel mostra os 20 eventos mais recentes do semestre e indica os recebimentos confirmados. |

As optativas são inscrições adicionais e contam para o mínimo e o máximo da oferta. Quando uma turma é cancelada, ela fica fora da cobrança final. Os cursos são vinculados às disciplinas e aos alunos, e cada disciplina tem uma oferta por semestre.

## 🛠 Tecnologias Utilizadas

- **Interface:** HTML5, CSS3, JavaScript com módulos ES e Bootstrap 5.3.
- **Dados e autenticação:** Supabase PostgreSQL, Supabase Auth e supabase-js v2.
- **Agendamento:** Supabase Cron com `pg_cron`.
- **Modelagem:** PlantUML e Mermaid.
- **Consumidor de demonstração:** Node.js 22 ou superior.

## 🏗 Arquitetura

```mermaid
flowchart LR
    U["Aluno · Professor · Secretaria"] --> UI["Interface web<br/>HTML · Bootstrap · JavaScript"]
    UI --> SDK["supabase-js"]
    SDK --> AUTH["Supabase Auth"]
    SDK --> RPC["RPCs acadêmicas<br/>PostgREST"]
    AUTH -->|"JWT"| SDK
    RPC --> DB[("PostgreSQL<br/>schema matriculas")]
    CRON["Supabase Cron"] -->|"Apura períodos vencidos"| DB
    DB -->|"Publica eventos"| IN[("Caixa de entrada<br/>de cobranças")]
    IN -->|"RPCs de serviço"| COB["Consumidor de cobranças"]
    COB -->|"Confirma recebimento"| IN
```

Os módulos de interface renderizam os painéis. As classes de [serviço JavaScript](app/js/servicos.js) usam o cliente Supabase para autenticar e chamar as RPCs. As funções do [PostgreSQL](supabase/migrations/001_sistema_de_matriculas.sql) validam o papel em cada operação e mantêm as tabelas em um schema privado com RLS. Bloqueios transacionais serializam alterações da mesma inscrição, contagens por aluno e disputa pela última vaga. Os dados de cobrança são gravados junto com a alteração que os originou.

A integração de cobranças disponibiliza uma fila persistente e emite `NOTIFY matriculas_cobrancas` no commit. O [consumidor de demonstração](scripts/receber-cobrancas.mjs) busca pendências por RPC e confirma o recebimento por ID. Uma integração institucional pode usar o ID para processar reentregas de forma idempotente e usar o evento de fechamento como base para faturar.

### Diagramas UML

| Versão | Casos de uso | Classes |
| --- | --- | --- |
| V1 · análise e projeto estrutural | [Diagrama](docs/uml/v1/casos-de-uso.png) · [Fonte](docs/uml/v1/casos-de-uso.puml) | [Diagrama](docs/uml/v1/classes.png) · [Fonte](docs/uml/v1/classes.puml) |
| V2 · protótipo implementado | [Diagrama](docs/uml/v2/casos-de-uso.png) · [Fonte](docs/uml/v2/casos-de-uso.puml) | [Diagrama](docs/uml/v2/classes.png) · [Fonte](docs/uml/v2/classes.puml) |

A estrutura inicial de páginas e os stubs estão no [commit de modelagem](https://github.com/diegorodrigues261107-byte/Sistema-de-Matricula-/commit/cba750e). A comparação para a apresentação está no [histórico das revisões](docs/uml/revisoes.md).

## 🔧 Instalação e Execução

### Pré-requisitos

- Um projeto Supabase com o login por e-mail e senha habilitado.
- Python 3 para servir os arquivos estáticos ou outro servidor HTTP.
- Node.js 22 ou superior para executar o consumidor demonstrativo.

### Inicialização do banco e do Supabase Auth

1. Em um projeto novo, abra **SQL Editor** e execute a [migração do sistema](supabase/migrations/001_sistema_de_matriculas.sql).
2. Execute o [agendamento](supabase/agendamento.sql). A rotina apura períodos vencidos uma vez por minuto. A aba **Currículo** também oferece **Apurar matrículas** após o fim do período, se a apuração estiver pendente.
3. Crie a conta inicial em **Authentication → Users → Add user**. Defina a senha e confirme o e-mail. Ajuste o e-mail no script da [primeira secretaria](supabase/primeira-secretaria.sql) e execute-o.
4. Para cadastrar alunos e professores, crie as contas em **Authentication → Users** e vincule seus e-mails em **Cadastros → Vincular conta** no portal.

Para apresentar com dados de exemplo, crie as contas confirmadas `secretaria@exemplo.com`, `professor@exemplo.com`, `professora@exemplo.com`, `aluno1@exemplo.com`, `aluno2@exemplo.com` e `aluno3@exemplo.com` com senhas de sua escolha. Execute [dados-demo.sql](supabase/dados-demo.sql) uma vez, em ambiente de demonstração. O script cadastra os perfis e cria um período aberto e outro futuro. Ele pode substituir o passo 3.

### Configuração do navegador

O repositório já está configurado para o projeto Supabase do laboratório. Para conectar outro projeto, atualize `supabaseUrl` e `supabasePublicKey` em [app/js/config.js](app/js/config.js). Use a URL do projeto e a chave pública `publishable` ou `anon` do painel do Supabase.

### Como executar a aplicação

```bash
git clone https://github.com/diegorodrigues261107-byte/Sistema-de-Matricula-.git
cd Sistema-de-Matricula-
python3 -m http.server 8000 --directory app
```

Abra <http://localhost:8000> e entre por e-mail e senha. Bootstrap e supabase-js são carregados pelo CDN.

Para simular o recebimento das notificações, defina `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente do consumidor. Use a chave JWT legada `service_role` nesse processo servidor e mantenha-a fora do repositório e dos arquivos da aplicação web.

```bash
node scripts/receber-cobrancas.mjs
```

O comando processa os avisos pendentes. Reabra a aba **Cobranças** ou atualize a página para conferir o recebimento.

## 🚀 Deploy

Sirva a pasta `app/` em uma hospedagem estática HTTPS depois de aplicar a migração e preencher a configuração pública do Supabase. A entrada da aplicação é `app/index.html`. A hospedagem serve o portal e o Supabase presta os serviços de autenticação e banco.

## 📂 Estrutura de Pastas

```text
app/
├── index.html                      Shell do portal
├── logo.png                        Identidade do sistema
├── css/styles.css                  Estilos sobre o Bootstrap
└── js/                             Configuração, serviços e painéis por perfil
docs/uml/
├── v1/                             Diagramas iniciais em PlantUML e PNG
├── v2/                             Diagramas finais em PlantUML e PNG
└── revisoes.md                      Comparação para a apresentação
supabase/
├── migrations/                     Esquema, regras e RPCs
├── agendamento.sql                 Apuração periódica no Supabase Cron
├── primeira-secretaria.sql         Vínculo da conta inicial
└── dados-demo.sql                  Semestres, ofertas e perfis de exemplo
scripts/receber-cobrancas.mjs        Consumidor demonstrativo
```

## 🎥 Demonstração e Testes

1. Entre como secretaria e selecione **Próximo semestre**. Abra **Cadastros** para conferir os perfis e as disciplinas. Volte a **Currículo** e adicione uma oferta.
2. No **Semestre de demonstração**, entre como aluno e escolha uma disciplina como primeira opção e outra como optativa. Cancele uma escolha e confira os contadores. Tente selecionar mais de quatro primeiras opções e mais de duas optativas.
3. Entre como os dois professores de exemplo e confira que cada um vê suas turmas. Abra a mesma oferta selecionada no passo anterior com o professor responsável para ver a lista de alunos.
4. Matricule os três alunos em uma mesma oferta e deixe outra com apenas um inscrito. Em um **banco de demonstração**, antecipe o fim desse período ajustando `matriculas.semestres.fim` pelo SQL Editor para um horário passado e posterior à abertura. Aguarde o Cron ou clique em **Apurar matrículas** na secretaria. Confira a oferta ativa, a cancelada e o bloqueio de novas alterações.
5. Abra **Cobranças**, execute o consumidor e confira se os avisos passam de **Pendente** para **Recebida**. O fechamento deve mostrar somente as ofertas ativas no resultado de cada aluno.

## 🔗 Documentações e Links Úteis

- [Repositório para entrega no Canvas](https://github.com/diegorodrigues261107-byte/Sistema-de-Matricula-)
- [Template de README do laboratório](https://github.com/joaopauloaramuni/desenvolvimento-de-interfaces-web/blob/main/TEMPLATES/template_README.md)
- [Bootstrap 5](https://getbootstrap.com/docs/5.3/)
- [Supabase Auth](https://supabase.com/docs/guides/auth)
- [supabase-js](https://supabase.com/docs/reference/javascript/introduction)
- [Supabase Cron](https://supabase.com/docs/guides/cron)
- [PlantUML](https://plantuml.com/)

## 👥 Autores

[Diego Miranda](https://github.com/diegorodrigues261107-byte)

## 🤝 Contribuição

Abra uma issue ou um pull request e descreva como verificar a mudança. Atualize os diagramas e as histórias de usuário quando uma alteração afetar a modelagem.

## 🙏 Agradecimentos

Ao Prof. Dr. João Paulo Aramuni pelo enunciado, pelo template de documentação e pelas orientações da disciplina de DIW. [GitHub do professor](https://github.com/joaopauloaramuni)
