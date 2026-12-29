import { aiDraftUrl } from '@newmaybe/content/utils';

export default function ReviseLink({ text }: { text: string }) {
  if (!text.trim()) return null;
  return (
    <a
      href={aiDraftUrl(text)}
      target="_blank"
      rel="noreferrer"
      className="self-end text-xs text-[var(--ochre)] hover:underline"
    >
      带到 AI 园丁改稿 ↗
    </a>
  );
}
