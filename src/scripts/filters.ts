export function installArticleFilters() {
  for (const root of document.querySelectorAll('[data-article-filters]')) {
    const controls = root.querySelector<HTMLElement>('[data-filter-controls]');
    const search = root.querySelector<HTMLInputElement>('[data-filter-search]');
    const topic = root.querySelector<HTMLSelectElement>('[data-filter-topic]');
    const count = root.querySelector<HTMLElement>('[data-filter-count]');
    const empty = root.querySelector<HTMLElement>('[data-filter-empty]');
    if (!controls || !search || !topic || !count || !empty) continue;

    const articles = Array.from(root.querySelectorAll<HTMLElement>('[data-article-card]'), (card) => ({
      card,
      text: card.textContent?.toLowerCase() ?? '',
      topic: card.dataset.topic,
    }));

    const refresh = () => {
      const words = search.value.trim().toLowerCase().split(/\s+/);
      let visible = 0;

      for (const article of articles) {
        const matchesTopic = !topic.value || article.topic === topic.value;
        const matchesSearch = words.every((word) => article.text.includes(word));
        article.card.hidden = !(matchesTopic && matchesSearch);
        if (!article.card.hidden) visible += 1;
      }

      const status = visible === 1 ? '1 article' : `${visible} articles`;
      if (count.textContent !== status) count.textContent = status;
      empty.hidden = visible !== 0;
    };

    controls.hidden = false;
    search.addEventListener('input', refresh);
    topic.addEventListener('change', refresh);
    refresh();
  }
}
