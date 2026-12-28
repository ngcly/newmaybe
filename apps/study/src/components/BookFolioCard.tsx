import { Link } from 'react-router';
import { TIER_NAMES, type Book } from '@/data/catalog';

interface BookFolioCardProps {
  book: Book;
  readCount: number;
  showTier?: boolean;
}

const STAGE_NUMERALS = ['', '一阶', '二阶', '三阶', '四阶'];

export function BookFolioCard({ book, readCount, showTier = true }: BookFolioCardProps) {
  const percent =
    book.chapters > 0 ? Math.min(100, Math.round((readCount / book.chapters) * 100)) : 0;

  return (
    <Link to={`/book/${book.id}`} className="book-folio group paper-texture">
      <div className="book-folio-binding" aria-hidden="true" />

      <div className="flex-1 min-w-0 p-4 sm:p-5 flex gap-3.5 sm:gap-4">
        {/* 竖排书法题签：装饰性书封元素，无障碍标题由右侧 h3 承载 */}
        <div
          aria-hidden="true"
          className="book-tiqian font-brush text-lg sm:text-[1.2rem] self-start select-none"
        >
          {book.title}
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-classical text-lg sm:text-[1.2rem] leading-snug text-foreground group-hover:text-cinnabar transition-colors truncate">
                {book.title}
              </h3>
              <span className="dynasty-stamp text-[10px] shrink-0 mt-0.5">
                {showTier ? TIER_NAMES[book.tier] : STAGE_NUMERALS[book.stage]}
              </span>
            </div>

            <p className="text-xs text-muted-foreground mt-1 tracking-wide">
              {book.dynasty} · {book.author}
            </p>

            <p className="mt-2.5 text-xs text-foreground/75 leading-6 line-clamp-2">{book.why}</p>
          </div>

          <div className="pt-2.5 border-t border-dashed border-border/80">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="tracking-wide">{STAGE_NUMERALS[book.stage]}</span>
              {readCount > 0 ? (
                <span className="text-cinnabar font-medium font-en">
                  已读 {readCount}/{book.chapters} 章
                </span>
              ) : (
                <span className="font-en">{book.chapters} 章</span>
              )}
            </div>
            {readCount > 0 && (
              <div className="mt-1.5 h-0.5 bg-secondary overflow-hidden">
                <div
                  className="h-full bg-cinnabar transition-all duration-300"
                  style={{ width: `${percent}%` }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
