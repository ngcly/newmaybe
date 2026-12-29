export function ReadTogether({ bookId, num }: { bookId: string; num: number }) {
  return (
    <div className="mt-8 text-center text-sm">
      <a
        className="underline underline-offset-4"
        href={
          (location.hostname === 'localhost' || location.hostname === '127.0.0.1'
            ? 'http://localhost:4324'
            : 'https://ai.newmaybe.com') +
          '/?book=' +
          encodeURIComponent(bookId) +
          '&chapter=' +
          num
        }
        target="_blank"
        rel="noreferrer"
      >
        和 AI 园丁共读本章
      </a>
    </div>
  );
}
