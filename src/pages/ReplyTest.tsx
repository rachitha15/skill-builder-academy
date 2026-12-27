import { analytics } from '@/features/reply-test/analytics';
import { LIVE_PROVIDER } from '@/features/reply-test/config';
import { createLiveDrafts } from '@/features/reply-test/live-drafts';
import { ReplyTest } from '@/features/reply-test/ReplyTest';
import { usePageMeta } from '@/features/reply-test/use-page-meta';

const live = LIVE_PROVIDER
  ? createLiveDrafts({
      provider: LIVE_PROVIDER,
      baseUrl: import.meta.env.VITE_SUPABASE_URL,
      publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    })
  : null;

const ReplyTestPage = () => {
  usePageMeta();
  return <ReplyTest live={live} analytics={analytics} />;
};

export default ReplyTestPage;
