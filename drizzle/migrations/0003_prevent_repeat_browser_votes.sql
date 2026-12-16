ALTER TABLE public.poll_votes ADD COLUMN voter_hash text;
CREATE UNIQUE INDEX poll_votes_browser_option_unique ON public.poll_votes(voter_hash, option_id) WHERE voter_hash IS NOT NULL AND option_id IS NOT NULL;
CREATE UNIQUE INDEX poll_votes_browser_other_unique ON public.poll_votes(voter_hash) WHERE voter_hash IS NOT NULL AND option_id IS NULL;
CREATE FUNCTION public.browser_poll_state(p_token text) RETURNS TABLE(option_id uuid) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid browser token' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT v.option_id FROM public.poll_votes v WHERE v.voter_hash = encode(sha256(convert_to(p_token,'UTF8')),'hex');
END; $$;
CREATE FUNCTION public.submit_browser_poll(p_token text, p_option_ids uuid[], p_suggestion text DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE fingerprint text; affected integer; total integer := 0;
BEGIN
 IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid browser token' USING ERRCODE='22023'; END IF;
 IF p_option_ids IS NULL OR cardinality(p_option_ids)>12 OR (cardinality(p_option_ids)=0 AND p_suggestion IS NULL) THEN RAISE EXCEPTION 'Invalid selection' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(p_option_ids) x WHERE x IS NULL OR NOT EXISTS(SELECT 1 FROM public.poll_options o WHERE o.id=x)) THEN RAISE EXCEPTION 'Invalid candidate' USING ERRCODE='22023'; END IF;
 IF p_suggestion IS NOT NULL AND char_length(btrim(p_suggestion)) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'Invalid suggestion' USING ERRCODE='22023'; END IF;
 fingerprint := encode(sha256(convert_to(p_token,'UTF8')),'hex');
 INSERT INTO public.poll_votes(option_id,suggestion,voter_hash) SELECT DISTINCT x,NULL,fingerprint FROM unnest(p_option_ids) x ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS affected = ROW_COUNT; total := affected;
 IF p_suggestion IS NOT NULL THEN
 INSERT INTO public.poll_votes(option_id,suggestion,voter_hash) VALUES(NULL,btrim(p_suggestion),fingerprint) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS affected = ROW_COUNT; total := total + affected;
 END IF;
 RETURN total;
END; $$;
REVOKE ALL ON FUNCTION public.browser_poll_state(text), public.submit_browser_poll(text,uuid[],text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.browser_poll_state(text), public.submit_browser_poll(text,uuid[],text) TO anon,authenticated,service_role;
REVOKE INSERT ON public.poll_votes FROM anon,authenticated;
COMMENT ON FUNCTION public.browser_poll_state(text) IS 'Capability-scoped own option IDs only; never returns suggestions or other browser votes.';
COMMENT ON COLUMN public.poll_votes.voter_hash IS 'SHA256 of random browser capability; null for legacy votes, never exposed publicly.';