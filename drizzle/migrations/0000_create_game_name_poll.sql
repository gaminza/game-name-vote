CREATE TABLE public.poll_options (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
 position integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.poll_options TO anon, authenticated;
GRANT ALL ON public.poll_options TO service_role;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read poll options" ON public.poll_options FOR SELECT TO anon, authenticated USING (true);
CREATE TABLE public.poll_votes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 option_id uuid REFERENCES public.poll_options(id),
 suggestion text,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT vote_has_one_choice CHECK ((option_id IS NOT NULL AND suggestion IS NULL) OR (option_id IS NULL AND suggestion IS NOT NULL AND char_length(btrim(suggestion)) BETWEEN 2 AND 80))
);
CREATE INDEX poll_votes_option_id_idx ON public.poll_votes(option_id);
GRANT INSERT ON public.poll_votes TO anon, authenticated;
GRANT ALL ON public.poll_votes TO service_role;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can submit a vote" ON public.poll_votes FOR INSERT TO anon, authenticated WITH CHECK (true);