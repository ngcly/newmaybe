/** Scroll an element up to just below the sticky header, unless it already sits near the top. */
export function revealUnderNav(element: Element) {
  const navBottom = document.querySelector('.club-nav')?.getBoundingClientRect().bottom ?? 0;
  const top = element.getBoundingClientRect().top;
  const visible = window.visualViewport?.height ?? window.innerHeight;
  if (top >= navBottom && top <= navBottom + visible * 0.25) return;
  window.scrollTo({
    top: window.scrollY + top - navBottom - 16,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}
