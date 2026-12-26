import type { Plugin } from 'vite';
import meta from '../features/reply-test/page-meta.json';
import { rewriteHead } from '../features/reply-test/static-page';

/** index.html advertises the courses. This changes the served copy; the file itself stays as it is. */
export function renderLaunchHtml(html: string): string {
  const out = rewriteHead(html, meta.launchSite);
  const structuredData = /("description": )"[^"]*"/;
  if (!structuredData.test(out)) throw new Error('launch mode: no structured data description in index.html');
  return out.replace(structuredData, (_all, key: string) => key + JSON.stringify(meta.launchSite.description));
}

export function launchSite(): Plugin {
  return { name: 'reply-test-launch', transformIndexHtml: { order: 'pre', handler: renderLaunchHtml } };
}
