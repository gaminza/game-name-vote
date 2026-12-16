CREATE OR REPLACE FUNCTION public.get_poll_results()
RETURNS TABLE (option_id uuid, name text, "position" integer, votes bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id AS option_id, o.name, o.position, count(v.id) AS votes
  FROM public.poll_options o
  LEFT JOIN public.poll_votes v ON v.option_id = o.id
  GROUP BY o.id, o.name, o.position
  UNION ALL
  SELECT NULL::uuid, 'Outro'::text, 2147483647, count(*)
  FROM public.poll_votes WHERE option_id IS NULL
$$;
REVOKE ALL ON FUNCTION public.get_poll_results() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_poll_results() TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_poll_results() IS 'Public aggregate counts only; never returns individual votes or suggestion text.';
CREATE INDEX IF NOT EXISTS poll_votes_option_id_idx ON public.poll_votes(option_id);