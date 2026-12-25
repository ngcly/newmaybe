import { spawn, type ChildProcess } from 'node:child_process';
import { basename } from 'node:path';
import type { Readable } from 'node:stream';
import { clearTimeout, setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';

export interface DevApp {
  name: string;
  workspace: string;
  port: number;
  label: string;
  color: string;
  extraArgs?: readonly string[];
}

export const DEV_APPS: readonly DevApp[] = [
  {
    name: 'main',
    workspace: 'apps/main',
    port: 4321,
    label: '主站',
    color: '\x1b[36m',
    extraArgs: ['--ignore-lock'],
  },
  {
    name: 'graph',
    workspace: 'apps/graph',
    port: 4322,
    label: '知识图谱',
    color: '\x1b[35m',
    extraArgs: ['--ignore-lock'],
  },
  { name: 'ai', workspace: 'apps/ai', port: 4324, label: 'AI 园丁', color: '\x1b[32m' },
  {
    name: 'lab',
    workspace: 'apps/lab',
    port: 4325,
    label: '交互实验',
    color: '\x1b[33m',
    extraArgs: ['--ignore-lock'],
  },
  { name: 'studio', workspace: 'apps/studio', port: 4326, label: '创作工坊', color: '\x1b[34m' },
  { name: 'study', workspace: 'apps/study', port: 4327, label: '林下书房', color: '\x1b[96m' },
  { name: 'club', workspace: 'apps/club', port: 4328, label: '文友雅集', color: '\x1b[95m' },
];

const RESET = '\x1b[0m';
const DIM = '\x1b[2m';
const RED = '\x1b[31m';
const PAD_WIDTH = Math.max(...DEV_APPS.map((app) => app.name.length));

export interface SelectionResult {
  help: boolean;
  apps: DevApp[];
}

export function selectApps(
  args: readonly string[],
  catalog: readonly DevApp[] = DEV_APPS,
): SelectionResult {
  if (args.some((arg) => arg === '-h' || arg === '--help')) {
    return { help: true, apps: [] };
  }

  const tokens = args
    .flatMap((arg) => arg.split(','))
    .map((token) => token.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { help: false, apps: [...catalog] };
  }

  const byName = new Map(catalog.map((app) => [app.name, app]));
  const selected: DevApp[] = [];
  const seen = new Set<string>();
  const unknown: string[] = [];

  for (const token of tokens) {
    const app = byName.get(token);
    if (!app) {
      unknown.push(token);
      continue;
    }
    if (!seen.has(app.name)) {
      seen.add(app.name);
      selected.push(app);
    }
  }

  if (unknown.length > 0) {
    const valid = catalog.map((app) => app.name).join(', ');
    throw new Error(`未知子应用：${unknown.join(', ')}。可选值：${valid}`);
  }

  return { help: false, apps: selected };
}

function formatPrefix(app: DevApp, useColor: boolean): string {
  const padded = app.name.padEnd(PAD_WIDTH);
  return useColor ? `${app.color}[${padded}]${RESET} ` : `[${padded}] `;
}

function pipeLines(stream: Readable | null, target: NodeJS.WriteStream, prefix: string): void {
  if (!stream) return;
  stream.setEncoding('utf8');
  let remainder = '';

  stream.on('data', (chunk: string) => {
    const combined = remainder + chunk;
    const lines = combined.split(/\r?\n/);
    remainder = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${prefix}${line}\n`);
    }
  });

  stream.on('end', () => {
    if (remainder.length > 0) {
      target.write(`${prefix}${remainder}\n`);
    }
  });
}

function killChildTree(child: ChildProcess, signal: 'SIGTERM' | 'SIGKILL'): void {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;

  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    return;
  }

  try {
    // Negative PID signals the entire process group (npm + astro/vite).
    process.kill(-child.pid, signal);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') {
      try {
        child.kill(signal);
      } catch {
        // Process already exited.
      }
    }
  }
}

function printHelp(): void {
  console.log('用法：');
  console.log('  npm run dev                    # 一次性启动全部 7 个子应用');
  console.log('  npm run dev -- main studio     # 按需启动指定子应用（支持空格或逗号分隔）');
  console.log('');
  console.log('可用子应用：');
  for (const app of DEV_APPS) {
    console.log(`  ${app.name.padEnd(PAD_WIDTH)}  http://localhost:${app.port}  ${app.label}`);
  }
}

function run(): void {
  let selection: SelectionResult;
  try {
    selection = selectApps(process.argv.slice(2));
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }

  if (selection.help) {
    printHelp();
    return;
  }

  const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
  const apps = selection.apps;

  console.log(`正在启动 ${apps.length} 个开发服务器（按 Ctrl+C 全部停止）：\n`);
  for (const app of apps) {
    const tag = formatPrefix(app, useColor);
    const url = `http://localhost:${app.port}`;
    const info = useColor ? `${DIM}${app.label}${RESET}` : app.label;
    console.log(`  ${tag}${url}  ${info}`);
  }
  console.log('');

  const isWin = process.platform === 'win32';
  const npmCmd = isWin ? 'npm.cmd' : 'npm';
  const children = new Map<string, ChildProcess>();
  let shuttingDown = false;
  let forceKillTimer: ReturnType<typeof setTimeout> | undefined;
  let failed = false;

  const maybeFinish = () => {
    if (children.size > 0) return;
    if (forceKillTimer) clearTimeout(forceKillTimer);
    process.exit(shuttingDown ? 0 : failed ? 1 : 0);
  };

  const shutdown = (reason: string) => {
    if (shuttingDown) {
      // Second Ctrl+C forces immediate termination.
      for (const child of children.values()) killChildTree(child, 'SIGKILL');
      process.exit(130);
    }
    shuttingDown = true;
    console.log(`\n收到 ${reason}，正在停止所有开发服务器...`);
    for (const child of children.values()) {
      killChildTree(child, 'SIGTERM');
    }
    forceKillTimer = setTimeout(() => {
      for (const child of children.values()) killChildTree(child, 'SIGKILL');
      process.exit(0);
    }, 3_000);
    forceKillTimer.unref();
    maybeFinish();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGHUP', () => shutdown('SIGHUP'));

  for (const app of apps) {
    const prefix = formatPrefix(app, useColor);
    const npmArgs = ['--silent', 'run', 'dev', '-w', app.workspace];
    if (app.extraArgs?.length) npmArgs.push('--', ...app.extraArgs);
    const child = spawn(npmCmd, npmArgs, {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: isWin,
      detached: !isWin,
      env: {
        ...process.env,
        ASTRO_TELEMETRY_DISABLED: '1',
        ...(useColor ? { FORCE_COLOR: '1' } : {}),
      },
    });

    children.set(app.name, child);
    pipeLines(child.stdout, process.stdout, prefix);
    pipeLines(child.stderr, process.stderr, prefix);

    child.on('error', (error) => {
      failed = true;
      const msg = useColor
        ? `${RED}启动失败：${error.message}${RESET}`
        : `启动失败：${error.message}`;
      process.stderr.write(`${prefix}${msg}\n`);
    });

    child.on('exit', (code, signal) => {
      children.delete(app.name);
      if (!shuttingDown && code !== 0) {
        failed = true;
        const detail = signal ? `信号 ${signal}` : `退出码 ${code ?? 'unknown'}`;
        const msg = useColor ? `${RED}已异常退出（${detail}）${RESET}` : `已异常退出（${detail}）`;
        process.stderr.write(`${prefix}${msg}\n`);
      }
      maybeFinish();
    });
  }
}

if (process.argv[1] && basename(process.argv[1]) === basename(fileURLToPath(import.meta.url))) {
  run();
}
