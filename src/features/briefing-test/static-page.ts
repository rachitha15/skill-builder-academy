import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { rewriteHead } from '../reply-test/static-page';
import { PAGE_META } from './page-meta';

/**
 * The preview exists everywhere except on the live site. Vercel sets VERCEL_ENV while it builds, so
 * merging this by accident still publishes nothing.
 */
export const briefingTestIncluded = (env: Record<string, string | undefined>): boolean => env.VERCEL_ENV !== 'production';

export const renderBriefingTestHtml = (html: string): string =>
  rewriteHead(html, PAGE_META).replace('</title>', '</title>\n    <meta name="robots" content="noindex, nofollow" />');

/** Writes briefing-test/index.html, so noindex and the title don't depend on JavaScript. */
export function briefingTestPage(): Plugin {
  let outDir = 'dist';
  return {
    name: 'briefing-test-page',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const html = renderBriefingTestHtml(readFileSync(path.join(outDir, 'index.html'), 'utf8'));
      mkdirSync(path.join(outDir, 'briefing-test'), { recursive: true });
      writeFileSync(path.join(outDir, 'briefing-test', 'index.html'), html);
    },
  };
}
