const nav = document.querySelector<HTMLElement>('[data-nav]');
if (nav) {
  const groups = [...nav.querySelectorAll<HTMLDetailsElement>('[data-nav-group]')];
  const updateBorder = () => nav.classList.toggle('scrolled', window.scrollY > 8);
  updateBorder();
  window.addEventListener('scroll', updateBorder, { passive: true });

  for (const group of groups) {
    group.addEventListener('toggle', () => {
      if (!group.open) return;
      for (const other of groups) {
        if (other !== group && !other.contains(group) && !group.contains(other)) other.open = false;
      }
    });
  }
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const target = event.target;
    if (target.closest('[data-nav]') && !target.closest('a')) return;
    for (const group of groups) group.open = false;
  });
  nav.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !(event.target instanceof Element)) return;
    const open = event.target.closest<HTMLDetailsElement>('details[open][data-nav-group]');
    if (!open) return;
    open.open = false;
    open.querySelector('summary')?.focus();
    event.preventDefault();
  });
}

for (const root of document.querySelectorAll<HTMLElement>('[data-tabs]')) {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const copy = root.querySelector<HTMLButtonElement>('[data-copy]');

  function selectTab(selected: HTMLButtonElement) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      const panelId = tab.getAttribute('aria-controls');
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) panel.hidden = !active;
    }
    if (copy && selected.dataset.cmd) copy.dataset.copy = selected.dataset.cmd;
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const destination = ({
        ArrowLeft: (index - 1 + tabs.length) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      } as Record<string, number>)[event.key];
      const next = destination === undefined ? undefined : tabs[destination];
      if (!next) return;
      event.preventDefault();
      next.focus();
      selectTab(next);
    });
  });
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  const label = button.querySelector<HTMLElement>('[data-copy-label]');
  const initialLabel = label?.textContent ?? '';
  let reset: ReturnType<typeof setTimeout>;
  button.addEventListener('click', async () => {
    const value = button.dataset.copy;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (label) label.textContent = 'Copied';
      button.classList.add('copied');
    } catch {
      if (label) label.textContent = 'Copy failed';
    }
    clearTimeout(reset);
    reset = setTimeout(() => {
      if (label) label.textContent = initialLabel;
      button.classList.remove('copied');
    }, 1800);
  });
}
