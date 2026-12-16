-- Modo sin conexión: la app crea el id de cada fila nueva en el dispositivo,
-- para que un cambio guardado sin internet no se duplique si se sube dos veces
-- (se inserta con "on conflict (id) do nothing").
--
-- Hasta ahora el permiso de inserción era por columnas y no incluía el id.
-- Se añade solo el id: created_at lo sigue poniendo el servidor y user_id lo
-- sigue comprobando RLS (solo filas propias).
grant insert (id) on public.transactions, public.budgets, public.goals to authenticated;
