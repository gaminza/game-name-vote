CREATE OR REPLACE FUNCTION public.submit_browser_poll(p_token text, p_option_ids uuid[], p_suggestion text, p_network_hash text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fingerprint text;
  registered_voter text;
  affected integer;
  total integer := 0;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid browser token' USING ERRCODE = '22023';
  END IF;
  IF p_network_hash IS NULL OR p_network_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid network fingerprint' USING ERRCODE = '22023';
  END IF;
  IF p_option_ids IS NULL OR cardinality(p_option_ids) > 12 OR (cardinality(p_option_ids) = 0 AND NULLIF(p_suggestion, '') IS NULL) THEN
    RAISE EXCEPTION 'Invalid selection' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(p_option_ids) AS candidate
    WHERE candidate IS NULL OR NOT EXISTS (SELECT 1 FROM public.poll_options AS poll_option WHERE poll_option.id = candidate)
  ) THEN
    RAISE EXCEPTION 'Invalid candidate' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(p_suggestion, '') IS NOT NULL AND char_length(btrim(p_suggestion)) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Invalid suggestion' USING ERRCODE = '22023';
  END IF;

  fingerprint := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');

  SELECT registration.voter_hash INTO registered_voter
  FROM public.poll_network_browsers AS registration
  WHERE registration.network_hash = p_network_hash;

  IF registered_voter IS NOT NULL AND registered_voter <> fingerprint THEN
    RAISE EXCEPTION 'NETWORK_BROWSER_CONFLICT' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (SELECT 1 FROM public.poll_votes AS vote WHERE vote.voter_hash = fingerprint) THEN
    RAISE EXCEPTION 'BROWSER_POLL_ALREADY_VOTED' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.poll_network_browsers (network_hash, voter_hash)
  VALUES (p_network_hash, fingerprint)
  ON CONFLICT (network_hash) DO NOTHING;

  SELECT registration.voter_hash INTO registered_voter
  FROM public.poll_network_browsers AS registration
  WHERE registration.network_hash = p_network_hash;

  IF registered_voter IS DISTINCT FROM fingerprint THEN
    RAISE EXCEPTION 'NETWORK_BROWSER_CONFLICT' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.poll_votes (option_id, suggestion, voter_hash)
  SELECT DISTINCT candidate, NULL, fingerprint
  FROM unnest(p_option_ids) AS candidate
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS affected = ROW_COUNT;
  total := affected;

  IF NULLIF(p_suggestion, '') IS NOT NULL THEN
    INSERT INTO public.poll_votes (option_id, suggestion, voter_hash)
    VALUES (NULL, btrim(p_suggestion), fingerprint)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS affected = ROW_COUNT;
    total := total + affected;
  END IF;

  RETURN total;
END;
$$;

COMMENT ON FUNCTION public.submit_browser_poll(text, uuid[], text, text) IS 'Validates browser and network ownership and accepts only the browser''s first final ballot; unique constraints make concurrent submissions safe.';