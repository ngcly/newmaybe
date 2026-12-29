import { lazy, Suspense, useState } from 'react';
import { ArrowUpRight, Copy, Check, RotateCcw, BookOpen, Network, ChevronDown } from 'lucide-react';
import { resolveSubdomainBrowser as resolve } from '@newmaybe/content/utils';
import type { Chat } from '../hooks/useChat';
import type { Message, Reference } from '../types';
import { chapterLink, destinations, graphLink, originLink, tools, transfer } from '../lib/tools';
import MarkdownText from './MarkdownText';
const PrintPreview = lazy(() => import('./PrintPreview'));

function Sources({ refs, chat }: { refs: Reference[]; chat: Chat }) {
  const { pins } = chat.thread;
  return (
    <div className="sources">
      {refs.map((ref, i) => {
        const href = originLink(ref.url);
        const doc = chat.corpus.find((d) => d.id === ref.id);
        const pinned = doc && pins.includes(doc.id);
        return (
          <details key={i}>
            <summary>
              <span>{ref.type}</span>
              <strong>{ref.title}</strong>
              <ChevronDown />
            </summary>
            {ref.date && <small>{ref.date}</small>}
            {ref.excerpt && <p className="passage">{ref.excerpt}</p>}
            <div className="row">
              {href && (
                <a href={href} target="_blank" rel="noreferrer">
                  打开原作 <ArrowUpRight />
                </a>
              )}
              {doc && (
                <>
                  <button
                    disabled={!pinned && pins.length >= 4}
                    onClick={() =>
                      chat.change({
                        pins: pinned ? pins.filter((id) => id !== doc.id) : [...pins, doc.id],
                      })
                    }
                  >
                    <BookOpen />
                    {pinned ? '移出共读' : '加入共读'}
                  </button>
                  <a href={graphLink(doc.id)} target="_blank" rel="noreferrer">
                    <Network />
                    图谱定位
                  </a>
                </>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function OutputActions({ text }: { text: string }) {
  const [copied, setCopied] = useState('');
  return (
    <div className="row message-actions">
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied('已复制');
          } catch {
            setCopied('请手动复制');
          }
        }}
      >
        {copied === '已复制' ? <Check /> : <Copy />}
        {copied || '复制'}
      </button>
      <details>
        <summary>
          带到其他工具 <ChevronDown />
        </summary>
        <div className="row">
          {destinations.map((id) => (
            <a key={id} href={transfer(id, text)} target="_blank" rel="noreferrer">
              {id === 'submit' ? '雅集草稿' : tools[id][0]}
              <ArrowUpRight />
            </a>
          ))}
        </div>
      </details>
    </div>
  );
}
function DraftImport({ draft, set }: { draft: string; set: (value: string) => void }) {
  return (
    <details className="import-draft">
      <summary>准备雅集草稿</summary>
      <textarea
        rows={5}
        aria-label="待导入正文"
        value={draft}
        onChange={(e) => set(e.target.value)}
        placeholder="在此粘贴正文，确认后在雅集新建文稿。"
      />
      {draft.trim() && (
        <a
          className="text-action"
          href={transfer('submit', draft)}
          rel="noreferrer"
          target="_blank"
        >
          带到雅集，确认后导入
          <ArrowUpRight />
        </a>
      )}
    </details>
  );
}
export default function ChatMessage({
  msg,
  chat,
  last,
}: {
  msg: Message;
  chat: Chat;
  last: boolean;
}) {
  const update = (patch: Partial<Message>) => chat.updateMessage(msg.id, patch);
  if (msg.role === 'user')
    return (
      <article className="question">
        <p>{msg.text}</p>
      </article>
    );
  const days = msg.days;
  const previous = chat.thread.messages.at(-2);
  return (
    <article className="answer">
      <MarkdownText text={msg.text} />
      {msg.failed && last && previous && (
        <button className="text-action" onClick={() => void chat.send(previous.text, true)}>
          <RotateCcw />
          重试
        </button>
      )}
      {msg.print && (
        <Suspense fallback={<p>正在排版…</p>}>
          <PrintPreview print={msg.print} edit={(print) => update({ print })} />
        </Suspense>
      )}
      {msg.references?.length ? <Sources refs={msg.references} chat={chat} /> : null}
      {days && (
        <div className="plan">
          <small>
            已完成 {days.filter((d) => d.done).length} / {days.length}
          </small>
          {days.map((d, i) => (
            <div key={i}>
              <input
                type="checkbox"
                aria-label={'完成第' + (i + 1) + '天'}
                checked={!!d.done}
                onChange={() =>
                  update({
                    days: days.map((day, j) => (i === j ? { ...day, done: !day.done } : day)),
                  })
                }
              />
              <div>
                <small>第 {i + 1} 天</small>
                <a href={resolve(chapterLink(d.id, d.index))} target="_blank" rel="noreferrer">
                  《{d.title}》{d.chapter} <ArrowUpRight />
                </a>
                <p>{d.task}</p>
              </div>
              <button
                onClick={() =>
                  chat.change({
                    chapter: { id: d.id, index: d.index },
                    pins: [],
                    draft: chat.thread.draft || '一起读读这一章。',
                  })
                }
              >
                共读
              </button>
            </div>
          ))}
        </div>
      )}
      {msg.tools?.length ? (
        <div className="row tools">
          {msg.tools.map((id) => (
            <a key={id} target="_blank" rel="noreferrer" href={resolve(tools[id][1])}>
              {tools[id][0]}
              <ArrowUpRight />
            </a>
          ))}
        </div>
      ) : null}
      {msg.manuscript !== undefined && (
        <DraftImport draft={msg.manuscript} set={(manuscript) => update({ manuscript })} />
      )}
      {!msg.failed && msg.manuscript === undefined && (
        <OutputActions text={msg.print?.text || msg.text} />
      )}
    </article>
  );
}
