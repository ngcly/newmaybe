import { aiDraftUrl } from '@newmaybe/content/utils';
import { fileText } from '../lib/files';
export default function ReviseLink({ text }: { text: string }) {
  if (!text.trim()) return null;
  const href = aiDraftUrl(text);
  return href.length > 16000 ? (
    <button onClick={() => fileText('draft.txt', text)}>文字过长，下载后交给园丁</button>
  ) : (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        if (!confirm('在新页面交给 AI 园丁，打开后由你决定是否发送。\n\n' + text))
          e.preventDefault();
      }}
    >
      带到 AI 园丁改稿 ↗
    </a>
  );
}
