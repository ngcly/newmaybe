import { el, download, preview } from '../runtime/transfer';
import { countWords, incoming, type Target } from '../lib/transfer';
import { draft, sheet, type Draft, type Sheet } from '../lib/draft-store';
import { sound } from '../runtime/weather';
import { legacy, migrate } from '../lib/migrate';

const url = new URL(location.href);
const item = incoming(url);
const preset = url.searchParams.get('preset');
sound(preset === 'sit' ? 'sit' : 'write');
if (preset === 'sit' || preset === 'write') tools(true);
if (url.hash || url.search) history.replaceState(null, '', url.pathname);
const editor = el<HTMLTextAreaElement>('editor');
const status = el('saveStatus');
let revision = 0,
  temporary = false,
  dirty = false,
  composing = false,
  blocked = false;
let paused: Sheet | undefined, conflict: Draft | undefined;
let timer = 0,
  rest = 0,
  positionTimer = 0;
let pending: Promise<void> | undefined;
let channel: BroadcastChannel | undefined;
try {
  channel = new BroadcastChannel('newmaybe.lab.writer');
} catch {
  /* The transaction remains authoritative. */
}
function snapshot(): Sheet {
  return {
    body: editor.value,
    caret: editor.selectionStart,
    scroll: Math.max(0, editor.scrollTop),
  };
}
function say(text: string, error = false) {
  status.setAttribute('role', error ? 'alert' : 'status');
  status.textContent = text;
  el('retry').hidden = !error || !!conflict || temporary;
  el('rescue').hidden = !error || !!conflict;
}
function warn(text: string) {
  el('warning').hidden = !text;
  el('warning').textContent = text;
}
function count() {
  el('wordCount').textContent = '字数: ' + countWords(editor.value);
}
function reset(value: Sheet) {
  editor.value = value.body;
  editor.setSelectionRange(value.caret, value.caret);
  editor.scrollTop = value.scroll;
  el('insertion').hidden = true;
  count();
}
function display(row: Draft) {
  revision = row.revision;
  blocked = dirty = temporary = false;
  conflict = undefined;
  editor.disabled = editor.readOnly = false;
  el('mode').textContent = '仅本次写';
  el('conflict').hidden = true;
  el('fresh').hidden = false;
  reset(row);
  say(row.body ? '已保存于本机' : '自动保存于本地浏览器');
  if (row.recovery) {
    reset(row.recovery);
    compare(row);
  }
}
function compare(row: Draft) {
  conflict = row;
  const third = !!row.recovery && row.recovery.body !== editor.value;
  el('third').hidden = !third;
  el('use-mine').hidden = el('use-theirs').hidden = third;
  el('theirs').textContent = row.body;
  el('mine').textContent = editor.value;
  el('conflict').hidden = false;
  editor.readOnly = true;
  say('发现其他版本，请先核对', true);
  el('conflict').scrollIntoView({ block: 'nearest' });
}
async function resolveConflict(mine: boolean) {
  if (
    !conflict ||
    !el('third').hidden ||
    !confirm('确认保留' + (mine ? '此页' : '本机') + '版？请先下载另一份文字。')
  )
    return;
  const value = mine ? snapshot() : sheet(conflict.body);
  try {
    const result = await draft({ expected: conflict.revision, value, resolve: true });
    if (result.conflict) {
      compare(result.row);
      return;
    }
    editor.readOnly = false;
    display(result.row);
    channel?.postMessage(result.row.revision);
  } catch {
    say('保存失败，请先下载两份文字', true);
  }
}
el('download-mine').onclick = () => download(editor.value);
el('download-theirs').onclick = () => download(conflict!.body);
el('use-mine').onclick = () => void resolveConflict(true);
el('use-theirs').onclick = () => void resolveConflict(false);
el('send-mine').onclick = () => preview(editor.value, '此页版 · 全文');

async function flush() {
  clearTimeout(timer);
  if (pending) return pending;
  if (!dirty || conflict || composing || temporary || blocked) return;
  pending = (async () => {
    try {
      while (dirty && !composing && !temporary && !conflict) {
        const value = snapshot();
        const result = await draft({ expected: revision, value });
        if (result.conflict) {
          compare(result.row);
          break;
        }
        revision = result.row.revision;
        channel?.postMessage(revision);
        dirty = editor.value !== value.body;
        if (!dirty) say('已保存于本机');
      }
    } catch {
      say('保存失败，请下载文字后再离开', true);
    } finally {
      pending = undefined;
    }
  })();
  return pending;
}
function change() {
  el('insertion').hidden = true;
  dirty = true;
  if (composing) return;
  count();
  if (temporary) {
    say('仅本次写，不保存到本机');
    return;
  }
  if (blocked) {
    say('无法使用本机保存，请下载文字', true);
    return;
  }
  say('正在保存…');
  clearTimeout(timer);
  timer = window.setTimeout(flush, 400);
}
if (channel)
  channel.onmessage = (e) => {
    if (e.data > revision && !temporary && !dirty && !conflict && !blocked)
      say('另一页已更新，继续编辑会保留两版');
  };
function position() {
  if (temporary || conflict || dirty || composing || blocked || !revision || editor.disabled)
    return;
  const expected = revision,
    value = snapshot();
  clearTimeout(positionTimer);
  positionTimer = window.setTimeout(
    () => void draft({ expected, value, positionOnly: true }).catch(() => {}),
    250,
  );
}
editor.addEventListener('scroll', position);
editor.addEventListener('keyup', position);
editor.addEventListener('pointerup', position);
editor.addEventListener('compositionstart', () => {
  composing = true;
  quiet();
  clearTimeout(timer);
});
editor.addEventListener('compositionend', () => {
  composing = false;
  quiet(true);
  change();
});
function quiet(afterInput = false) {
  clearTimeout(rest);
  document.body.classList.add('typing');
  if (afterInput && !composing) rest = window.setTimeout(wake, 2500);
}
function wake() {
  clearTimeout(rest);
  document.body.classList.remove('typing');
}
function tools(open: boolean) {
  el('tools').hidden = !open;
  el('writer-tools').setAttribute('aria-expanded', String(open));
}
el('writer-tools').onclick = (event) => {
  const open = el('tools').hidden;
  tools(open);
  // Keyboard and assistive activation can move straight to the first setting.
  if (open && event.detail === 0) el('preset').focus({ preventScroll: true });
};
editor.oninput = () => {
  quiet(true);
  change();
};
editor.onblur = () => {
  wake();
  void flush();
};
function interact(e: Event) {
  if (e.target === editor) {
    // Focusing a blank sheet also clears the page. A second tap recalls the controls.
    if (e.type === 'focusin' || !document.body.classList.contains('typing')) quiet();
    else wake();
  } else wake();
  if (
    !el('tools').hidden &&
    e.target instanceof Element &&
    !e.target.closest('#tools, #writer-tools')
  )
    tools(false);
}
document.addEventListener('focusin', interact);
document.addEventListener('pointerdown', interact);
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !e.buttons) wake();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.isComposing || document.querySelector('dialog[open]')) return;
  wake();
  if (!el('tools').hidden) {
    tools(false);
    el('writer-tools').focus();
  }
});
const slider = el<HTMLInputElement>('fontSizeSlider');
slider.oninput = () => {
  editor.style.fontSize = slider.valueAsNumber / 16 + 'rem';
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void flush();
});
window.addEventListener('pagehide', () => void flush());
window.addEventListener('beforeunload', (e) => {
  if (dirty || composing || pending) {
    e.preventDefault();
  }
});
const viewport = window.visualViewport;
function fit() {
  if (viewport) document.body.style.setProperty('--visible', viewport.height + 'px');
}
viewport?.addEventListener('resize', fit);
fit();

el('mode').onclick = async () => {
  if (conflict || editor.disabled) return;
  if (temporary) {
    if (dirty && !confirm('临时文字尚未保存，确认离开这一页？')) return;
    temporary = false;
    dirty = false;
    reset(paused!);
    paused = undefined;
    el('mode').textContent = '仅本次写';
    el('draft-actions').append(el('mode'));
    el('fresh').hidden = false;
    say(blocked ? '本机不可用，请下载文字' : '已回到原稿', blocked);
    editor.focus();
  } else await temporaryPage('');
};
async function temporaryPage(body: string) {
  await flush();
  if (temporary || dirty || conflict || composing || editor.disabled) return;
  paused = snapshot();
  temporary = true;
  reset(sheet(body));
  say('仅本次写，不保存到本机');
  el('mode').textContent = '回到原稿';
  el('draft-state').append(el('mode'));
  el('fresh').hidden = true;
  tools(false);
  editor.focus();
}
el('fresh').onclick = async () => {
  await flush();
  if (dirty || conflict || temporary || blocked || editor.disabled || composing) return;
  if (editor.value && !confirm('新稿会清空当前本机稿。请先下载或带到工坊并确认已保存。确定清空？'))
    return;
  reset(sheet());
  change();
  await flush();
  editor.focus();
};
function insert(text: string) {
  if (conflict || editor.disabled || editor.readOnly || composing) return;
  const prior = snapshot();
  editor.setRangeText(text, prior.caret, prior.caret, 'end');
  change();
  el('insert-scope').textContent =
    '已插入第 ' + (prior.caret + 1) + ' 至 ' + (prior.caret + text.length) + ' 个位置';
  el('insertion').hidden = false;
  el('undo-insert').onclick = () => {
    reset(prior);
    change();
  };
  editor.focus();
}
el('insert-prompt').onclick = () => insert(item.prompt!);
el('close-prompt').onclick = () => {
  el('prompt').hidden = true;
  el('show-prompt').hidden = false;
};
el('show-prompt').onclick = () => {
  el('prompt').hidden = false;
  el('show-prompt').hidden = true;
};
el('open-temp').onclick = async () => {
  if (temporary) return warn('请先回到原稿，再打开另一份来稿。');
  await temporaryPage(item.body!);
  if (temporary) el('arrival').hidden = true;
};
el('insert-arrival').onclick = () => {
  if (!editor.disabled && !editor.readOnly && !composing && !conflict) {
    insert(item.body!);
    el('arrival').hidden = true;
  }
};
el('cancel-arrival').onclick = () => {
  el('arrival').hidden = true;
};
const choose = el<HTMLDialogElement>('choose');
const selected = el<HTMLInputElement>('selected');
el('take').onclick = () => {
  void flush();
  selected.checked = editor.selectionEnd > editor.selectionStart;
  el('selection-wrap').hidden = !selected.checked;
  choose.showModal();
};
el('rescue').onclick = () => download(editor.value);
function outgoing(selection: boolean) {
  return selection ? editor.value.slice(editor.selectionStart, editor.selectionEnd) : editor.value;
}
el('downloadTextBtn').onclick = () => {
  download(outgoing(selected.checked));
  choose.close();
};
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-to]')) {
  b.onclick = () => {
    void flush();
    const selection = choose.open ? selected.checked : editor.selectionEnd > editor.selectionStart;
    if (choose.open) choose.close();
    preview(outgoing(selection), selection ? '写作选段' : '写作全文', b.dataset.to as Target);
  };
}
el('cancel').onclick = () => choose.close();
async function begin() {
  if (item.warning) warn(item.warning);
  if (item.prompt) {
    el('question').textContent = item.prompt;
    el('prompt').hidden = false;
  }
  if (item.body) {
    el('arrival-text').textContent = item.body;
    el('arrival').hidden = false;
  }
  try {
    const { row } = await draft();
    display(row);
  } catch {
    editor.disabled = false;
    blocked = true;
    say('本机存储不可用，请下载文字', true);
  }
  try {
    const old = legacy();
    if (old !== null) {
      el('legacy').hidden = false;
      el('old-text').textContent = old;
      el('old-download').onclick = () => download(old);
      el('old-skip').onclick = () => {
        el('legacy').hidden = true;
      };
      el('migrate').onclick = async () => {
        await flush();
        if (temporary || dirty || composing || conflict || editor.disabled)
          return warn('请先处理当前稿件再迁移。');
        editor.disabled = true;
        try {
          const { row } = await draft();
          if (row.recovery || row.revision !== revision)
            return warn('本机稿已变化，请先下载此页文字并刷新核对。');
          if (
            row.body &&
            row.body !== old &&
            !confirm('迁移会替换当前本机稿，请先下载本机版。确认迁移吗？')
          )
            return;
          const next = await migrate(old, row);
          display(next);
          el('legacy').hidden = true;
          warn('');
          channel?.postMessage(next.revision);
        } catch (e) {
          const saved = await draft().catch(() => undefined);
          if (saved?.row.body === old && saved.row.receipt) display(saved.row);
          warn('未清理旧稿。' + (e instanceof Error ? e.message : '请先下载。'));
        } finally {
          editor.disabled = false;
        }
      };
    }
  } catch {
    warn('无法查看旧暂存，请确认浏览器允许访问本站数据。');
  }
}
el('retry').onclick = async () => {
  if (blocked) {
    try {
      const { row } = await draft();
      if (row.recovery || (row.body && row.body !== editor.value)) {
        compare(row);
        return;
      }
      revision = row.revision;
      blocked = false;
      if (!dirty) {
        display(row);
        return;
      }
    } catch {
      return say('保存失败，请先下载文字', true);
    }
  }
  await flush();
};
void begin();
