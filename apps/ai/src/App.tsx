import { useState, useEffect, useRef, lazy, Suspense, useSyncExternalStore } from 'react';
import { resolveSubdomainBrowser as resolveSubdomain } from '@newmaybe/content/utils';
import {
  getCurrentTheme,
  subscribeTheme,
  toggleSiteTheme,
} from '@newmaybe/design-tokens/browser-theme';
import { useChat } from './hooks/useChat';
import Sidebar from './components/Sidebar';
import ChatMessage from './components/ChatMessage';
import TypingIndicator from './components/TypingIndicator';
import { AI_STORAGE_KEYS } from '@newmaybe/ai-client';

const Gardener = lazy(() => import('./components/Gardener'));
const CapturePad = lazy(() => import('./components/CapturePad'));
const EgoMirror = lazy(() => import('./components/EgoMirror'));

export default function App() {
  const chat = useChat();
  const theme = useSyncExternalStore(subscribeTheme, getCurrentTheme, () => 'light');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'gardener' | 'capture' | 'ego'>('chat');
  const [visitedCapture, setVisitedCapture] = useState(false);
  const selectTab = (tab: 'chat' | 'gardener' | 'capture' | 'ego') => {
    if (tab === 'capture') setVisitedCapture(true);
    setActiveTab(tab);
  };
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Only cross-app ?q= links auto-send. Normal typing must wait for submission.
  const [initialQuery] = useState(() => new URLSearchParams(window.location.search).get('q'));
  const initialQuerySent = useRef(false);
  const { contentLoading, contentError, handleSend } = chat;
  useEffect(() => {
    if (!contentLoading && !contentError && initialQuery && !initialQuerySent.current) {
      initialQuerySent.current = true;
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      window.history.replaceState({}, '', url.toString());
      void handleSend(initialQuery);
    }
  }, [contentLoading, contentError, initialQuery, handleSend]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chat.messages, chat.isTyping, activeTab]);

  const sidebarContent = (
    <Sidebar
      stats={chat.stats}
      contentLoading={chat.contentLoading}
      contentError={chat.contentError}
      provider={chat.provider}
      model={chat.model}
      apiKey={chat.apiKey}
      customBaseUrl={chat.customBaseUrl}
      freeTurnsLeft={chat.freeTurnsLeft}
      showConfig={chat.showConfig}
      messageCount={chat.messages.length}
      onProviderChange={chat.setProvider}
      onModelChange={chat.setModel}
      onApiKeyChange={chat.setApiKey}
      onCustomBaseUrlChange={chat.setCustomBaseUrl}
      onToggleConfig={chat.setShowConfig}
      onSaveConfig={chat.saveConfig}
      onClearConfig={chat.clearConfig}
      onCancelConfig={() => {
        const savedProvider =
          (localStorage.getItem(AI_STORAGE_KEYS.provider) as typeof chat.provider | null) || 'free';
        const savedModel = localStorage.getItem(AI_STORAGE_KEYS.model) || 'workers-ai';
        const savedKey = (localStorage.getItem(AI_STORAGE_KEYS.apiKey) || '').trim();
        const savedBaseUrl = (localStorage.getItem(AI_STORAGE_KEYS.customBaseUrl) || '').trim();
        chat.setProvider(savedProvider);
        chat.setModel(savedModel);
        chat.setApiKey(savedKey);
        chat.setCustomBaseUrl(savedBaseUrl);
        chat.setShowConfig(false);
      }}
      onClearMessages={chat.clearMessages}
      onSetInputText={chat.setInputText}
      onCloseMobile={() => setIsMobileSidebarOpen(false)}
    />
  );

  return (
    <div className="h-dvh flex flex-col md:flex-row overflow-hidden bg-[var(--paper)]">
      {/* Mobile sidebar drawer */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          <aside className="relative w-80 max-w-[80vw] h-full bg-[var(--paper)] border-r border-[var(--line)] flex flex-col p-6 overflow-y-auto transition-colors duration-500 z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-80 bg-[color-mix(in_srgb,var(--paper-deep)_80%,transparent)] backdrop-blur-md border-r border-[var(--line)] flex-col p-6 shrink-0 transition-colors duration-500 overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Main Content area */}
      <section className="flex-grow flex flex-col h-full overflow-hidden">
        <header className="h-16 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--paper)_80%,transparent)] backdrop-blur-md flex items-center justify-between px-4 md:px-6 shrink-0 transition-colors duration-500">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="flex md:hidden items-center justify-center p-2 rounded border border-[var(--line)] text-[var(--ink-soft)] hover:text-[var(--ochre)] hover:border-[var(--ochre)] bg-transparent cursor-pointer transition-colors"
              title="打开设置与状态"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[var(--bamboo)]" />
              <span className="text-sm font-semibold text-[var(--ink)]">思考 Agent 终端</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => toggleSiteTheme()}
              aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              className="px-2.5 py-1 text-xs rounded border border-[var(--line)] text-[var(--ink-soft)] hover:text-[var(--ochre)] hover:border-[var(--ochre)] bg-transparent cursor-pointer transition-colors"
            >
              {theme === 'dark' ? '日间' : '夜读'}
            </button>
            <a
              href={resolveSubdomain('https://newmaybe.com')}
              className="text-xs text-[var(--ink-faint)] hover:text-[var(--ochre)] transition-colors no-underline"
            >
              ← <span className="hidden md:inline">返回主站 </span>newmaybe.com
            </a>
          </div>
        </header>

        {/* Tab navigation */}
        <nav className="flex border-b border-[var(--line)] bg-[var(--paper-deep)] px-6 shrink-0 gap-4 transition-colors duration-500">
          <button
            onClick={() => selectTab('chat')}
            className={`py-3.5 text-xs font-semibold tracking-wider border-b-2 transition-all cursor-pointer ${
              activeTab === 'chat'
                ? 'border-[var(--ochre)] text-[var(--ochre)] font-bold'
                : 'border-transparent text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            问答终端
          </button>
          <button
            onClick={() => selectTab('gardener')}
            className={`py-3.5 text-xs font-semibold tracking-wider border-b-2 transition-all cursor-pointer ${
              activeTab === 'gardener'
                ? 'border-[var(--ochre)] text-[var(--ochre)] font-bold'
                : 'border-transparent text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            花园园丁
          </button>
          <button
            onClick={() => selectTab('capture')}
            className={`py-3.5 text-xs font-semibold tracking-wider border-b-2 transition-all cursor-pointer ${
              activeTab === 'capture'
                ? 'border-[var(--ochre)] text-[var(--ochre)] font-bold'
                : 'border-transparent text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            灵感捕获
          </button>
          <button
            onClick={() => selectTab('ego')}
            className={`py-3.5 text-xs font-semibold tracking-wider border-b-2 transition-all cursor-pointer ${
              activeTab === 'ego'
                ? 'border-[var(--ochre)] text-[var(--ochre)] font-bold'
                : 'border-transparent text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            自我对撞
          </button>
        </nav>

        <p className="px-4 md:px-6 py-2 text-xs text-[var(--ink-soft)] border-b border-[var(--line)]">
          {
            {
              chat: '搜索花园里的文字，获取带出处的回答。',
              gardener: '发现孤立笔记，寻找值得建立的内容关联。',
              capture: '记录灵感并整理成可继续创作的草稿。',
              ego: '用过去的文字审视和拓展此刻的新想法。',
            }[activeTab]
          }
        </p>
        {/* Tab Content Panels */}
        <div className="flex-grow overflow-hidden relative">
          {activeTab === 'chat' && (
            <div className="h-full flex flex-col justify-between">
              {/* Messages */}
              <div className="flex-grow overflow-y-auto p-6 md:p-8 space-y-6">
                {chat.messages.map((msg) => (
                  <ChatMessage key={msg.id} msg={msg} resolveSubdomain={resolveSubdomain} />
                ))}
                {chat.isTyping && <TypingIndicator />}
                <div ref={chatEndRef} />
              </div>

              {/* Input */}
              <div className="p-4 md:p-6 border-t border-[var(--line)] bg-[var(--paper-deep)] shrink-0 transition-colors duration-500">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    chat.handleSend();
                  }}
                  className="max-w-4xl mx-auto flex gap-2 md:gap-3 w-full"
                >
                  <input
                    type="text"
                    value={chat.inputText}
                    disabled={chat.isTyping || Boolean(chat.contentError)}
                    onChange={(e) => chat.setInputText(e.target.value)}
                    placeholder="向您的个人知识 Agent 终端提问..."
                    className="flex-grow min-w-0 p-3 border border-[var(--line)] bg-[var(--paper)] rounded text-[var(--ink)] text-[16px] md:text-sm focus:border-[var(--ochre)] outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={chat.isTyping || Boolean(chat.contentError)}
                    className="bg-[var(--ochre)] hover:bg-[var(--ochre-deep)] text-[var(--paper)] px-4 md:px-6 rounded font-semibold text-sm transition-colors cursor-pointer shrink-0"
                  >
                    发送
                  </button>
                </form>
              </div>
            </div>
          )}

          <Suspense
            fallback={
              <div role="status" className="p-8 text-sm text-[var(--ink-soft)]">
                正在载入模块…
              </div>
            }
          >
            {activeTab === 'gardener' && (
              <div className="h-full overflow-y-auto p-6 md:p-8">
                <Gardener
                  allContent={chat.allContent}
                  resolveSubdomain={resolveSubdomain}
                  onSwitchToChat={(prompt) => {
                    chat.setInputText(prompt);
                    selectTab('chat');
                    chat.handleSend(prompt);
                  }}
                />
              </div>
            )}

            {visitedCapture && (
              <div hidden={activeTab !== 'capture'} className="h-full overflow-y-auto p-6 md:p-8">
                <CapturePad
                  provider={chat.provider}
                  model={chat.model}
                  apiKey={chat.apiKey}
                  customBaseUrl={chat.customBaseUrl}
                />
              </div>
            )}

            {activeTab === 'ego' && (
              <div className="h-full p-6">
                <EgoMirror
                  allContent={chat.allContent}
                  resolveSubdomain={resolveSubdomain}
                  provider={chat.provider}
                  model={chat.model}
                  apiKey={chat.apiKey}
                  customBaseUrl={chat.customBaseUrl}
                />
              </div>
            )}
          </Suspense>
        </div>
      </section>
    </div>
  );
}
