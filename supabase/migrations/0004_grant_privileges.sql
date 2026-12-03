-- Grant baseline privileges so authenticated users can use the tables via the
-- REST API. RLS policies still restrict which rows are visible.
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
grant all on all functions in schema public to anon, authenticated;
