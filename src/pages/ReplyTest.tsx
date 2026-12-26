import { analytics } from '@/features/reply-test/analytics';
import { STYLE_PROVIDER } from '@/features/reply-test/config';
import { ReplyTest } from '@/features/reply-test/ReplyTest';
import { createStylist } from '@/features/reply-test/stylist';
import { usePageMeta } from '@/features/reply-test/use-page-meta';

const stylist = STYLE_PROVIDER
  ? createStylist({
      provider: STYLE_PROVIDER,
      baseUrl: import.meta.env.VITE_SUPABASE_URL,
      publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    })
  : null;

const ReplyTestPage = () => {
  usePageMeta();
  return <ReplyTest stylist={stylist} analytics={analytics} />;
};

export default ReplyTestPage;
