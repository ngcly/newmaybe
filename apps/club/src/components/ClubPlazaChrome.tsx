import { ArrowUpRight } from 'lucide-react';
import FeaturedInvitation from './FeaturedInvitation';

export function ClubHero() {
  return (
    <>
      <section className="club-hero" aria-labelledby="club-title">
        <div>
          <p className="club-eyebrow">NEWMAYBE · A GATHERING OF WORDS</p>
          <h1 id="club-title">
            文友雅集
            <span className="club-title-seal" aria-hidden="true">
              文以会友
            </span>
          </h1>
          <p className="club-hero-motto">字里相逢，行间留白。</p>
        </div>
        <div className="club-hero-note">
          <span className="club-note-label">给愿意慢下来的人</span>
          <a href="/me" className="club-text-link">
            把故事写下来 <ArrowUpRight aria-hidden="true" />
          </a>
        </div>
      </section>

      <FeaturedInvitation />
    </>
  );
}

export function ClubFooter({ resolveSubdomain }: { resolveSubdomain: (url: string) => string }) {
  return (
    <footer className="club-footer">
      <div className="club-container">
        <div>
          <a href="/" className="club-footer-brand">
            newmaybe<span>.club</span>
          </a>
          <p>字里相逢，行间留白。</p>
        </div>
        <nav aria-label="更多空间">
          <a href="/featured">一期一文</a>
          <a href={resolveSubdomain('https://studio.newmaybe.com')}>创作工坊</a>
          <a href={resolveSubdomain('https://newmaybe.com')}>
            返回主站 <ArrowUpRight aria-hidden="true" />
          </a>
        </nav>
        <span className="club-footer-signature">以文会友 · 以字记时</span>
      </div>
    </footer>
  );
}
