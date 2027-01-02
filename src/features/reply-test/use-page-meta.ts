import { useEffect } from 'react';
import meta from './page-meta.json';

const upsert = (attr: 'name' | 'property', key: string): HTMLMetaElement => {
  const existing = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (existing) return existing;
  const tag = document.createElement('meta');
  tag.setAttribute(attr, key);
  document.head.appendChild(tag);
  return tag;
};

export function applyPageMeta({ title, description, url }: { title: string; description: string; url: string }): void {
  document.title = title;
  for (const [attr, key, content] of [
    ['name', 'description', description], ['property', 'og:title', title], ['property', 'og:description', description],
    ['property', 'og:url', url], ['name', 'twitter:title', title], ['name', 'twitter:description', description],
  ] as const) upsert(attr, key).content = content;
}

/** Title, share text and noindex for this route only. Site defaults return on exit. */
export function usePageMeta(page: { title: string; description: string; url: string } = meta.replyTest, indexable = meta.indexable): void {
  useEffect(() => {
    applyPageMeta(page);
    const robots = indexable ? null : upsert('name', 'robots');
    if (robots) robots.content = 'noindex';
    return () => {
      applyPageMeta(meta.site);
      document.head.querySelector('meta[name="robots"]')?.remove();
    };
  }, [page, indexable]);
}
