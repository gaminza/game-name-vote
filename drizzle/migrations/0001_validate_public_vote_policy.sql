ALTER POLICY "Public can submit a vote" ON public.poll_votes TO anon, authenticated WITH CHECK (
  (option_id IS NOT NULL AND suggestion IS NULL AND EXISTS (SELECT 1 FROM public.poll_options AS candidate WHERE candidate.id = poll_votes.option_id))
  OR
  (option_id IS NULL AND suggestion IS NOT NULL AND char_length(btrim(suggestion)) BETWEEN 2 AND 80)
);