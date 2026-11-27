-- Execute no SQL Editor do Supabase após a migração principal.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'encerrar-periodos-matricula',
  '* * * * *',
  'select matriculas.encerrar_vencidos()'
);
