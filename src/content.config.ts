import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const articleSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  date: z.iso.date(),
  draft: z.boolean().default(true),
});

function markdownIn(base: string) {
  return glob({
    base,
    pattern: '*.md',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
    deferRender: true,
  });
}

export const collections = {
  blog: defineCollection({
    loader: markdownIn('./src/data/blog'),
    schema: articleSchema.extend({ topic: z.string().trim().min(1) }),
  }),
  news: defineCollection({
    loader: markdownIn('./src/data/news'),
    schema: articleSchema,
  }),
};
