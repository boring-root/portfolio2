import type { CollectionEntry } from 'astro:content';

export type ProjectEntry = CollectionEntry<'projects'>;
export type PostEntry = CollectionEntry<'writing'>;

export const sortProjects = (list: ProjectEntry[]): ProjectEntry[] =>
  [...list].sort((a, b) => a.data.order - b.data.order);

export const sortPosts = (list: PostEntry[]): PostEntry[] =>
  [...list].sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

export const postHref = (post: PostEntry): string =>
  `/writing/${post.id}`;

export const readingTime = (body: string): number =>
  Math.max(1, Math.round(body.trim().split(/\s+/).length / 200));
