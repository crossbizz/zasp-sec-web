// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { installArticleFilters } from '../src/scripts/filters';

describe('blog filters', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <section data-article-filters>
        <div data-filter-controls hidden>
          <input data-filter-search>
          <select data-filter-topic>
            <option value="">All topics</option>
            <option value="Agent security">Agent security</option>
            <option value="Code to cloud">Code to cloud</option>
          </select>
        </div>
        <p data-filter-count></p>
        <p data-filter-empty hidden>No posts found.</p>
        <article data-article-card data-topic="Agent security">Confirm agent permissions</article>
        <article data-article-card data-topic="Code to cloud">Confirm a production fix</article>
      </section>`;
  });

  it('combines the topic with a case-insensitive search', () => {
    installArticleFilters();
    const controls = document.querySelector<HTMLElement>('[data-filter-controls]')!;
    const search = document.querySelector<HTMLInputElement>('[data-filter-search]')!;
    const topic = document.querySelector<HTMLSelectElement>('[data-filter-topic]')!;

    expect(controls.hidden).toBe(false);
    topic.value = 'Agent security';
    topic.dispatchEvent(new Event('change'));
    search.value = 'CONFIRM';
    search.dispatchEvent(new Event('input'));

    const visibleCards = document.querySelectorAll('[data-article-card]:not([hidden])');
    expect(Array.from(visibleCards, (card) => card.textContent)).toEqual(['Confirm agent permissions']);
  });

  it('shows the empty state and restores cards when a search clears', () => {
    installArticleFilters();
    const search = document.querySelector<HTMLInputElement>('[data-filter-search]')!;
    const empty = document.querySelector<HTMLElement>('[data-filter-empty]')!;

    search.value = 'unmatched';
    search.dispatchEvent(new Event('input'));
    expect(empty.hidden).toBe(false);
    expect(document.querySelectorAll('[data-article-card]:not([hidden])')).toHaveLength(0);

    search.value = '';
    search.dispatchEvent(new Event('input'));
    expect(empty.hidden).toBe(true);
    expect(document.querySelectorAll('[data-article-card]:not([hidden])')).toHaveLength(2);
  });
});
