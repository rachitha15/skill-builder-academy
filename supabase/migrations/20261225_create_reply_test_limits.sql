-- Shared spending limits for the Reply Test's optional live mode.
-- Holds counters only: no content, email, name or raw address.
-- Curated mode never touches this table.
CREATE TABLE IF NOT EXISTS public.reply_test_counters (
  bucket TEXT PRIMARY KEY,
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS reply_test_counters_expires_at_idx ON public.reply_test_counters(expires_at);

-- RLS with no policies: anonymous and signed-in clients can't read or write.
ALTER TABLE public.reply_test_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reply_test_counters FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reply_test_counters TO service_role;

-- Reserves one provider attempt against three limits, or none at all.
-- Returns 'ok', 'daily', 'session' or 'ip'.
CREATE OR REPLACE FUNCTION public.reply_test_reserve_call(
  p_exercise_id TEXT,
  p_client_hash TEXT,
  p_daily_limit INTEGER,
  p_session_limit INTEGER,
  p_ip_limit INTEGER
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_day TEXT := 'day:' || to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD');
  v_session TEXT := 'exercise:' || p_exercise_id;
  v_ip TEXT := 'ip:' || to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD-HH24') || ':' || p_client_hash;
BEGIN
  IF p_exercise_id IS NULL OR p_client_hash IS NULL
     OR COALESCE(p_daily_limit, 0) < 1 OR COALESCE(p_session_limit, 0) < 1 OR COALESCE(p_ip_limit, 0) < 1 THEN
    RETURN 'daily';
  END IF;

  -- One caller at a time, so parallel requests can't both take the last slot.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('reply_test_reserve_call'));
  DELETE FROM public.reply_test_counters WHERE expires_at < v_now;

  IF COALESCE((SELECT used FROM public.reply_test_counters WHERE bucket = v_day), 0) >= p_daily_limit THEN
    RETURN 'daily';
  END IF;
  IF COALESCE((SELECT used FROM public.reply_test_counters WHERE bucket = v_session), 0) >= p_session_limit THEN
    RETURN 'session';
  END IF;
  IF COALESCE((SELECT used FROM public.reply_test_counters WHERE bucket = v_ip), 0) >= p_ip_limit THEN
    RETURN 'ip';
  END IF;

  INSERT INTO public.reply_test_counters AS c (bucket, used, expires_at) VALUES
    (v_day, 1, v_now + INTERVAL '2 days'),
    (v_session, 1, v_now + INTERVAL '1 day'),
    (v_ip, 1, v_now + INTERVAL '2 hours')
  ON CONFLICT (bucket) DO UPDATE SET used = c.used + 1;
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.reply_test_reserve_call(TEXT, TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reply_test_reserve_call(TEXT, TEXT, INTEGER, INTEGER, INTEGER) TO service_role;

COMMENT ON TABLE public.reply_test_counters IS 'Short-lived call counters that cap Reply Test live generation. No content or personal data.';
