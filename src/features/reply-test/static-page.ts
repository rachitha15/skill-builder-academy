import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import meta from './page-meta.json';

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The site shell with this route's title, share text, canonical URL and noindex. */
export function renderReplyTestHtml(html: string): string {
  const { title, description, url } = meta.replyTest;
  const swap = (source: string, pattern: RegExp, value: string) => {
    if (!pattern.test(source)) throw new Error(`reply-test page: index.html no longer matches ${pattern}`);
    return source.replace(pattern, (_all, before: string, after: string) => before + escapeAttr(value) + after);
  };
  const metaTag = (key: string) => new RegExp(`(<meta (?:name|property)="${key}" content=")[^"]*(")`);
  let out = swap(html, /(<title>)[^<]*(<\/title>)/, title);
  for (const [key, value] of [
    ['description', description], ['og:title', title], ['og:description', description], ['og:url', url],
    ['twitter:title', title], ['twitter:description', description],
  ]) out = swap(out, metaTag(key), value);
  out = swap(out, /(<link rel="canonical" href=")[^"]*(")/, url);
  return meta.indexable ? out : out.replace('</title>', '</title>\n    <meta name="robots" content="noindex" />');
}

/**
 * Link previews don't run JavaScript, so the build also writes reply-test/index.html.
 * If a host ignores the file, the SPA rewrite still serves the route.
 */
export function replyTestPage(): Plugin {
  let outDir = 'dist';
  return {
    name: 'reply-test-page',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const html = renderReplyTestHtml(readFileSync(path.join(outDir, 'index.html'), 'utf8'));
      mkdirSync(path.join(outDir, 'reply-test'), { recursive: true });
      writeFileSync(path.join(outDir, 'reply-test', 'index.html'), html);
    },
  };
}
