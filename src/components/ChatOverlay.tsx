import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Send, X, Crown } from 'lucide-react';
import { ChatMessage } from '../types/game';
import { sound } from '../services/audio';

interface ChatOverlayProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  isMultiplayerRoom: boolean;
}

const QUICK_CHATS = ['Hi!', 'GG!', 'Push!', 'Nice shot!', 'Need backup!'];

export const ChatOverlay: React.FC<ChatOverlayProps> = ({
  messages,
  onSendMessage,
  isMultiplayerRoom,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const lastSeenLengthRef = useRef(messages.length);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
      lastSeenLengthRef.current = messages.length;
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (messages.length > lastSeenLengthRef.current) {
      const added = messages.length - lastSeenLengthRef.current;
      setUnreadCount((prev) => Math.min(99, prev + added));
      lastSeenLengthRef.current = messages.length;
    }
  }, [messages.length, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    sound.playClick();
    onSendMessage(trimmed);
    setInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend(input);
  };

  return (
    <div className="pointer-events-auto relative">
      {!isOpen ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setIsOpen(true);
            }}
            className="relative flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 rounded-xl text-xs font-bold shadow-lg backdrop-blur-sm cursor-pointer transition-colors"
            title="Open Chat"
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
            <span>Chat</span>
            {unreadCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[9px] font-black">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Compact preview of the newest message */}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="hidden sm:flex items-center gap-1.5 max-w-[240px] px-2.5 py-1 bg-slate-950/75 border border-slate-800/80 rounded-xl text-[11px] text-slate-200 truncate cursor-pointer"
            >
              <span className="font-bold text-sky-300 shrink-0">
                {messages[messages.length - 1].senderName}:
              </span>
              <span className="truncate">{messages[messages.length - 1].text}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="fixed left-2.5 right-2.5 top-[max(3.5rem,env(safe-area-inset-top))] sm:left-4 sm:right-auto sm:top-auto sm:bottom-24 z-50 w-auto sm:w-[320px] max-w-[340px] mx-auto sm:mx-0 max-h-[min(52dvh,320px)] bg-slate-950/95 border border-slate-600/90 rounded-2xl shadow-2xl backdrop-blur-md flex flex-col overflow-hidden">
          {/* Sticky Header — always visible even with mobile keyboard open */}
          <div className="shrink-0 flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900">
            <div className="flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[11px] font-black uppercase tracking-wider text-white">
                {isMultiplayerRoom ? 'Server Chat' : 'Squad Chat'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setIsOpen(false);
              }}
              className="flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-red-500/85 border border-slate-600 hover:border-red-400 text-white rounded-lg text-[10px] font-black uppercase cursor-pointer transition-colors"
              aria-label="Close Chat"
              title="Close Chat (Esc)"
            >
              <X className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Close</span>
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 min-h-[72px] overflow-y-auto px-2.5 py-2 space-y-1.5 text-[11px]">
            {messages.length === 0 ? (
              <p className="text-slate-500 text-center py-4 text-[11px]">
                {isMultiplayerRoom
                  ? 'Say hi to players in this server!'
                  : 'Chat with bots — they reply back!'}
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg px-2 py-1 leading-snug ${
                    msg.isLocal ? 'bg-sky-500/15 border border-sky-500/25' : 'bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center flex-wrap gap-1 mb-0.5">
                    {msg.isAppOwner && (
                      <span className="inline-flex items-center gap-0.5 px-1 rounded bg-amber-500 text-slate-950 text-[8px] font-black uppercase">
                        <Crown className="w-2.5 h-2.5" />
                        OWNER
                      </span>
                    )}
                    {msg.isServerOwner && (
                      <span className="px-1 rounded bg-sky-500/25 border border-sky-400/50 text-sky-300 text-[8px] font-black uppercase">
                        HOST
                      </span>
                    )}
                    {msg.isBot && (
                      <span className="px-1 rounded bg-slate-700 text-slate-300 text-[8px] font-bold uppercase">
                        BOT
                      </span>
                    )}
                    <span
                      className={`font-bold ${
                        msg.isAppOwner
                          ? 'text-amber-300'
                          : msg.isServerOwner
                            ? 'text-sky-300'
                            : msg.isLocal
                              ? 'text-yellow-300'
                              : 'text-slate-200'
                      }`}
                    >
                      {msg.senderName}
                    </span>
                  </div>
                  <p className="text-slate-100 break-words">{msg.text}</p>
                </div>
              ))
            )}
            <div ref={listEndRef} />
          </div>

          {/* Quick Chat Chips */}
          <div className="shrink-0 px-2 py-1 flex gap-1 overflow-x-auto border-t border-slate-800/70">
            {QUICK_CHATS.map((quick) => (
              <button
                key={quick}
                type="button"
                onClick={() => handleSend(quick)}
                className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-[10px] font-semibold text-slate-300 shrink-0 cursor-pointer"
              >
                {quick}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 flex items-center gap-1.5 p-2 border-t border-slate-800 bg-slate-900"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={120}
              placeholder="Type a message..."
              className="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="p-1.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 rounded-lg cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
