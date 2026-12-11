import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { site } from '../data/site';
import { sortPosts, postHref } from '../lib/content';

const escape = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const GET: APIRoute = async () => {
  const posts = sortPosts(await getCollection('writing'));
  const items = posts
    .map(
      (post) => `
    <item>
      <title>${escape(post.data.title)}</title>
      <link>${new URL(`${postHref(post)}/`, site.url).href}</link>
      <guid>${new URL(`${postHref(post)}/`, site.url).href}</guid>
      <pubDate>${post.data.date.toUTCString()}</pubDate>
      <description>${escape(post.data.excerpt)}</description>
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
