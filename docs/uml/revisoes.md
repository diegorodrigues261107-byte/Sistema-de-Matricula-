# Revisões da modelagem

| Decisão | Modelo inicial | Modelo final e implementação |
| --- | --- | --- |
| Autenticação | Usuário com subclasses para cada papel | Conta em Supabase Auth e perfil acadêmico associado por UUID. O papel define as operações permitidas em cada RPC. |
| Currículo | Secretaria gera um currículo por semestre | A secretaria monta o currículo vinculando cada disciplina a um professor no semestre. Uma oferta por disciplina e semestre permite contabilizar vagas e matrículas daquele período. |
| Fechamento | A secretaria encerra o período | O banco bloqueia alterações no horário de encerramento. O Supabase Cron apura ofertas vencidas. A secretaria também pode disparar a apuração de um semestre vencido. |
| Matrícula | Inscrição com tipo de opção | A inscrição usa a chave composta de aluno e oferta. O banco verifica o curso, as datas, os limites 4/2 e a capacidade de 60 antes de gravar. |
| Cobranças | Notificação durante a matrícula | Um evento persistente registra a lista atual a cada alteração. Um segundo tipo de evento registra o resultado final do semestre e permite confirmar a entrega do aviso. |
| Serviços | Stubs de autenticação, matrícula e secretaria | Os módulos mantêm as ações do protótipo e chamam as operações implementadas no PostgreSQL por meio de `ApiAcademica`. |

As revisões registram as decisões da implementação. Elas podem receber novas versões quando houver retorno em aula.
