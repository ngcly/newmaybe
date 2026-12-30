export function edition(page: string) {
  const values = new URLSearchParams(location.search).getAll('piece');
  if (!values.length) return;
  const slug = values[0];
  const selected = Array.from(document.querySelectorAll<HTMLElement>('[data-piece]')).find(
    (e) => e.dataset.piece === slug,
  );
  if (values.length !== 1 || !selected) {
    document.getElementById(page)!.hidden = true;
    document.getElementById('unknown')!.hidden = false;
    for (const a of document.querySelectorAll<HTMLElement>('[data-retired]'))
      a.hidden = values.length !== 1 || a.dataset.retired !== slug;
    return null;
  }
  selected.hidden = false;
  const heading = selected.dataset.title;
  if (heading) {
    document.getElementById('lab-name')!.textContent = heading;
    document.title = heading + ' · newmaybe 实验室';
  }
  return slug;
}
