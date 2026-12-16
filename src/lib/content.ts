import type { CollectionEntry } from 'astro:content';

export type ProjectEntry = CollectionEntry<'projects'>;
export type CredentialEntry = CollectionEntry<'credentials'>;

export const sortProjects = (list: ProjectEntry[]): ProjectEntry[] =>
  [...list].sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));

export const sortCredentials = (list: CredentialEntry[]): CredentialEntry[] =>
  [...list].sort(
    (a, b) =>
      a.data.order - b.data.order ||
      b.data.year - a.data.year ||
      a.data.title.localeCompare(b.data.title),
  );
