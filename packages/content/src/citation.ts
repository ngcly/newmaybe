// Note: see .agents/notes/implemented/2026-12-30-graph-workspace.md
// The draft carries editable plain text. A citation is optional and never establishes identity.
export interface Citation {
  version: 1;
  title: string;
  author: string;
  source: string;
  url: string;
  date: string;
}
export function parseCitation(value: string | null): Citation | undefined {
  if (!value || value.length > 4096) return;
  try {
    const c = JSON.parse(value);
    if (
      c?.version !== 1 ||
      ![c.title, c.author, c.source, c.date, c.url].every(
        (t) => typeof t === 'string' && t.length <= 1024,
      ) ||
      !c.title.trim() ||
      !c.author.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(c.date)
    )
      return;
    const u = new URL(c.url);
    if (
      !['https://newmaybe.com', 'http://localhost:4321'].includes(u.origin) ||
      u.username ||
      u.password ||
      u.search ||
      !/^\/(writing|notes|memory|fragments|excerpts)\//.test(u.pathname)
    )
      return;
    return {
      version: 1,
      title: c.title,
      author: c.author,
      source: c.source,
      date: c.date,
      url: u.href,
    };
  } catch {
    return;
  }
}
