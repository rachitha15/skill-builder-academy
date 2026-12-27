-- The 90-day AI challenge: optional signup, completions and feedback.
-- Only the site's own server functions (api/) can use any of this. Undo: docs/challenge/rollback.sql
BEGIN;

-- To add a challenge, insert a row here and add it to src/features/challenge/config.ts.
CREATE TABLE public.challenge_catalogue (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9-]{1,40}$'),
  title TEXT NOT NULL,
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.challenge_catalogue (id, title, released_at) VALUES ('reply-test', 'The Reply Test', now());

CREATE TABLE public.challenge_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Trimmed and lower case. Dots and +tags are kept.
  email TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 6 AND 254),
  -- SHA-256 of the random token in the browser that joined. The token itself is never stored.
  session_hash TEXT NOT NULL UNIQUE,
  join_source TEXT NOT NULL CHECK (join_source IN ('homepage', 'reply-test')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Joining and agreeing to emails are separate choices.
  updates_consent BOOLEAN NOT NULL DEFAULT false,
  updates_consent_at TIMESTAMPTZ,
  updates_consent_source TEXT,
  unsubscribed_at TIMESTAMPTZ,
  -- Goes in email links. It can only stop emails or delete the signup.
  unsubscribe_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  CHECK (NOT updates_consent OR (updates_consent_at IS NOT NULL AND updates_consent_source IS NOT NULL))
);

CREATE TABLE public.challenge_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES public.challenge_participants(id) ON DELETE CASCADE,
  challenge_id TEXT NOT NULL REFERENCES public.challenge_catalogue(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (participant_id, challenge_id)
);

-- One row per participant, or per anonymous browser, for each challenge.
CREATE TABLE public.challenge_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id TEXT NOT NULL REFERENCES public.challenge_catalogue(id),
  participant_id UUID REFERENCES public.challenge_participants(id) ON DELETE CASCADE,
  browser_hash TEXT,
  useful TEXT CHECK (useful IN ('yes', 'somewhat', 'no')),
  comment TEXT CHECK (length(comment) BETWEEN 1 AND 500),
  real_work TEXT CHECK (real_work IN ('not_yet', 'did_not_help', 'helped')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(participant_id, browser_hash) = 1),
  CHECK (num_nonnulls(useful, real_work) >= 1),
  UNIQUE (challenge_id, participant_id),
  UNIQUE (challenge_id, browser_hash)
);

-- Short-lived counters. The bucket holds a keyed hash of the address, never the address.
CREATE TABLE public.challenge_rate_limits (
  bucket TEXT PRIMARY KEY,
  used INTEGER NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX challenge_rate_limits_expires_at_idx ON public.challenge_rate_limits(expires_at);

-- RLS with no policies: the public browser key can't read or write any of it.
ALTER TABLE public.challenge_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.challenge_catalogue, public.challenge_participants, public.challenge_completions,
  public.challenge_feedback, public.challenge_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.challenge_catalogue, public.challenge_participants,
  public.challenge_completions, public.challenge_feedback, public.challenge_rate_limits TO service_role;

-- True if this call is within the limit. Counts first and tidies up after, skipping rows another call is
-- using: the other way round, two calls could each wait for the other's row.
CREATE FUNCTION public.challenge_take(p_bucket TEXT, p_limit INTEGER, p_window_seconds INTEGER)
RETURNS BOOLEAN LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_used INTEGER;
BEGIN
  INSERT INTO public.challenge_rate_limits AS r (bucket, used, expires_at)
  VALUES (p_bucket, 1, now() + make_interval(secs => p_window_seconds))
  ON CONFLICT (bucket) DO UPDATE SET
    used = CASE WHEN r.expires_at < now() THEN 1 ELSE r.used + 1 END,
    expires_at = CASE WHEN r.expires_at < now() THEN excluded.expires_at ELSE r.expires_at END
  RETURNING used INTO v_used;
  DELETE FROM public.challenge_rate_limits WHERE bucket IN (
    SELECT bucket FROM public.challenge_rate_limits WHERE expires_at < now() AND bucket <> p_bucket FOR UPDATE SKIP LOCKED
  );
  RETURN v_used <= p_limit;
END;
$$;

-- "already_here": this browser already belongs to a participant. Only newly finished challenges are added.
-- "retry": the first try worked but its reply was lost. The same browser is asking again, so its latest
-- choice about emails wins, unless they have unsubscribed since.
-- "exists": the email is taken. Never tell the visitor, and never link this browser to it.
CREATE FUNCTION public.challenge_join(
  p_email TEXT, p_session_hash TEXT, p_current_hash TEXT, p_source TEXT, p_updates BOOLEAN, p_completed TEXT[]
) RETURNS JSONB LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_id UUID;
  v_token UUID;
  v_result TEXT := 'already_here';
BEGIN
  SELECT id INTO v_id FROM public.challenge_participants WHERE session_hash = p_current_hash;
  IF v_id IS NULL THEN
    UPDATE public.challenge_participants SET
      updates_consent = p_updates AND unsubscribed_at IS NULL,
      updates_consent_at = CASE WHEN p_updates THEN COALESCE(updates_consent_at, now()) END,
      updates_consent_source = CASE WHEN p_updates THEN COALESCE(updates_consent_source, p_source) END
    WHERE session_hash = p_session_hash
    RETURNING id INTO v_id;
    v_result := 'retry';
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO public.challenge_participants (email, session_hash, join_source, updates_consent, updates_consent_at, updates_consent_source)
    VALUES (p_email, p_session_hash, p_source, p_updates, CASE WHEN p_updates THEN now() END, CASE WHEN p_updates THEN p_source END)
    ON CONFLICT (email) DO NOTHING
    RETURNING id, unsubscribe_token INTO v_id, v_token;
    v_result := 'new';
  END IF;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('result', 'exists');
  END IF;
  INSERT INTO public.challenge_completions (participant_id, challenge_id)
  SELECT v_id, c.id FROM public.challenge_catalogue c WHERE c.id = ANY (p_completed)
  ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('result', v_result, 'unsubscribe_token', v_token);
END;
$$;

-- Does nothing for a browser that isn't a participant's, or for an unknown challenge. An error for only one
-- of the two would show whether an email had already joined.
CREATE FUNCTION public.challenge_complete(p_session_hash TEXT, p_challenge_id TEXT)
RETURNS VOID LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO public.challenge_completions (participant_id, challenge_id)
  SELECT p.id, c.id FROM public.challenge_participants p JOIN public.challenge_catalogue c ON c.id = p_challenge_id
  WHERE p.session_hash = p_session_hash
  ON CONFLICT DO NOTHING;
$$;

-- NULL leaves a field as it was. An empty comment removes it.
CREATE FUNCTION public.challenge_answer(
  p_session_hash TEXT, p_browser_hash TEXT, p_challenge_id TEXT, p_useful TEXT, p_comment TEXT, p_real_work TEXT
) RETURNS VOID LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_participant UUID;
  v_browser TEXT;
BEGIN
  SELECT id INTO v_participant FROM public.challenge_participants WHERE session_hash = p_session_hash;
  IF p_real_work IS NULL AND EXISTS (
    SELECT 1 FROM public.challenge_feedback WHERE challenge_id = p_challenge_id AND browser_hash = p_browser_hash
  ) THEN
    -- Rated before joining. Update that rating, and keep it anonymous.
    v_participant := NULL;
    v_browser := p_browser_hash;
  ELSIF v_participant IS NULL THEN
    v_browser := COALESCE(p_session_hash, p_browser_hash);
  END IF;

  IF v_participant IS NOT NULL AND p_real_work IS NOT NULL THEN
    INSERT INTO public.challenge_completions (participant_id, challenge_id) VALUES (v_participant, p_challenge_id) ON CONFLICT DO NOTHING;
  END IF;
  INSERT INTO public.challenge_feedback (challenge_id, participant_id, browser_hash, useful, comment, real_work)
  VALUES (p_challenge_id, v_participant, v_browser, p_useful, NULLIF(p_comment, ''), p_real_work)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    UPDATE public.challenge_feedback SET
      useful = COALESCE(p_useful, useful),
      comment = CASE WHEN p_comment IS NULL THEN comment ELSE NULLIF(p_comment, '') END,
      real_work = COALESCE(p_real_work, real_work),
      updated_at = now()
    WHERE challenge_id = p_challenge_id AND (participant_id = v_participant OR browser_hash = v_browser);
  END IF;
END;
$$;

-- Deletes everything this browser sent: the signup with its completions and answers, and any anonymous rating.
CREATE FUNCTION public.challenge_leave(p_session_hash TEXT, p_browser_hash TEXT)
RETURNS VOID LANGUAGE sql SET search_path = '' AS $$
  DELETE FROM public.challenge_feedback WHERE browser_hash IN (p_session_hash, p_browser_hash);
  DELETE FROM public.challenge_participants WHERE session_hash = p_session_hash;
$$;

-- From an email link. False if the link is unknown.
CREATE FUNCTION public.challenge_unsubscribe(p_token UUID, p_delete BOOLEAN)
RETURNS BOOLEAN LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF p_delete THEN
    DELETE FROM public.challenge_participants WHERE unsubscribe_token = p_token;
  ELSE
    UPDATE public.challenge_participants
    SET updates_consent = false, unsubscribed_at = COALESCE(unsubscribed_at, now())
    WHERE unsubscribe_token = p_token;
  END IF;
  RETURN FOUND;
END;
$$;

-- The only numbers the public sees. "helped" counts people, not answers.
CREATE FUNCTION public.challenge_public_counts()
RETURNS JSONB LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'joined', (SELECT count(*) FROM public.challenge_participants),
    'challenges', (SELECT count(*) FROM public.challenge_catalogue WHERE released_at <= now()),
    'helped', (SELECT count(DISTINCT participant_id) FROM public.challenge_feedback WHERE real_work = 'helped' AND participant_id IS NOT NULL)
  );
$$;

CREATE FUNCTION public.challenge_owner_report(p_rows INTEGER)
RETURNS JSONB LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT public.challenge_public_counts() || jsonb_build_object(
    'opted_in', (SELECT count(*) FROM public.challenge_participants WHERE updates_consent),
    'by_challenge', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.created_at), '[]') FROM (
      SELECT c.id, c.title, c.created_at,
        (SELECT count(*) FROM public.challenge_completions x WHERE x.challenge_id = c.id) AS completed,
        count(*) FILTER (WHERE f.participant_id IS NOT NULL AND f.useful = 'yes') AS joined_yes,
        count(*) FILTER (WHERE f.participant_id IS NOT NULL AND f.useful = 'somewhat') AS joined_somewhat,
        count(*) FILTER (WHERE f.participant_id IS NOT NULL AND f.useful = 'no') AS joined_no,
        count(*) FILTER (WHERE f.browser_hash IS NOT NULL AND f.useful = 'yes') AS anonymous_yes,
        count(*) FILTER (WHERE f.browser_hash IS NOT NULL AND f.useful = 'somewhat') AS anonymous_somewhat,
        count(*) FILTER (WHERE f.browser_hash IS NOT NULL AND f.useful = 'no') AS anonymous_no,
        count(*) FILTER (WHERE f.participant_id IS NOT NULL AND f.real_work = 'not_yet') AS not_yet,
        count(*) FILTER (WHERE f.participant_id IS NOT NULL AND f.real_work = 'did_not_help') AS did_not_help,
        count(*) FILTER (WHERE f.participant_id IS NOT NULL AND f.real_work = 'helped') AS helped,
        count(*) FILTER (WHERE f.browser_hash IS NOT NULL AND f.real_work IS NOT NULL) AS uncounted_real_work
      FROM public.challenge_catalogue c LEFT JOIN public.challenge_feedback f ON f.challenge_id = c.id
      GROUP BY c.id
    ) t),
    'enrolments', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC), '[]') FROM (
      SELECT email, created_at, join_source, updates_consent, unsubscribed_at
      FROM public.challenge_participants ORDER BY created_at DESC LIMIT p_rows
    ) t),
    'comments', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.updated_at DESC), '[]') FROM (
      SELECT f.updated_at, c.title, f.useful, f.comment, f.participant_id IS NOT NULL AS joined
      FROM public.challenge_feedback f JOIN public.challenge_catalogue c ON c.id = f.challenge_id
      WHERE f.comment IS NOT NULL ORDER BY f.updated_at DESC LIMIT p_rows
    ) t)
  );
$$;

-- For the CSV: people who agreed to emails and haven't unsubscribed.
CREATE FUNCTION public.challenge_owner_emails()
RETURNS JSONB LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'email', email, 'created_at', created_at, 'updates_consent_at', updates_consent_at,
    'updates_consent_source', updates_consent_source, 'unsubscribe_token', unsubscribe_token
  ) ORDER BY created_at), '[]') FROM public.challenge_participants WHERE updates_consent;
$$;

-- Supabase lets the public key run new functions by default, so take that away from each one.
DO $$
DECLARE
  f REGPROCEDURE;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.challenge_take(text,integer,integer)', 'public.challenge_join(text,text,text,text,boolean,text[])',
    'public.challenge_complete(text,text)', 'public.challenge_answer(text,text,text,text,text,text)',
    'public.challenge_leave(text,text)', 'public.challenge_unsubscribe(uuid,boolean)', 'public.challenge_public_counts()',
    'public.challenge_owner_report(integer)', 'public.challenge_owner_emails()'
  ]::REGPROCEDURE[] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
