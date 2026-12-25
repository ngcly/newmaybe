import { BookOpen, FileText, Mail, PenLine } from 'lucide-react';

interface AuthorLoginSectionProps {
  email: string;
  code: string;
  challenge: string;
  busy: boolean;
  onEmailChange: (value: string) => void;
  onCodeChange: (value: string) => void;
  onSubmit: () => void;
  onResetChallenge: () => void;
}

export default function AuthorLoginSection({
  email,
  code,
  challenge,
  busy,
  onEmailChange,
  onCodeChange,
  onSubmit,
  onResetChallenge,
}: AuthorLoginSectionProps) {
  return (
    <section className="author-login">
      <div className="author-login-invitation">
        <p className="author-kicker">留一张书桌，给想写字的你</p>
        <p className="author-login-title">
          让文字落笔，
          <br />
          让心事有处安放。
        </p>
        <p className="author-login-description">
          一篇未完成的随笔，一首还在斟酌的诗。
          <br />
          不必急着成篇，从第一行开始。
        </p>
        <ul className="author-login-features">
          <li>
            <FileText size={17} aria-hidden="true" />
            <span>
              草稿随时续写<span>在自己的节奏里，慢慢完成。</span>
            </span>
          </li>
          <li>
            <PenLine size={17} aria-hidden="true" />
            <span>
              以笔名相识<span>让读者先认识你的文字。</span>
            </span>
          </li>
          <li>
            <BookOpen size={17} aria-hidden="true" />
            <span>
              让作品被认真阅读<span>提交审阅后，与文友分享。</span>
            </span>
          </li>
        </ul>
        <span className="author-login-folio" aria-hidden="true">
          文 / 字 / 有 / 回 / 响
        </span>
      </div>
      <div className="author-login-form">
        <span className="author-login-mark" aria-hidden="true">
          <Mail size={22} strokeWidth={1.4} />
        </span>
        <p className="author-kicker">以邮箱为笺 · 无需密码</p>
        <h2>登录后，继续你的写作</h2>
        <p className="author-login-description">
          首次验证邮箱即创建账号。邮箱仅用于登录，公开署名使用笔名。
        </p>
        <ol className="author-login-steps" aria-label="登录步骤">
          <li
            aria-current={!challenge ? 'step' : undefined}
            className={!challenge ? 'is-current' : 'is-complete'}
          >
            <span>01</span>填写邮箱
          </li>
          <li
            aria-current={challenge ? 'step' : undefined}
            className={challenge ? 'is-current' : undefined}
          >
            <span>02</span>验证登录
          </li>
        </ol>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <label>
            邮箱
            <input
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              value={email}
              disabled={busy || Boolean(challenge)}
              onChange={(event) => onEmailChange(event.target.value)}
            />
          </label>
          {challenge && (
            <label>
              六位验证码
              <input
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="请输入 6 位数字"
                className="author-code-input"
                required
                value={code}
                disabled={busy}
                onChange={(event) => onCodeChange(event.target.value)}
              />
            </label>
          )}
          <div className="author-actions">
            <button className="author-button-primary" disabled={busy} type="submit">
              {busy ? '请稍候…' : challenge ? '验证并登录' : '发送验证码'}
            </button>
            {challenge && (
              <button
                type="button"
                className="author-button-quiet"
                disabled={busy}
                onClick={onResetChallenge}
              >
                更换邮箱 / 重新获取
              </button>
            )}
          </div>
        </form>
        <p className="author-login-footnote">一封验证码邮件，即可回到你的书桌。</p>
      </div>
    </section>
  );
}
