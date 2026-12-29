import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.json' }),
  schema: z.object({
    title: z.string(),
    year: z.number().int(),
    category: z.string(),
    href: z.string().default('#'),
    description: z.string(),
    colors: z.tuple([hex, hex]),
    image: z.string().default(''),
    tech: z.array(z.string()).default([]),
    order: z.number().int(),
  }),
});

const credentials = defineCollection({
  loader: glob({ base: './src/content/credentials', pattern: '**/*.json' }),
  schema: z.object({
    title: z.string(),
    kind: z.enum(['certificate', 'qualification']),
    issuer: z.string(),
    year: z.number().int(),
    description: z.string().default(''),
    credentialUrl: z.string().default(''),
    file: z.string().default(''),
    order: z.number().int().default(0),
  }),
});

export const collections = { projects, credentials };
