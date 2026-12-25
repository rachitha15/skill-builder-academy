import { analytics } from '@/features/reply-test/analytics';
import { LIVE_ENABLED } from '@/features/reply-test/config';
import { ReplyTest } from '@/features/reply-test/ReplyTest';
import { createLiveService, curatedService } from '@/features/reply-test/service';
import { usePageMeta } from '@/features/reply-test/use-page-meta';

const service = LIVE_ENABLED
  ? createLiveService({
      baseUrl: import.meta.env.VITE_SUPABASE_URL,
      publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    })
  : curatedService;

const ReplyTestPage = () => {
  usePageMeta();
  return <ReplyTest service={service} analytics={analytics} />;
};

export default ReplyTestPage;
