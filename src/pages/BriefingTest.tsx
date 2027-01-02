import { tracker } from '@/features/briefing-test/analytics';
import { BriefingTest } from '@/features/briefing-test/BriefingTest';
import { PAGE_META } from '@/features/briefing-test/page-meta';
import { usePageMeta } from '@/features/reply-test/use-page-meta';

const BriefingTestPage = () => {
  usePageMeta(PAGE_META, false);
  return <BriefingTest tracker={tracker} />;
};

export default BriefingTestPage;
