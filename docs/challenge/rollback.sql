-- Undoes supabase/migrations/20261227_create_challenge.sql.
-- This permanently deletes every signup, completion and answer. Export the emails first
-- (docs/challenge/README.md). It touches nothing else, and the Reply Test keeps working.
BEGIN;
DROP FUNCTION IF EXISTS public.challenge_owner_emails();
DROP FUNCTION IF EXISTS public.challenge_owner_report(INTEGER);
DROP FUNCTION IF EXISTS public.challenge_public_counts();
DROP FUNCTION IF EXISTS public.challenge_unsubscribe(UUID, BOOLEAN);
DROP FUNCTION IF EXISTS public.challenge_leave(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.challenge_answer(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.challenge_complete(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.challenge_join(TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT[]);
DROP FUNCTION IF EXISTS public.challenge_take(TEXT, INTEGER, INTEGER);
DROP TABLE IF EXISTS public.challenge_rate_limits;
DROP TABLE IF EXISTS public.challenge_feedback;
DROP TABLE IF EXISTS public.challenge_completions;
DROP TABLE IF EXISTS public.challenge_participants;
DROP TABLE IF EXISTS public.challenge_catalogue;
NOTIFY pgrst, 'reload schema';
COMMIT;
