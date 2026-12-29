import React, { useState, useEffect } from 'react';
import {
  Gift,
  Coins,
  Send,
  X,
  Search,
  Users,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  LogIn,
} from 'lucide-react';
import { CoinGift } from '../types/game';
import { sendCoinGift, searchPotentialGiftRecipients } from '../services/firebaseService';
import { sound } from '../services/audio';
import { formatCompactCoins } from '../utils/formatCoins';

interface RecipientOption {
  userId: string;
  displayName: string;
  score?: number;
  source?: 'room' | 'leaderboard' | 'custom';
}

interface GiftCoinsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCoins: number;
  currentUserId: string;
  senderDisplayName?: string;
  isOwner?: boolean;
  initialRecipient?: { userId: string; displayName: string } | null;
  activeRoomPlayers?: { userId: string; displayName: string; isLocal?: boolean }[];
  onGiftSent: (gift: CoinGift) => void;
  isLoggedIn: boolean;
  onLoginRequired: () => void;
}

const PRESET_AMOUNTS = [25, 50, 100, 250, 500];

const PRESET_MESSAGES = [
  'GG! Great match!',
  'Thanks for playing! 🎮',
  'Enjoy the coins, friend! 🪙',
  'Awesome teamwork! 🤝',
];

export const GiftCoinsModal: React.FC<GiftCoinsModalProps> = ({
  isOpen,
  onClose,
  currentCoins,
  currentUserId,
  senderDisplayName,
  isOwner = false,
  initialRecipient,
  activeRoomPlayers = [],
  onGiftSent,
  isLoggedIn,
  onLoginRequired,
}) => {
  const [selectedRecipient, setSelectedRecipient] = useState<RecipientOption | null>(null);
  const [amount, setAmount] = useState<number>(50);
  const [message, setMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardRecipients, setLeaderboardRecipients] = useState<RecipientOption[]>([]);
  const [isLoadingRecipients, setIsLoadingRecipients] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successGift, setSuccessGift] = useState<CoinGift | null>(null);

  // Initialize selected recipient when modal opens
  useEffect(() => {
    if (!isOpen) {
      setSuccessGift(null);
      setErrorMsg(null);
      return;
    }

    if (initialRecipient && initialRecipient.userId !== currentUserId) {
      setSelectedRecipient({
        userId: initialRecipient.userId,
        displayName: initialRecipient.displayName,
        source: 'leaderboard',
      });
    } else {
      const roomCandidate = activeRoomPlayers.find((p) => p.userId && p.userId !== currentUserId);
      if (roomCandidate) {
        setSelectedRecipient({
          userId: roomCandidate.userId,
          displayName: roomCandidate.displayName,
          source: 'room',
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialRecipient?.userId, currentUserId]);

  // Load & live-search real players from directory, leaderboard, practice (+ owner users lookup)
  useEffect(() => {
    if (!isOpen || !isLoggedIn) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsLoadingRecipients(true);
      searchPotentialGiftRecipients(searchQuery, currentUserId, isOwner)
        .then((list) => {
          if (cancelled) return;
          setLeaderboardRecipients(
            list.map((r) => ({
              userId: r.userId,
              displayName: r.displayName,
              score: r.score,
              source: 'leaderboard',
            }))
          );
        })
        .finally(() => {
          if (!cancelled) setIsLoadingRecipients(false);
        });
    }, searchQuery.trim() ? 220 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, searchQuery, currentUserId, isLoggedIn, isOwner]);

  if (!isOpen) return null;

  // Filter available recipients (combining room players + searched Firestore players)
  const combinedRecipients: RecipientOption[] = [];
  const seenIds = new Set<string>();

  // Add room players first
  activeRoomPlayers.forEach((p) => {
    if (p.userId && p.userId !== currentUserId && !seenIds.has(p.userId)) {
      seenIds.add(p.userId);
      combinedRecipients.push({
        userId: p.userId,
        displayName: p.displayName,
        source: 'room',
      });
    }
  });

  // Add directory/leaderboard/users matches
  leaderboardRecipients.forEach((p) => {
    if (p.userId && p.userId !== currentUserId && !seenIds.has(p.userId)) {
      seenIds.add(p.userId);
      combinedRecipients.push(p);
    }
  });

  const cleanSearch = searchQuery.trim();
  const cleanSearchLower = cleanSearch.toLowerCase();
  const filteredRecipients = cleanSearch
    ? combinedRecipients.filter(
        (r) =>
          r.displayName.toLowerCase().includes(cleanSearchLower) ||
          r.userId.toLowerCase().includes(cleanSearchLower)
      )
    : combinedRecipients;

  const hasExactNameMatch = cleanSearch
    ? filteredRecipients.some((r) => r.displayName.toLowerCase() === cleanSearchLower)
    : true;
  const canSendByTypedName =
    cleanSearch.length >= 1 &&
    cleanSearch.length <= 48 &&
    cleanSearchLower !== (senderDisplayName || '').trim().toLowerCase() &&
    !hasExactNameMatch;

  const makeDirectNameRecipient = (name: string): RecipientOption => {
    const slug =
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '') || 'player';
    return {
      userId: `name_${slug}`,
      displayName: name.trim().slice(0, 48),
      source: 'custom',
    };
  };

  const handleSend = async () => {
    setErrorMsg(null);

    if (!isLoggedIn) {
      onLoginRequired();
      return;
    }

    const targetUid = selectedRecipient?.userId || '';
    const targetName = selectedRecipient?.displayName || '';

    if (!targetUid || !targetName) {
      setErrorMsg('Please pick a recipient player or send by their exact name.');
      return;
    }

    if (targetUid === currentUserId) {
      setErrorMsg('You cannot gift coins to yourself!');
      return;
    }

    if (amount <= 0) {
      setErrorMsg('Gift amount must be at least 1 coin.');
      return;
    }

    if (amount > currentCoins) {
      setErrorMsg(`Not enough coins! You only have ${currentCoins.toLocaleString()} coins.`);
      return;
    }

    setIsSending(true);
    try {
      const gift = await sendCoinGift(targetUid, targetName, amount, message, senderDisplayName);
      sound.playVictoryFanfare();
      setSuccessGift(gift);
      onGiftSent(gift);
    } catch (err: any) {
      console.error('Send gift failed:', err);
      const msg =
        err?.message === 'CANNOT_GIFT_SELF'
          ? 'You cannot gift coins to yourself.'
          : err?.message === 'INVALID_AMOUNT'
            ? 'Invalid coin amount.'
            : 'Could not send gift. Please check your connection.';
      setErrorMsg(msg);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3">
      <div className="relative w-full max-w-lg bg-slate-900 border-2 border-amber-500/70 rounded-2xl shadow-2xl shadow-amber-500/15 flex flex-col overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/90 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-gradient-to-br from-amber-500 to-yellow-500 text-slate-950 rounded-xl font-black shadow-md shadow-amber-500/20">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white uppercase tracking-wider">
                  Gift Coins
                </h2>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                  P2P TRANSFER
                </span>
              </div>
              <p className="text-[11px] text-amber-300 font-mono">
                Send coins directly to other players
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Success Screen */}
          {successGift ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 animate-bounce">
                <Gift className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white">Gift Sent Successfully!</h3>
                <p className="text-xs text-amber-300 mt-1">
                  You sent <strong>{successGift.amount.toLocaleString()} Coins</strong> to{' '}
                  <strong className="text-white">{successGift.recipientName}</strong>.
                </p>
                {successGift.message && (
                  <p className="text-xs text-slate-400 italic mt-2 bg-slate-800/60 py-1.5 px-3 rounded-lg border border-slate-700/60 inline-block">
                    "{successGift.message}"
                  </p>
                )}
              </div>
              <div className="pt-2 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSuccessGift(null);
                    setMessage('');
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Gift Another Player
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 text-xs font-black uppercase tracking-wider rounded-xl cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Sender Balance Card */}
              <div className="p-3.5 bg-gradient-to-r from-amber-950/40 via-slate-900 to-slate-950 border border-amber-500/30 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    Your Current Balance
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5 min-w-0" title={`${currentCoins.toLocaleString()} Coins`}>
                    <Coins className="w-5 h-5 text-amber-400 shrink-0" />
                    <span className="text-xl font-black text-amber-400 font-mono truncate">
                      {formatCompactCoins(currentCoins)}
                    </span>
                    <span className="text-xs text-amber-300/80 font-bold shrink-0">Coins</span>
                  </div>
                </div>
                {!isLoggedIn && (
                  <button
                    type="button"
                    onClick={onLoginRequired}
                    className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign in to Gift
                  </button>
                )}
              </div>

              {/* Step 1: Select Recipient */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  Choose Recipient Player
                </label>

                {/* Selected Recipient Display */}
                {selectedRecipient ? (
                  <div className="p-2.5 bg-amber-500/10 border border-amber-500/40 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 font-black text-sm flex items-center justify-center border border-amber-500/30">
                        {selectedRecipient.displayName.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white flex items-center gap-1.5">
                          {selectedRecipient.displayName}
                          {selectedRecipient.source === 'room' && (
                            <span className="px-1 py-0.2 bg-sky-500/20 text-sky-300 rounded text-[9px] font-bold">
                              IN MATCH
                            </span>
                          )}
                          {selectedRecipient.source === 'custom' && (
                            <span className="px-1 py-0.2 bg-amber-500/20 text-amber-300 rounded text-[9px] font-bold">
                              BY NAME
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {selectedRecipient.source === 'custom'
                            ? `Delivered when "${selectedRecipient.displayName}" opens CRC Gun`
                            : `ID: ${selectedRecipient.userId.slice(0, 16)}...`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedRecipient(null)}
                      className="text-xs text-amber-400 hover:text-amber-300 underline font-bold cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Recipient Search Input */}
                    <div className="relative">
                      <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search player name or paste User ID..."
                        className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    {/* Recipient List Chips */}
                    <div className="max-h-44 overflow-y-auto space-y-1 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800">
                      {isLoadingRecipients ? (
                        <div className="text-center py-3 text-xs text-slate-400">
                          Searching players...
                        </div>
                      ) : filteredRecipients.length === 0 && !canSendByTypedName ? (
                        <div className="text-center py-3 text-xs text-slate-400">
                          Type your friend&apos;s exact CRC Gun name above.
                        </div>
                      ) : (
                        <>
                          {filteredRecipients.map((rec) => (
                            <button
                              key={rec.userId}
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                setSelectedRecipient(rec);
                              }}
                              className="w-full p-2 hover:bg-slate-800/80 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-7 h-7 rounded-md bg-slate-800 text-amber-300 text-xs font-black flex items-center justify-center shrink-0">
                                  {rec.displayName.slice(0, 1).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-white block truncate">
                                    {rec.displayName}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono block truncate">
                                    {rec.source === 'room'
                                      ? 'In your match'
                                      : rec.score
                                        ? `${rec.score.toLocaleString()} PTS`
                                        : `ID: ${rec.userId.slice(0, 12)}...`}
                                  </span>
                                </div>
                              </div>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-bold shrink-0">
                                Select
                              </span>
                            </button>
                          ))}

                          {canSendByTypedName && (
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                setSelectedRecipient(makeDirectNameRecipient(cleanSearch));
                              }}
                              className="w-full p-2.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-7 h-7 rounded-md bg-amber-500/25 text-amber-300 text-xs font-black flex items-center justify-center shrink-0">
                                  <Gift className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <span className="text-xs font-black text-amber-200 block truncate">
                                    Send directly to &ldquo;{cleanSearch}&rdquo;
                                  </span>
                                  <span className="text-[10px] text-slate-300 block truncate">
                                    They get a claim banner when they sign in as {cleanSearch}
                                  </span>
                                </div>
                              </div>
                              <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black shrink-0 uppercase">
                                Pick
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Choose Coin Amount */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    Coin Amount to Gift
                  </label>
                  <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap" title={`${currentCoins.toLocaleString()} Coins`}>
                    Max: {formatCompactCoins(currentCoins)}
                  </span>
                </div>

                {/* Preset Amount Chips */}
                <div className="grid grid-cols-5 gap-1.5">
                  {PRESET_AMOUNTS.map((amt) => {
                    const canAfford = currentCoins >= amt;
                    const isSelected = amount === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        disabled={!canAfford}
                        onClick={() => {
                          sound.playClick();
                          setAmount(amt);
                        }}
                        className={`py-1.5 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 border transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20'
                            : 'bg-slate-800/80 text-amber-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        +{amt}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Amount Input */}
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, currentCoins)}
                    value={amount || ''}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setAmount(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    placeholder="Custom amount..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-amber-400 focus:outline-none focus:border-amber-500 font-mono"
                  />
                  <span className="absolute right-3 top-2 text-xs font-bold text-slate-500">
                    Coins
                  </span>
                </div>
              </div>

              {/* Step 3: Optional Message */}
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center justify-between">
                  <span>Gift Note (Optional)</span>
                  <span className="text-[10px] text-slate-500 font-mono">{message.length}/120</span>
                </label>

                {/* Quick note presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {PRESET_MESSAGES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMessage(preset)}
                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded text-[10px] cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Thanks for the carry in Battle Royale!"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Error Message */}
              {errorMsg && (
                <div className="p-2.5 bg-red-500/15 border border-red-500/40 rounded-xl flex items-center gap-2 text-xs text-red-300 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Send Gift Action */}
              <div className="pt-2">
                <button
                  type="button"
                  disabled={isSending || amount <= 0 || amount > currentCoins || !selectedRecipient}
                  onClick={handleSend}
                  className="w-full py-3 bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 shadow-lg shadow-amber-500/25 transition-all"
                >
                  <Send className={`w-4 h-4 ${isSending ? 'animate-pulse' : ''}`} />
                  <span className="truncate">
                    {isSending
                      ? 'Sending Gift...'
                      : `Send ${formatCompactCoins(amount)} Coins to ${selectedRecipient?.displayName || 'Player'}`}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
