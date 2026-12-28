import type { AuthorAccount } from '../types';

interface AuthorAccountSectionProps {
  user: AuthorAccount;
  penName: string;
  busy: boolean;
  onPenNameChange: (value: string) => void;
  onSaveProfile: () => void;
  onLogout: () => void;
}

export default function AuthorAccountSection({
  user,
  penName,
  busy,
  onPenNameChange,
  onSaveProfile,
  onLogout,
}: AuthorAccountSectionProps) {
  return (
    <section className="author-account" aria-label="作者资料">
      <div className="author-account-heading">
        <span className="author-avatar" aria-hidden="true">
          {Array.from(user.penName || '文')[0]}
        </span>
        <div>
          <p className="author-account-label">落笔有名</p>
          <p className="author-account-caption">用你喜欢的名字，与文友相识。</p>
        </div>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSaveProfile();
        }}
      >
        <label>
          公开笔名
          <input
            value={penName}
            maxLength={30}
            required
            disabled={busy}
            onChange={(event) => onPenNameChange(event.target.value)}
          />
        </label>
        <button disabled={busy}>保存笔名</button>
      </form>
      <div className="author-account-session">
        <p>{user.email}</p>
        <button className="author-button-quiet" disabled={busy} onClick={onLogout}>
          退出登录
        </button>
      </div>
    </section>
  );
}
