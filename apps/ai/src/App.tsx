import { threadLabel } from './lib/conversation-storage';
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getCurrentTheme,
  subscribeTheme,
  toggleSiteTheme,
} from '@newmaybe/design-tokens/browser-theme';
import { resolveSubdomainBrowser as resolve } from '@newmaybe/content/utils';
import {
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  SquarePen,
  Moon,
  Sun,
  Settings2,
  BookOpen,
  History,
  Compass,
  PenLine,
  MessageCircle,
  Image,
  Leaf,
  NotebookPen,
  X,
  Square,
  Sprout,
  Shuffle,
} from 'lucide-react';
import { useChat } from './hooks/useChat';
import ChatMessage from './components/ChatMessage';
import { Panel, HistoryPanel, SettingsPanel, Directory, Picker } from './components/Panels';
import MarkdownText from './components/MarkdownText';
import { destinations, tools, transfer } from './lib/tools';

const CapturePad = lazy(() => import('./components/CapturePad'));
const panels = {
  history: '历史对话',
  settings: '设置',
  works: '选择共读作品',
  directory: '全站工具',
  draft: '灵感笔记',
  transfer: '带着文字继续',
};
const prompts = [
  { icon: Leaf, label: '了解 Lin', text: '我想了解 Lin，推荐几篇能读懂他的作品。' },
  { icon: Compass, label: '探索网站', text: '第一次来 newmaybe，带我逛逛。' },
  { icon: BookOpen, label: '阅读学习', text: '帮我制定一个七天的古文研习计划。' },
  { icon: PenLine, label: '写点什么', text: '请帮我润色下面这段文字，保留我的语气。\n' },
  { icon: Image, label: '制作卡片', text: '做一张送给远行朋友的卡片，含蓄一点。' },
  { icon: MessageCircle, label: '随便聊聊', text: '今天我们来聊聊' },
];
const examples = [
  '我只记得一句“风却不是你”，出自哪首诗？',
  '带我读《庄子》的《逍遥游》',
  '想找个安静的地方写点东西，去哪儿？',
  '给我做一张竹青色的卡片，写“山水有相逢”',
  '文友雅集怎么投稿？',
  '帮我安排七天的古诗阅读计划',
  '对比《记忆里的雨巷》和《那年，那人，那条路》的结尾',
  '在图谱里看看《北漂散记》的关联',
  '想练习仿写，从哪里开始？',
];
export default function App() {
  const chat = useChat();
  const { thread, output } = chat;
  const working = output !== null;
  const home = !thread.messages.length;
  const theme = useSyncExternalStore(subscribeTheme, getCurrentTheme, () => 'light');
  const [panel, show] = useState<keyof typeof panels | null>(null);
  const [seenPad, setSeenPad] = useState(false);
  const [page, cycle] = useState(0);
  const close = () => show(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const activeBook = chat.library.find((b) => b.id === thread.chapter?.id);
  const chapter = thread.chapter;
  function focus() {
    requestAnimationFrame(() => area.current?.focus());
  }
  function prefill(text: string) {
    if (thread.draft.trim() && thread.draft !== text && !confirm('用这段文字替换输入框里的草稿？'))
      return;
    chat.change({ draft: text });
    focus();
  }
  useEffect(() => {
    const el = area.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight + 3, 180) + 'px';
    }
  }, [thread.draft, home]);
  useEffect(() => {
    follow.current = true;
  }, [thread.id, thread.messages.length]);
  useEffect(() => {
    const el = log.current;
    if (!el || !follow.current) return;
    const latest = el.querySelector('.transcript > :last-child');
    if (latest && !working) {
      const top =
        latest.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
      el.scrollTop = Math.max(0, top - 26);
    } else el.scrollTop = el.scrollHeight;
  }, [thread.messages.length, thread.id, output, working]);
  const open = (key: keyof typeof panels) => {
    if (key === 'draft') setSeenPad(true);
    show(key);
  };
  const recent = chat.threads.filter((t) => t.id !== thread.id).slice(0, 3);
  const composer = (
    <div className="compose-area">
      {chat.storageError && <p role="alert">暂存失败，请复制重要文字后再离开。</p>}
      {chat.settings.provider === 'free' && chat.freeTurnsLeft <= 3 && (
        <div className="row quota-notice">
          <span>
            {chat.freeTurnsLeft
              ? '今日免费问答还剩 ' + chat.freeTurnsLeft + ' 次'
              : '今日免费次数已用完，查句、导览和本地排版仍可用'}
          </span>
          <button type="button" onClick={() => open('settings')}>
            切换模型
          </button>
        </div>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (!working) void chat.send();
        }}
      >
        {(thread.pins.length > 0 || chapter) && (
          <div className="row pins">
            {chapter && (
              <button type="button" onClick={() => chat.change({ chapter: undefined })}>
                {activeBook
                  ? activeBook.title + ' · ' + (activeBook.chapters[chapter.index] ?? '章节未收录')
                  : '书房共读'}
                <X />
              </button>
            )}
            {thread.pins.map((id) => (
              <button
                type="button"
                key={id}
                onClick={() => chat.change({ pins: thread.pins.filter((p) => p !== id) })}
              >
                {chat.corpus.find((d) => d.id === id)?.title ?? '主站作品'}
                <X />
              </button>
            ))}
          </div>
        )}
        <textarea
          ref={area}
          rows={home ? 2 : 1}
          aria-label="消息"
          placeholder={chapter || thread.pins.length ? '想从哪一句开始读？' : '告诉我你的想法…'}
          value={thread.draft}
          onChange={(e) => chat.change({ draft: e.target.value })}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              window.matchMedia('(pointer:fine)').matches
            ) {
              e.preventDefault();
              if (!working) void chat.send();
            }
          }}
        />
        <div className="compose-actions">
          <button type="button" onClick={() => open('works')}>
            <BookOpen />
            共读作品
          </button>
          <button type="button" onClick={() => open('directory')}>
            <Compass />
            全站工具
          </button>
          <button
            type="button"
            aria-label="灵感笔记"
            title="灵感笔记"
            onClick={() => open('draft')}
          >
            <NotebookPen />
            <span>灵感笔记</span>
          </button>
          {thread.draft.trim() && (
            <button
              type="button"
              aria-label="带着文字继续"
              title="带着文字继续"
              onClick={() => open('transfer')}
            >
              <ArrowUpRight />
            </button>
          )}
          {working ? (
            <button type="button" className="send" aria-label="停止回答" onClick={chat.stop}>
              <Square />
            </button>
          ) : (
            <button className="send" type="submit" aria-label="发送" title="发送">
              <ArrowUp />
            </button>
          )}
        </div>
      </form>
    </div>
  );

  return (
    <div className="assistant">
      <header className="mast">
        <a
          className="nm-brand"
          href={resolve('https://newmaybe.com/')}
          aria-label="返回主站 newmaybe"
        >
          <span className="nm-brand-seal" aria-hidden="true">
            园
          </span>
          <span className="nm-brand-text">
            <span className="nm-brand-word">
              newmaybe<span className="nm-brand-dot">.</span>
              <span className="nm-brand-sub">ai</span>
            </span>
            <span className="nm-brand-name">AI 园丁</span>
          </span>
        </a>
        <nav aria-label="对话操作">
          <button
            aria-label="新对话"
            title="新对话"
            onClick={() => {
              chat.switchTo();
              focus();
            }}
          >
            <SquarePen />
            <span>新对话</span>
          </button>
          <button aria-label="历史对话" title="历史对话" onClick={() => open('history')}>
            <History />
            <span>历史</span>
          </button>
          <button
            aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
            title="切换主题"
            onClick={() => toggleSiteTheme()}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </button>
          <button aria-label="设置" title="设置" onClick={() => open('settings')}>
            <Settings2 />
          </button>
        </nav>
      </header>
      {home ? (
        <main className="home">
          <section className="intro">
            <Sprout aria-hidden="true" strokeWidth={1.4} />
            <h1>今天，想做些什么？</h1>
            <p>陪你阅读、创作，也带你逛逛 newmaybe。</p>
          </section>
          {composer}
          <div className="shortcuts">
            {prompts.map(({ icon: Icon, label, text }) => (
              <button key={label} onClick={() => prefill(text)}>
                <Icon />
                {label}
              </button>
            ))}
          </div>
          <section className="examples">
            <div className="section-head">
              <h2>{recent.length && !page ? '最近的对话' : '不妨这样问'}</h2>
              <button onClick={() => cycle((p) => (p + 1) % 3)}>
                <Shuffle />
                {recent.length && !page ? '看看示例' : '换一组'}
              </button>
            </div>
            {recent.length && !page
              ? recent.map((t) => (
                  <button key={t.id} onClick={() => chat.switchTo(t)}>
                    <span>{threadLabel(t)}</span>
                    <ArrowRight />
                  </button>
                ))
              : examples.slice(page * 3, page * 3 + 3).map((q) => (
                  <button key={q} onClick={() => prefill(q)}>
                    <span>{q}</span>
                    <ArrowUpRight />
                  </button>
                ))}
          </section>
        </main>
      ) : (
        <main className="conversation">
          <div
            className="scroll"
            ref={log}
            onScroll={(e) => {
              const el = e.currentTarget;
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
            }}
          >
            <div className="transcript" role="log" aria-label="当前对话">
              {thread.messages.map((m, i) => (
                <ChatMessage
                  key={m.id}
                  chat={chat}
                  msg={m}
                  last={i === thread.messages.length - 1}
                />
              ))}
              {working && (
                <div className="answer" role="status">
                  {output ? (
                    <MarkdownText text={output} />
                  ) : (
                    <span className="waiting">{chat.status}</span>
                  )}
                </div>
              )}
              {!working && thread.messages.at(-1)?.role === 'user' && (
                <button
                  className="text-action"
                  onClick={() => void chat.send(thread.messages.at(-1)?.text, true)}
                >
                  重新发送
                </button>
              )}
            </div>
          </div>
          {composer}
        </main>
      )}
      {panel && panel !== 'draft' && (
        <Panel open title={panels[panel]} close={close}>
          {panel === 'settings' && <SettingsPanel chat={chat} close={close} />}
          {panel === 'history' && <HistoryPanel chat={chat} close={close} />}
          {panel === 'works' && <Picker chat={chat} close={close} />}
          {panel === 'directory' && <Directory />}
          {panel === 'transfer' && (
            <div className="entries">
              {destinations.map((id) => (
                <a key={id} href={transfer(id, thread.draft)} target="_blank" rel="noreferrer">
                  {id === 'submit' ? '带到雅集，确认后导入草稿' : tools[id][0]}
                  <ArrowUpRight />
                </a>
              ))}
            </div>
          )}
        </Panel>
      )}
      {seenPad && (
        <Panel open={panel === 'draft'} title={panels.draft} wide close={close}>
          <Suspense fallback="正在打开笔记…">
            <CapturePad
              {...chat.settings}
              customBaseUrl={chat.settings.baseUrl}
              onUse={(text) => {
                prefill(text);
                close();
              }}
              reserveFreeTurn={chat.reserveFreeTurn}
            />
          </Suspense>
        </Panel>
      )}
    </div>
  );
}
