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

/** Title, share text and noindex for this route only. Site defaults return on exit. */
export function usePageMeta(): void {
  useEffect(() => {
    const apply = ({ title, description, url }: { title: string; description: string; url: string }) => {
      document.title = title;
      for (const [attr, key, content] of [
        ['name', 'description', description], ['property', 'og:title', title], ['property', 'og:description', description],
        ['property', 'og:url', url], ['name', 'twitter:title', title], ['name', 'twitter:description', description],
      ] as const) upsert(attr, key).content = content;
      document.head.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
    };
    apply(meta.replyTest);
    const robots = meta.indexable ? null : upsert('name', 'robots');
    if (robots) robots.content = 'noindex';
    return () => {
      apply(meta.site);
      document.head.querySelector('meta[name="robots"]')?.remove();
    };
  }, []);
}
