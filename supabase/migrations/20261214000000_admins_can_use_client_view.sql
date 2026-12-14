-- Las administradoras pueden usar también la vista de cliente con sus propias
-- finanzas.
--
-- Revierte solo la parte 1 de 20261211000000_admins_without_finances.sql (el
-- bloqueo de escritura). Siguen valiendo las políticas de "solo lo propio":
-- cada cuenta, admin o no, ve y edita únicamente sus datos. Y las
-- estadísticas del panel siguen contando solo a los clientes, así que los
-- datos de una administradora no se suman a los totales.

drop policy if exists transactions_insert_not_admin on public.transactions;
drop policy if exists transactions_update_not_admin on public.transactions;
drop policy if exists budgets_insert_not_admin on public.budgets;
drop policy if exists budgets_update_not_admin on public.budgets;
drop policy if exists goals_insert_not_admin on public.goals;
drop policy if exists goals_update_not_admin on public.goals;
