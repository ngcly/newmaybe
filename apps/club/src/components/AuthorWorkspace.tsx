import IncomingDraft from './IncomingDraft';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, PenLine, Plus, RefreshCw } from 'lucide-react';
import { AuthorAPI, AuthorAPIError, manuscriptBackupKey } from '../lib/author-api';
import type { AuthorAccount, Manuscript, ManuscriptDraft, ManuscriptRevision } from '../types';
import { TOPICS } from '../data/topics';
import AuthorLoginSection from './AuthorLoginSection';
import AuthorAccountSection from './AuthorAccountSection';
import ManuscriptCard from './ManuscriptCard';
import { ManuscriptDetailPanel, ManuscriptRecoveryPanel } from './ManuscriptDetailPanel';
import './author-workspace.css';

const WriterModal = lazy(() => import('./WriterModal'));

const statusNames = {
  draft: '草稿',
  pending: '待审核',
  changes_requested: '需修改',
  published: '已发布',
  withdrawn: '已撤回',
};
function message(error: unknown) {
  return error instanceof Error ? error.message : '操作未完成，请重试';
}
function cleanDraft(value: ManuscriptDraft): ManuscriptDraft {
  return {
    title: value.title.trim(),
    content: value.content.trim(),
    topicId: value.topicId,
    authorSeal: value.authorSeal.trim(),
    seriesTitle: value.seriesTitle.trim(),
    goldenQuote: value.goldenQuote.trim(),
  };
}
function EditorSession({
  manuscript,
  user,
  initial,
  onClose,
}: {
  manuscript: Manuscript;
  user: AuthorAccount;
  initial: ManuscriptDraft;
  onClose: () => void;
}) {
  const version = useRef(manuscript.version);
  const saved = useRef(JSON.stringify(cleanDraft(manuscript.draft)));
  const queue = useRef(Promise.resolve());
  const blocked = useRef<Error | null>(null);
  const storageKey = manuscriptBackupKey(user.id, manuscript.id);
  const getVersion = useCallback(() => version.current, []);
  const save = useCallback(
    (input: ManuscriptDraft) => {
      const draft = cleanDraft(input);
      const task = queue.current
        .catch(() => {})
        .then(async () => {
          if (blocked.current) throw blocked.current;
          if (JSON.stringify(draft) === saved.current) return;
          try {
            const { manuscript: result } = await AuthorAPI.save(
              manuscript.id,
              version.current,
              draft,
            );
            version.current = result.version;
            saved.current = JSON.stringify(cleanDraft(result.draft));
            try {
              const backup = JSON.parse(localStorage.getItem(storageKey) || 'null');
              if (backup)
                localStorage.setItem(
                  storageKey,
                  JSON.stringify({ ...backup, version: result.version }),
                );
            } catch {
              /* Editor still has the draft if local backup is unavailable. */
            }
          } catch (error) {
            if (error instanceof AuthorAPIError && [401, 409].includes(error.status))
              blocked.current = error;
            throw error;
          }
        });
      queue.current = task;
      return task;
    },
    [manuscript.id, storageKey],
  );
  return (
    <Suspense fallback={<p role="status">正在打开编辑器…</p>}>
      <WriterModal
        topics={TOPICS}
        isOpen
        initialDraft={{ ...initial, author: user.penName }}
        storageKey={storageKey}
        getVersion={getVersion}
        onSave={save}
        onClose={onClose}
        onSubmitArticle={async (draft) => {
          await save({
            ...draft,
            authorSeal: draft.authorSeal || '',
            seriesTitle: draft.seriesTitle || '',
            goldenQuote: draft.goldenQuote || '',
          });
          await AuthorAPI.action(manuscript.id, version.current, 'submit');
        }}
      />
    </Suspense>
  );
}

export default function AuthorWorkspace() {
  const admin = window.location.pathname === '/admin';
  const [user, setUser] = useState<AuthorAccount | null>(null);
  const [items, setItems] = useState<Manuscript[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [penName, setPenName] = useState('');
  const [editor, setEditor] = useState<{ manuscript: Manuscript; initial: ManuscriptDraft } | null>(
    null,
  );
  const [recovery, setRecovery] = useState<{
    manuscript: Manuscript;
    draft: ManuscriptDraft;
  } | null>(null);
  const [detail, setDetail] = useState<Manuscript | null>(null);
  const [revisions, setRevisions] = useState<ManuscriptRevision[]>([]);
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('all');
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const loadVersion = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++loadVersion.current;
    const { user: current } = await AuthorAPI.me();
    const result =
      current && (!admin || current.isAdmin) ? await AuthorAPI.list(admin, 0, filter) : null;
    if (version !== loadVersion.current) return;
    setUser(current);
    setPenName(current?.penName || '');
    setItems(result?.manuscripts || []);
    setNextOffset(result?.nextOffset ?? null);
  }, [admin, filter]);
  useEffect(() => {
    document.title = `${admin ? '投稿审核' : '我的文稿'} · 文友雅集`;
    void refresh()
      .catch((failure) => setError(message(failure)))
      .finally(() => setLoading(false));
  }, [refresh, admin]);
  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };
  const open = async (id: string) => {
    const { manuscript } = await AuthorAPI.get(id);
    const initial = manuscript.draft;
    try {
      const backup = JSON.parse(localStorage.getItem(manuscriptBackupKey(user!.id, id)) || 'null');
      if (
        backup?.draft &&
        typeof backup.draft.content === 'string' &&
        typeof backup.draft.title === 'string' &&
        JSON.stringify(cleanDraft({ ...initial, ...backup.draft })) !==
          JSON.stringify(cleanDraft(initial))
      ) {
        setRecovery({ manuscript, draft: { ...initial, ...backup.draft } });
        return;
      }
    } catch {
      /* A malformed backup must not block the cloud document. */
    }
    setEditor({ manuscript, initial });
  };
  const inspect = async (id: string) => {
    setDetail((await AuthorAPI.get(id, admin)).manuscript);
    setRevisions((await AuthorAPI.revisions(id, admin)).revisions);
    setNote('');
  };
  const change = async (item: Manuscript, action: string) => {
    if (
      action === 'withdraw' &&
      !window.confirm('撤回后原文及关联精选作品将停止公开，重新发布需要审核。确认撤回？')
    )
      return;
    await AuthorAPI.action(item.id, item.version, action, admin, note);
    setDetail(null);
    await refresh();
    setNotice(
      action === 'approve'
        ? '审核通过，文章已公开。'
        : action === 'reject'
          ? '已退回并附上修改意见。'
          : '文稿状态已更新。',
    );
  };
  return (
    <div className="author-space">
      <header className="author-top">
        <a href="/" className="author-brand">
          <ArrowLeft size={15} aria-hidden="true" />
          <span className="author-brand-seal" aria-hidden="true">
            文
          </span>
          文友雅集
        </a>
        <nav aria-label="作者导航">
          <a href="/me" aria-current={!admin ? 'page' : undefined}>
            我的文稿
          </a>
          {user?.isAdmin && (
            <a href="/admin" aria-current={admin ? 'page' : undefined}>
              投稿审核
            </a>
          )}
          <a href="/featured">
            一期一文 <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </nav>
      </header>
      <main className="author-main">
        <div className="author-heading">
          <div>
            <p className="author-kicker">
              文友雅集 <span aria-hidden="true">/</span> {admin ? '编辑来信' : '写作空间'}
            </p>
            <h1>{admin ? '投稿审核' : '我的文稿'}</h1>
            <p className="author-intro">
              {admin
                ? '认真读完每一篇文字，让反馈也成为写作的一部分。'
                : '把未完成的念头留在这里，慢慢写成篇章。'}
            </p>
          </div>
          <span className="author-heading-note" aria-hidden="true">
            一字一句，皆有回响。
          </span>
        </div>
        {!admin && (
          <IncomingDraft
            user={!!user}
            busy={busy}
            onImport={async (content) => {
              let created = false;
              await perform(async () => {
                const { manuscript } = await AuthorAPI.create();
                setEditor({ manuscript, initial: { ...manuscript.draft, content } });
                created = true;
              });
              return created;
            }}
          />
        )}
        {error && (
          <p role="alert" className="author-message author-message-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="author-message author-message-success">
            {notice}
          </p>
        )}
        {loading ? (
          <p role="status" className="author-loading">
            <BookOpen size={22} aria-hidden="true" />
            正在打开写作空间…
          </p>
        ) : !user ? (
          <AuthorLoginSection
            email={email}
            code={code}
            challenge={challenge}
            busy={busy}
            onEmailChange={setEmail}
            onCodeChange={setCode}
            onSubmit={() => {
              void perform(async () => {
                if (!challenge) {
                  const response = await AuthorAPI.code(email.trim());
                  setChallenge(response.challengeId);
                  setNotice('验证码已发送，10 分钟内有效。');
                } else {
                  await AuthorAPI.verify(email.trim(), challenge, code);
                  setCode('');
                  setChallenge('');
                  await refresh();
                }
              });
            }}
            onResetChallenge={() => {
              setChallenge('');
              setCode('');
              setNotice('可修改邮箱或重新发送，发送间隔至少 60 秒。');
            }}
          />
        ) : admin && !user.isAdmin ? (
          <p className="author-empty">
            此页面仅供管理员使用。<a href="/me">返回我的文稿</a>
          </p>
        ) : (
          <>
            <AuthorAccountSection
              user={user}
              penName={penName}
              busy={busy}
              onPenNameChange={setPenName}
              onSaveProfile={() =>
                void perform(async () => {
                  const result = await AuthorAPI.profile(penName);
                  setUser(result.user);
                  setNotice('笔名已更新；已发表文章保留当时署名，重新审核发布后更新。');
                })
              }
              onLogout={() =>
                void perform(async () => {
                  await AuthorAPI.logout();
                  loadVersion.current++;
                  setUser(null);
                  setItems([]);
                  setDetail(null);
                  setRecovery(null);
                  setRevisions([]);
                  setNextOffset(null);
                })
              }
            />
            <div className="author-toolbar">
              <div className="author-section-heading">
                <p className="author-kicker">
                  {admin ? '逐字细读，认真回应' : '从一行字，到一篇文章'}
                </p>
                <h2>{admin ? '等待审阅' : '文稿列表'}</h2>
              </div>
              {!admin && (
                <button
                  className="author-button-primary"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => {
                      const { manuscript } = await AuthorAPI.create();
                      setEditor({ manuscript, initial: manuscript.draft });
                    })
                  }
                >
                  <Plus size={16} aria-hidden="true" />
                  新建文稿
                </button>
              )}
              <button
                className="author-refresh"
                disabled={busy}
                onClick={() => void perform(refresh)}
              >
                <RefreshCw size={15} aria-hidden="true" />
                刷新
              </button>
            </div>
            {!admin && (
              <label className="author-filter">
                查看状态
                <select
                  disabled={busy}
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                >
                  <option value="all">全部</option>
                  {Object.entries(statusNames).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="author-list">
              {items
                .filter((item) => admin || filter === 'all' || item.status === filter)
                .map((item) => (
                  <ManuscriptCard
                    key={item.id}
                    item={item}
                    admin={admin}
                    busy={busy}
                    onEdit={(id) => void perform(() => open(id))}
                    onInspect={(id) => void perform(() => inspect(id))}
                    onCancel={(target) => void perform(() => change(target, 'cancel'))}
                    onWithdraw={(target) => void perform(() => change(target, 'withdraw'))}
                    onRemove={(target) => {
                      if (window.confirm('确认删除这篇尚未发布的文稿？此操作不可恢复。'))
                        void perform(async () => {
                          await AuthorAPI.remove(target.id, target.version);
                          localStorage.removeItem(manuscriptBackupKey(user.id, target.id));
                          await refresh();
                        });
                    }}
                  />
                ))}
              {items.filter((item) => admin || filter === 'all' || item.status === filter)
                .length === 0 && (
                <div className="author-empty">
                  <span className="author-empty-icon" aria-hidden="true">
                    <PenLine size={24} strokeWidth={1.2} />
                  </span>
                  <p>{admin ? '当前没有待审核投稿。' : '这里还没有文稿，写下第一行吧。'}</p>
                  <span>
                    {admin
                      ? '下一篇文字到来时，再一起细读。'
                      : '不必等灵感齐备，一点念头就可以开始。'}
                  </span>
                </div>
              )}
            </div>
          </>
        )}
        {user && nextOffset !== null && (
          <button
            className="author-load-more"
            disabled={busy}
            onClick={() =>
              void perform(async () => {
                const version = loadVersion.current;
                const result = await AuthorAPI.list(admin, nextOffset, filter);
                if (version !== loadVersion.current) return;
                setItems((previous) => [
                  ...new Map(
                    [...previous, ...result.manuscripts].map((item) => [item.id, item]),
                  ).values(),
                ]);
                setNextOffset(result.nextOffset);
              })
            }
          >
            加载更多文稿
          </button>
        )}
        {recovery && user && (
          <ManuscriptRecoveryPanel
            recovery={recovery}
            onUseLocal={() => {
              setEditor({ manuscript: recovery.manuscript, initial: recovery.draft });
              setRecovery(null);
            }}
            onUseCloud={() => {
              setEditor({
                manuscript: recovery.manuscript,
                initial: recovery.manuscript.draft,
              });
              setRecovery(null);
            }}
            onDismiss={() => setRecovery(null)}
          />
        )}
        {detail && (
          <ManuscriptDetailPanel
            detail={detail}
            revisions={revisions}
            admin={admin}
            busy={busy}
            note={note}
            onNoteChange={setNote}
            onApprove={() => void perform(() => change(detail, 'approve'))}
            onReject={() => void perform(() => change(detail, 'reject'))}
            onClose={() => setDetail(null)}
          />
        )}
      </main>
      <footer className="author-footer">
        <span>文友雅集 · 写作空间</span>
        <span>落笔有声，文字有友。</span>
      </footer>
      {editor && user && (
        <EditorSession
          key={editor.manuscript.id}
          manuscript={editor.manuscript}
          initial={editor.initial}
          user={user}
          onClose={() => {
            setEditor(null);
            void perform(refresh);
          }}
        />
      )}
    </div>
  );
}
