import { getCollection, type CollectionEntry } from 'astro:content';

type EditorialCollection = 'blog' | 'news';
export type Article = CollectionEntry<EditorialCollection>;

const articleDate = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export async function publishedEntries<T extends EditorialCollection>(collection: T) {
  const entries = await getCollection(collection, ({ data }) => data.draft === false);
  return entries.sort((a, b) => b.data.date.localeCompare(a.data.date) || a.id.localeCompare(b.id));
}

export function articleUrl(entry: Article) {
  return `/${entry.collection}/${encodeURIComponent(entry.id)}/`;
}

export function formatArticleDate(date: string) {
  return articleDate.format(new Date(date));
}
