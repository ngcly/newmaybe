export interface EcosystemApp {
  id: 'graph' | 'ai' | 'lab' | 'studio' | 'study' | 'club';
  name: string;
  enName: string;
  description: string;
  url: string;
  devUrl: string;
}

export const ECOSYSTEM_APPS: readonly EcosystemApp[] = [
  {
    id: 'graph',
    name: '知识图谱',
    enName: 'graph',
    description: '文章、笔记与念头之间的双向关联网络',
    url: 'https://graph.newmaybe.com',
    devUrl: 'http://localhost:4322',
  },
  {
    id: 'ai',
    name: 'AI 园丁',
    enName: 'ai',
    description: '站内导览、作品共读、创作与日常问答',
    url: 'https://ai.newmaybe.com',
    devUrl: 'http://localhost:4324',
  },
  {
    id: 'lab',
    name: '实验室',
    enName: 'lab',
    description: '读一则念头，拨开诗句、听雨、落墨或写作',
    url: 'https://lab.newmaybe.com',
    devUrl: 'http://localhost:4325',
  },
  {
    id: 'studio',
    name: '创作工坊',
    enName: 'studio',
    description: '海报、纸签卡片、文本排版与灵感引擎',
    url: 'https://studio.newmaybe.com',
    devUrl: 'http://localhost:4326',
  },
  {
    id: 'study',
    name: '林下书房',
    enName: 'study',
    description: '古典文库阅读、竖排赏析与仿写练习',
    url: 'https://study.newmaybe.com',
    devUrl: 'http://localhost:4327',
  },
  {
    id: 'club',
    name: '文友雅集',
    enName: 'club',
    description: '字里相逢、行间留白的写作社区与一期一文',
    url: 'https://club.newmaybe.com',
    devUrl: 'http://localhost:4328',
  },
] as const;

const SUBDOMAINS: [string, string][] = [
  ...ECOSYSTEM_APPS.map((app): [string, string] => [new URL(app.url).hostname, app.devUrl]),
  ['newmaybe.com', 'http://localhost:4321'],
];

export function resolveSubdomain(url: string, isDev: boolean): string {
  if (!isDev) return url;
  try {
    const parsed = new URL(url);
    for (const [domain, local] of SUBDOMAINS) {
      if (parsed.hostname === domain) {
        // Replace only the origin part, preserving the path and query string
        return url.replace(parsed.origin, local);
      }
    }
  } catch {
    // Invalid URL — return as-is
  }
  return url;
}

/** Browser-safe wrapper that automatically maps production subdomains to localhost in dev mode. */
export function resolveSubdomainBrowser(url: string): string {
  const isDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  return resolveSubdomain(url, isDev);
}

/** Open an editable draft without putting the text in a request or sending it to a model. */
export function aiDraftUrl(text: string): string {
  return (
    resolveSubdomainBrowser('https://ai.newmaybe.com/') + '#' + new URLSearchParams({ draft: text })
  );
}
