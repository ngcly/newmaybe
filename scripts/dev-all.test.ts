import { describe, expect, it } from 'vitest';
import { DEV_APPS, selectApps } from './dev-all';
import { readWorkspaces } from './workspaces';

describe('dev-all launcher', () => {
  it('selects all apps when no arguments are passed', () => {
    const result = selectApps([]);
    expect(result.help).toBe(false);
    expect(result.apps.map((app) => app.name)).toEqual(DEV_APPS.map((app) => app.name));
  });

  it('selects a subset of apps by space or comma separated names and deduplicates', () => {
    const result = selectApps(['main,studio', 'ai', 'main']);
    expect(result.help).toBe(false);
    expect(result.apps.map((app) => app.name)).toEqual(['main', 'studio', 'ai']);
  });

  it('recognizes --help and -h flags', () => {
    expect(selectApps(['--help'])).toEqual({ help: true, apps: [] });
    expect(selectApps(['-h'])).toEqual({ help: true, apps: [] });
  });

  it('throws on unknown app names', () => {
    expect(() => selectApps(['main', 'nonexistent'])).toThrow(/未知子应用：nonexistent/);
  });

  it('covers every workspace under apps/ with unique ports', () => {
    const workspaceApps = readWorkspaces()
      .filter((w) => w.dir.startsWith('apps/'))
      .map((w) => w.dir)
      .sort();
    const configured = DEV_APPS.map((app) => app.workspace).sort();
    expect(configured).toEqual(workspaceApps);

    const ports = new Set(DEV_APPS.map((app) => app.port));
    expect(ports.size).toBe(DEV_APPS.length);
  });
});
