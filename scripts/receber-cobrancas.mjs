// Consumidor demonstrativo. Use a chave privilegiada apenas no servidor.
const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !chave) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente do consumidor.');
  process.exit(1);
}

async function rpc(nome, parametros = {}) {
  const resposta = await fetch(new URL(`/rest/v1/rpc/${nome}`, url), {
    method: 'POST',
    headers: {
      apikey: chave,
      Authorization: `Bearer ${chave}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(parametros),
  });

  if (!resposta.ok) {
    throw new Error(`Falha em ${nome} (HTTP ${resposta.status}).`);
  }
  return resposta.status === 204 ? null : resposta.json();
}

try {
  let recebidos = 0;
  for (;;) {
    const eventos = await rpc('listar_eventos_cobranca');
    if (eventos.length === 0) break;

    for (const evento of eventos) {
      const codigos = evento.disciplinas.map(({ codigo }) => codigo).join(', ');
      console.log(`Evento ${evento.id} · ${evento.tipo} · semestre ${evento.semestre_id} · ${codigos || 'sem disciplinas'}`);
      await rpc('confirmar_evento_cobranca', { p_evento: evento.id });
      recebidos += 1;
    }
  }
  console.log(`${recebidos} evento(s) recebido(s).`);
} catch (erro) {
  console.error(erro.message);
  process.exitCode = 1;
}
