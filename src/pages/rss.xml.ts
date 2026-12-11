import type { APIRoute } from 'astro';
import { site } from '../data/site';
import { posts, sortPosts } from '../data/writing';

const escape = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const GET: APIRoute = () => {
  const items = sortPosts(posts)
    .map(
      (post) => `
    <item>
      <title>${escape(post.title)}</title>
      <link>${new URL(`/writing/${post.slug}/`, site.url).href}</link>
      <guid>${new URL(`/writing/${post.slug}/`, site.url).href}</guid>
      <pubDate>${new Date(post.date).toUTCString()}</pubDate>
      <description>${escape(post.excerpt)}</description>
    </item>`
    )
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escape(site.name)} — Writing</title>
    <link>${new URL('/', site.url).href}</link>
    <description>${escape(site.description)}</description>
    <language>en</language>${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
