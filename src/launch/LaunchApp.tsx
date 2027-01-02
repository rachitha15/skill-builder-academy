import type { ReactNode } from 'react';
import { lazy, Suspense, useEffect } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LoadBoundary } from '@/features/reply-test/LoadBoundary';
import meta from '@/features/reply-test/page-meta.json';
import { applyPageMeta } from '@/features/reply-test/use-page-meta';
import NotFound from '@/pages/NotFound';
import { CoursesComingSoon } from './CoursesComingSoon';
import { LaunchHome } from './LaunchHome';

// Nothing here may import a course page, course context or the Supabase client: this
// build must not be able to call the course functions or touch saved course progress.
// (The survey is a separate download, as it was: not linked, but old links still work.)
const ReplyTest = lazy(() => import('@/pages/ReplyTest'));
const Survey = lazy(() => import('@/pages/Survey'));
// Challenge #2, a private preview. vite.config.ts leaves it out of the live site. Nothing links to it.
const BriefingTest = import.meta.env.VITE_BRIEFING_TEST === 'true' ? lazy(() => import('@/pages/BriefingTest')) : null;

/** Title and share text for every page except the challenges, which set their own. */
function LaunchHead() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.getElementById('canonical-link')?.setAttribute('href', `https://untutorial.in${pathname}`);
    if (!/^\/(reply|briefing)-test\/?$/i.test(pathname)) applyPageMeta(meta.launchSite);
    if (/^\/course(\/|$)/i.test(pathname)) document.title = 'Courses are coming soon | Untutorial';
  }, [pathname]);
  return null;
}

/** Around each downloaded page, not the whole site, so Back from a failed one still works. */
const Download = ({ children }: { children: ReactNode }) => (
  <LoadBoundary>
    <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>
  </LoadBoundary>
);

/** The whole site while VITE_LAUNCH_MODE=reply-test. See docs/reply-test/LAUNCH-MODE.md. */
const LaunchApp = () => (
  <>
    <BrowserRouter>
      <LaunchHead />
      <Routes>
        <Route path="/" element={<LaunchHome />} />
        <Route path="/reply-test" element={<Download key="reply-test"><ReplyTest /></Download>} />
        {BriefingTest && <Route path="/briefing-test" element={<Download key="briefing-test"><BriefingTest /></Download>} />}
        <Route path="/course/*" element={<CoursesComingSoon />} />
        <Route path="/survey" element={<Download key="survey"><Survey /></Download>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
    <Analytics />
  </>
);

export default LaunchApp;
