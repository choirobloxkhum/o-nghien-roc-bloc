import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Sparkles, Users, Search, X, Flame, SunMedium, ArrowUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Lock, AlertTriangle, BookOpen, Volume2, MessageCircle, ShieldCheck, Heart, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { RPCharacter } from '../types';
import { RPTopNavBar } from './RPTopNavBar';
import { RPRichLeaderboard } from './RPRichLeaderboard';
import { RPCharacterCard } from './RPCharacterCard';
import { VinylRecordButton } from './VinylRecordButton';
import { GachaWheelBanner } from './GachaWheelBanner';
import { GachaModal } from './GachaModal';
import { RobloxBackground } from './RobloxBackground';
import { HellBackground } from './HellBackground';
import { AgeVerificationModal } from './AgeVerificationModal';
import { HellModeDevModal } from './HellModeDevModal';
import { HellFallingOverlay } from './HellFallingOverlay';
import { ActiveVoiceBanner } from './ActiveVoiceBanner';
import { AnnouncementBanner } from './AnnouncementBanner';
import { NgocHoangCloudModal } from './NgocHoangCloudModal';
import { NgocHoangImperialEdictModal } from './NgocHoangImperialEdictModal';
import { RapunzelTributeFooter } from './RapunzelTributeFooter';
import { PasswordModal } from './PasswordModal';
import { CocKienTroiModal } from './CocKienTroiModal';
import { ArtGalleryEntranceCard } from './ArtGalleryEntranceCard';
import { CommandLibraryPage } from './CommandLibraryPage';
import { ConfessionsPage } from './ConfessionsPage';
import { RPNavigationSubBar, MainSubTab } from './RPNavigationSubBar';
import { ArtGalleryPage } from './ArtGalleryPage';
import { AuthModal } from './AuthModal';
import { DailyCheckInBar } from './DailyCheckInBar';
import { DailyCheckInInfoModal } from './DailyCheckInInfoModal';
import { UnlockHellCharModal } from './UnlockHellCharModal';
import { HellInteractiveCharacterView } from './HellInteractiveCharacterView';
import { useAuth } from '../context/AuthContext';
import {
  subscribeUserDamRobux,
  claimDailyCheckIn,
  unlockHellCharacter,
  getCharacterHellCost,
  UserDamRobuxData,
} from '../services/damRobuxApi';
import { fireConfetti } from '../utils/confettiHelper';
import { INITIAL_RP_COMMANDS } from '../data/initialCommands';
import {
  getStoredRPCharacters,
  saveStoredRPCharacters,
} from '../data/rpCharacters';
import {
  fetchAllRobuxCounts,
  fetchDeviceVotes,
  upvoteCharacterRobux,
  subscribeToRobuxCounts,
} from '../services/robuxApi';
import { subscribeToAllCommentCounts } from '../services/commentsApi';
import {
  getLeaderboardSnapshot,
  forceRefreshLeaderboardSnapshot,
} from '../utils/leaderboardSnapshot';
import {
  isCharacterVotedLocally,
  getLocalVotedCharactersList,
} from '../utils/fingerprint';
import {
  playUiClick,
  playRobuxDonateSound,
  playReturnToHeaven,
} from '../utils/audio';
import {
  useCharacterVoice,
  getCurrentPlayingVoiceCharId,
  playCharacterVoice,
  stopCharacterVoice,
} from '../utils/characterVoice';

interface RPCharacterHubProps {
  onBackToWelcome?: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  targetCharacterId?: string | null;
  onClearTargetCharacter?: () => void;
}

export const RPCharacterHub: React.FC<RPCharacterHubProps> = ({
  onBackToWelcome,
  soundEnabled,
  onToggleSound,
  targetCharacterId,
  onClearTargetCharacter,
}) => {
  const [characters, setCharacters] = useState<RPCharacter[]>(() => getStoredRPCharacters());
  const [votedIds, setVotedIds] = useState<string[]>(() =>
    getLocalVotedCharactersList(getStoredRPCharacters().map((c) => c.id))
  );
  // Navigation Sub-Bar Tab State: 'home' (Trang Chủ) vs 'commands' (Kho Lệnh)
  const [activeSubTab, setActiveSubTab] = useState<MainSubTab>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  // 300ms Debounce for Search Query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [activeCategory, setActiveCategory] = useState<'all' | 'locked' | 'hiendai' | 'hocduong' | 'cotrang' | 'vnxua' | 'ngot' | 'nguoc' | 'khac' | 'f7'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'popular'>('newest');
  const [isGachaOpen, setIsGachaOpen] = useState(false);
  const [isNgocHoangModalOpen, setIsNgocHoangModalOpen] = useState(false);
  const [isImperialEdictOpen, setIsImperialEdictOpen] = useState(false);

  // NSFW / Hell Realm State (Always defaults to false / Hạ Giới on fresh visit or reset)
  const [isHellMode, setIsHellMode] = useState<boolean>(false);

  // User Authentication & Hell Mode Access Gate
  const { currentUser, isAdmin, loading: authLoading } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [isHellModeAuthPrompt, setIsHellModeAuthPrompt] = useState(false);
  const [isAgeVerificationOpen, setIsAgeVerificationOpen] = useState(false);
  const [isHellDevModalOpen, setIsHellDevModalOpen] = useState(false);
  const [isFallingOverlayActive, setIsFallingOverlayActive] = useState(false);

  // Robux Dăm & Daily Check-In States
  const [damRobuxData, setDamRobuxData] = useState<UserDamRobuxData>({
    damRobux: 0,
    lastCheckInDate: '',
    unlockedHellChars: [],
    isCheckedInToday: false,
  });
  const [isClaimingCheckIn, setIsClaimingCheckIn] = useState(false);
  const [isDailyInfoModalOpen, setIsDailyInfoModalOpen] = useState(false);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
  const [selectedUnlockChar, setSelectedUnlockChar] = useState<RPCharacter | null>(null);
  const [interactiveHellChar, setInteractiveHellChar] = useState<RPCharacter | null>(null);

  useEffect(() => {
    if (!currentUser) {
      setDamRobuxData({
        damRobux: 0,
        lastCheckInDate: '',
        unlockedHellChars: [],
        isCheckedInToday: false,
      });
      return;
    }

    const unsubscribe = subscribeUserDamRobux(currentUser.uid, (data) => {
      setDamRobuxData(data);
    });

    return () => unsubscribe();
  }, [currentUser]);

  // Password Modal states
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [selectedPasswordChar, setSelectedPasswordChar] = useState<RPCharacter | null>(null);

  // Locked link toast message
  const [lockedToastMessage, setLockedToastMessage] = useState<string | null>(null);
  const [lockedToastType, setLockedToastType] = useState<'lock' | 'warning'>('lock');
  const [warningNoticeChar, setWarningNoticeChar] = useState<RPCharacter | null>(null);

  useEffect(() => {
    if (!lockedToastMessage) return;
    const timer = setTimeout(() => {
      setLockedToastMessage(null);
    }, 3800);
    return () => clearTimeout(timer);
  }, [lockedToastMessage]);

  // Cóc Kiện Trời Modal states (Đánh trống xin gợi ý password)
  const [isCocKienTroiOpen, setIsCocKienTroiOpen] = useState(false);
  const [cocKienTroiCharId, setCocKienTroiCharId] = useState<string>('char-11-lucifer');

  // Phòng Tranh (Art Gallery) Page state - default to false so app always enters Home Hub first
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  const handleOpenGallery = () => {
    if (isHellMode) return;
    playUiClick(soundEnabled);
    setIsGalleryOpen(true);
  };

  const handleCloseGallery = () => {
    playUiClick(soundEnabled);
    setIsGalleryOpen(false);
  };

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(window.innerWidth >= 640 ? 20 : 10);
  // Real-time comment counts map
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    const handleResize = () => {
      setItemsPerPage(window.innerWidth >= 640 ? 20 : 10);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Reset page to 1 when filters, sort or mode changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory, sortBy, isHellMode]);

  // Smooth scroll to character from Imperial Edict or direct links
  const scrollToCharacter = useCallback((charId: string) => {
    setIsImperialEdictOpen(false);
    setIsNgocHoangModalOpen(false);

    // If currently in Hell Mode, switch back to Normal mode
    setIsHellMode(false);

    // Clear search and reset category to show all characters
    setSearchQuery('');
    setDebouncedSearchQuery('');
    setActiveCategory('all');
    setSortBy('newest');
    setActiveSubTab('home');

    // Find the character index in normal mode
    const normalList = characters.filter((c) => !c.isNsfw);
    const charIndex = normalList.findIndex((c) => c.id === charId);
    const targetPage = charIndex !== -1 ? Math.floor(charIndex / itemsPerPage) + 1 : 1;

    // Set page
    setCurrentPage(targetPage);

    // Scroll to the card and trigger highlight
    const attemptScroll = (retries = 8) => {
      setCurrentPage((cur) => {
        if (cur !== targetPage) return targetPage;
        return cur;
      });

      const el = document.getElementById(`char-${charId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-4', 'ring-amber-400', 'ring-offset-4', 'scale-[1.03]');
        setTimeout(() => {
          el.classList.remove('ring-4', 'ring-amber-400', 'ring-offset-4', 'scale-[1.03]');
        }, 3000);
      } else if (retries > 0) {
        setTimeout(() => attemptScroll(retries - 1), 120);
      }
    };

    setTimeout(() => {
      attemptScroll();
    }, 150);
  }, [characters, itemsPerPage]);

  useEffect(() => {
    if (targetCharacterId) {
      scrollToCharacter(targetCharacterId);
      onClearTargetCharacter?.();
    }
  }, [targetCharacterId, scrollToCharacter, onClearTargetCharacter]);

  // Sync data from centralized database
  const syncServerData = useCallback(async () => {
    try {
      const [counts, serverVotes] = await Promise.all([
        fetchAllRobuxCounts(),
        fetchDeviceVotes(),
      ]);

      // Update character counts if returned
      if (counts && Object.keys(counts).length > 0) {
        setCharacters((prev) => {
          let hasDiff = false;
          for (const char of prev) {
            const countVal = counts[char.id];
            if (typeof countVal === 'number' && countVal !== (char.robuxDonations || 0)) {
              hasDiff = true;
              break;
            }
          }
          if (!hasDiff) return prev;
          const updated = prev.map((char) => ({
            ...char,
            robuxDonations: typeof counts[char.id] === 'number' ? counts[char.id] : (char.robuxDonations || 0),
          }));
          saveStoredRPCharacters(updated);
          return updated;
        });
      }

      // Update voted list for this device
      if (serverVotes && serverVotes.length > 0) {
        setVotedIds((prev) => {
          const hasNew = serverVotes.some((id: string) => !prev.includes(id));
          if (!hasNew) return prev;
          const combined = Array.from(new Set([...prev, ...serverVotes]));
          return combined;
        });
      }
    } catch {
      // ignore
    }
  }, []);

  // Đồng bộ thời gian thực (Real-time Sync qua Firestore onSnapshot)
  useEffect(() => {
    // 1. Initial snapshot data fetch
    syncServerData();

    // 2. Real-time Firestore snapshot listener: Nhận dữ liệu cập nhật tức thì từ Firestore
    const unsubscribeRobux = subscribeToRobuxCounts((newCounts) => {
      setCharacters((prev) => {
        let changed = false;
        const updated = prev.map((char) => {
          if (typeof newCounts[char.id] === 'number' && newCounts[char.id] !== char.robuxDonations) {
            changed = true;
            return { ...char, robuxDonations: newCounts[char.id] };
          }
          return char;
        });
        if (changed) {
          saveStoredRPCharacters(updated);
          return updated;
        }
        return prev;
      });
    });

    // 3. Real-time Comment Counts listener
    const unsubscribeComments = subscribeToAllCommentCounts((counts) => {
      setCommentCounts(counts);
    });

    return () => {
      unsubscribeRobux();
      unsubscribeComments();
    };
  }, [syncServerData]);

  // Nút gạt "Giảm effect" cho người dùng máy yếu
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('roblox_rp_reduced_motion');
      if (saved !== null) return saved === 'true';
      return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('roblox_rp_reduced_motion', String(reducedMotion));
    } catch {}
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('reduced-motion-mode', reducedMotion);
    }
  }, [reducedMotion]);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => {
      const next = !prev;
      playUiClick(soundEnabled);
      return next;
    });
  }, [soundEnabled]);

  // Quản lý playingId ở component cha (RPCharacterHub) để truyền isSpeaking xuống từng thẻ,
  // kết hợp React.memo ngăn chặn 100% re-render các thẻ không liên quan
  const { playingId } = useCharacterVoice();

  const handleToggleVoice = useCallback((char: RPCharacter) => {
    if (!char.voiceUrl) return;
    const currentId = getCurrentPlayingVoiceCharId();
    if (currentId === char.id) {
      stopCharacterVoice();
    } else {
      playCharacterVoice(char);
    }
  }, []);

  // Handle Robux Donation with Anonymous Device Fingerprinting & Real-Time Sync
  const handleDonateRobux = useCallback(async (characterId: string) => {
    // Check if already voted on this device
    if (votedIds.includes(characterId) || isCharacterVotedLocally(characterId)) {
      return;
    }

    // Optimistic UI update
    playRobuxDonateSound(soundEnabled);
    setVotedIds((prev) => Array.from(new Set([...prev, characterId])));
    setCharacters((prev) => {
      const updated = prev.map((char) => {
        if (char.id === characterId) {
          const next = (char.robuxDonations || 0) + 1;
          return { ...char, robuxDonations: next };
        }
        return char;
      });
      saveStoredRPCharacters(updated);
      return updated;
    });

    // Send to central backend database
    try {
      const result = await upvoteCharacterRobux(characterId);
      if (result.success && typeof result.totalRobux === 'number') {
        setCharacters((prev) => {
          const updated = prev.map((char) => {
            if (char.id === characterId) {
              return { ...char, robuxDonations: result.totalRobux };
            }
            return char;
          });
          saveStoredRPCharacters(updated);
          return updated;
        });
      }
      if (result.votedCharacters) {
        setVotedIds((prev) => Array.from(new Set([...prev, ...result.votedCharacters])));
      }
    } catch {
      // Local optimistic state already applied
    }
  }, [soundEnabled, votedIds]);

  // Trigger Hell Mode Confirmation flow - Strictly requires admin email hiendichai@gmail.com during development
  const handleOpenAgeVerification = () => {
    if (!isAdmin) {
      playUiClick(soundEnabled);
      setIsHellDevModalOpen(true);
      return;
    }
    if (!currentUser) {
      setAuthModalMode('login');
      setIsHellModeAuthPrompt(true);
      setIsAuthModalOpen(true);
      return;
    }
    setIsAgeVerificationOpen(true);
  };

  const handleAuthSuccess = () => {
    if (isHellModeAuthPrompt) {
      setIsHellModeAuthPrompt(false);
      if (isAdmin) {
        setIsAgeVerificationOpen(true);
      } else {
        setIsHellDevModalOpen(true);
      }
    }
  };

  const handleConfirmHellMode = () => {
    // Strictly restrict Hell Mode to admin during development
    if (!isAdmin) {
      setIsAgeVerificationOpen(false);
      setIsHellDevModalOpen(true);
      return;
    }
    if (!currentUser) {
      setAuthModalMode('login');
      setIsHellModeAuthPrompt(true);
      setIsAuthModalOpen(true);
      return;
    }
    setIsGalleryOpen(false);
    setIsGachaOpen(false);
    setIsAgeVerificationOpen(false);
    setIsHellMode(true);
    setIsFallingOverlayActive(true);
    try {
      sessionStorage.setItem('roblox_rp_hell_mode', 'true');
    } catch {
      // ignore
    }
  };

  const handleFallingOverlayComplete = useCallback(() => {
    setIsFallingOverlayActive(false);
    setIsHellMode(true);
    try {
      sessionStorage.setItem('roblox_rp_hell_mode', 'true');
    } catch {
      // ignore
    }
  }, []);

  const handleReturnToEarth = useCallback(() => {
    playReturnToHeaven(soundEnabled);
    setIsHellMode(false);
    try {
      sessionStorage.setItem('roblox_rp_hell_mode', 'false');
    } catch {
      // ignore
    }
  }, [soundEnabled]);

  // If user is not admin (or logs out) while in Hell Mode, safely revert to Earth and show dev notice modal
  useEffect(() => {
    if (!authLoading && isHellMode && !isAdmin) {
      handleReturnToEarth();
      setIsHellDevModalOpen(true);
    }
  }, [authLoading, isHellMode, isAdmin, handleReturnToEarth]);

  // Direct activeSubTab to 'home' when entering Hell Mode (Kho Lệnh & Tâm Thư chỉ có ở Hạ Giới)
  useEffect(() => {
    if (isHellMode && (activeSubTab === 'commands' || activeSubTab === 'confessions')) {
      setActiveSubTab('home');
    }
  }, [isHellMode, activeSubTab]);

  // Daily Check-In Claim Handler
  const handleClaimDailyCheckIn = async () => {
    if (!currentUser) {
      setAuthModalMode('login');
      setIsHellModeAuthPrompt(true);
      setIsAuthModalOpen(true);
      return;
    }

    setIsClaimingCheckIn(true);
    const res = await claimDailyCheckIn(currentUser.uid);
    setIsClaimingCheckIn(false);

    if (res.success) {
      fireConfetti();
      setLockedToastType('warning');
      setLockedToastMessage(res.message);
    } else {
      setLockedToastType('lock');
      setLockedToastMessage(res.message);
    }
  };

  // Confirm Unlock Character Handler
  const handleConfirmUnlockHellChar = async (characterId: string): Promise<boolean> => {
    if (!currentUser) return false;
    const res = await unlockHellCharacter(currentUser.uid, characterId);
    if (res.success) {
      fireConfetti();
      setLockedToastType('warning');
      setLockedToastMessage(res.message);
      if (selectedUnlockChar && selectedUnlockChar.id === characterId) {
        setInteractiveHellChar(selectedUnlockChar);
        setIsUnlockModalOpen(false);
      }
      return true;
    } else {
      setLockedToastType('lock');
      setLockedToastMessage(res.message);
      return false;
    }
  };

  // Characters active in current mode (in Hell Mode, remove Yuuma, Rex, Âu Dương Nhất Sĩ, Seo Jihoon, Đừng Tạ Lỗi)
  const activeModeCharacters = useMemo(() => {
    if (!isHellMode) return characters;
    return characters.filter((c) => {
      const lowerId = c.id.toLowerCase();
      const lowerName = c.name.toLowerCase();
      const isYuuma = lowerId.includes('yuuma') || lowerName.includes('yuuma');
      const isRex = lowerId.includes('rex') || lowerName.includes('rex');
      const isAuDuong = lowerId.includes('au-duong') || lowerName.includes('âu dương');
      const isSeoJihoon = lowerId.includes('seo-jihoon') || lowerName.includes('seo jihoon');
      const isTaLoi = lowerId.includes('taloi') || lowerName.includes('tạ lỗi');
      return !isYuuma && !isRex && !isAuDuong && !isSeoJihoon && !isTaLoi;
    });
  }, [characters, isHellMode]);

  // Sorted by Robux donations descending for Leaderboard
  const sortedByRobux = useMemo(() => {
    return [...activeModeCharacters].sort((a, b) => b.robuxDonations - a.robuxDonations);
  }, [activeModeCharacters]);

  // 24-Hour Leaderboard Snapshot (Tự động cập nhật thứ hạng top 3 sau 24 tiếng để tránh lag nhảy vị trí)
  const [forceRefreshKey, setForceRefreshKey] = useState(0);

  const leaderboardInfo = useMemo(() => {
    const currentSortedIds = sortedByRobux.map((c) => c.id);
    return getLeaderboardSnapshot(currentSortedIds);
  }, [sortedByRobux, forceRefreshKey]);

  // Cho phép người dùng bấm nút cập nhật lại thứ hạng Top 3 ngay lập tức nếu muốn
  const handleForceRefreshLeaderboard = () => {
    playUiClick(soundEnabled);
    const currentSortedIds = sortedByRobux.map((c) => c.id);
    forceRefreshLeaderboardSnapshot(currentSortedIds);
    setForceRefreshKey((prev) => prev + 1);
  };

  // Top 3 nhân vật cho Bảng Xếp Hạng theo vị trí chốt 24h (Số tim vẫn nhảy real-time từ Firestore)
  const top3LeaderboardCharacters = useMemo(() => {
    const map = new Map(activeModeCharacters.map((c) => [c.id, c]));
    const list = leaderboardInfo.topIds.map((id) => map.get(id)).filter(Boolean) as RPCharacter[];
    if (list.length < 3) {
      return sortedByRobux.slice(0, 3);
    }
    return list;
  }, [activeModeCharacters, leaderboardInfo.topIds, sortedByRobux]);

  // Filtered and sorted characters for "Các chồng" section
  const filteredCharacters = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    const list = activeModeCharacters.filter((char) => {
      const matchSearch =
        !q ||
        char.name.toLowerCase().includes(q) ||
        char.roleTag.toLowerCase().includes(q) ||
        (char.plotSummary && char.plotSummary.toLowerCase().includes(q)) ||
        char.tags?.some((t) => t.toLowerCase().includes(q));

      if (!matchSearch) return false;

      if (activeCategory === 'locked') return Boolean(char.password) || char.tags?.some((t) => t.toLowerCase() === '🔒' || t.toLowerCase() === 'pass');
      if (activeCategory === 'hiendai') return char.tags?.some((t) => t.toLowerCase() === 'hiện đại');
      if (activeCategory === 'hocduong') return char.tags?.some((t) => t.toLowerCase() === 'học đường');
      if (activeCategory === 'cotrang') return char.tags?.some((t) => t.toLowerCase() === 'cổ trang');
      if (activeCategory === 'vnxua') return char.tags?.some((t) => t.toLowerCase() === 'vn xưa');
      if (activeCategory === 'ngot') return char.tags?.some((t) => t.toLowerCase() === 'ngọt');
      if (activeCategory === 'nguoc') return char.tags?.some((t) => t.toLowerCase() === 'ngược');
      if (activeCategory === 'khac') return char.tags?.some((t) => t.toLowerCase() === 'khác');
      if (activeCategory === 'f7') return char.tags?.some((t) => t.toLowerCase() === 'f7 big wrongs');

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'popular') {
        const diff = (b.robuxDonations || 0) - (a.robuxDonations || 0);
        if (diff !== 0) return diff;
      }
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [activeModeCharacters, debouncedSearchQuery, activeCategory, sortBy]);

  // Pagination logic
  const totalPages = Math.ceil(filteredCharacters.length / itemsPerPage);
  
  const paginatedCharacters = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredCharacters.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredCharacters, currentPage, itemsPerPage]);

  // Quick Open Plot
  const handleReadPlot = useCallback((char: RPCharacter) => {
    playUiClick(soundEnabled);
    if (char.plotUrl) {
      window.open(char.plotUrl, '_blank');
    }
  }, [soundEnabled]);

  // Quick Open Play
  const handlePlay = useCallback((char: RPCharacter) => {
    playUiClick(soundEnabled);

    if (isHellMode) {
      if (!currentUser) {
        setAuthModalMode('login');
        setIsHellModeAuthPrompt(true);
        setIsAuthModalOpen(true);
        return;
      }

      // Check if unlocked in Hell Mode (Admin has full access to all characters without restrictions)
      const isUnlocked = isAdmin || damRobuxData.unlockedHellChars.includes(char.id);
      if (!isUnlocked) {
        setSelectedUnlockChar(char);
        setIsUnlockModalOpen(true);
        return;
      }

      // IN HELL MODE: Do NOT navigate to external links!
      // Open the fullscreen interactive breathing character view directly:
      setInteractiveHellChar(char);
      return;
    }

    if (char.hasWarningPlayButton) {
      setWarningNoticeChar(char);
      setLockedToastType('warning');
      setLockedToastMessage(char.warningPlayMessage || 'Đợi thông báo tiếp theo để biết cách nhận được link');
      return;
    }

    if (char.isLinkLocked) {
      setLockedToastType('lock');
      setLockedToastMessage(`🔒 Link của ${char.name} đang tạm thời khóa theo yêu cầu của tác giả! Vui lòng quay lại sau nha ✨`);
      return;
    }

    if (char.password) {
      setSelectedPasswordChar(char);
      setIsPasswordModalOpen(true);
      return;
    }

    if (char.playUrl) {
      window.open(char.playUrl, '_blank');
    }
  }, [soundEnabled, isHellMode, currentUser, isAdmin, damRobuxData.unlockedHellChars]);

  // Open Cóc Kiện Trời Modal
  const handleOpenCocKienTroi = (char?: RPCharacter) => {
    playUiClick(soundEnabled);
    if (char?.id) {
      setCocKienTroiCharId(char.id);
    }
    setIsCocKienTroiOpen(true);
  };

  // Select and scroll to character from Gacha
  const handleSelectFromGacha = (char: RPCharacter) => {
    setSearchQuery('');
    setActiveCategory('all');
    setIsGachaOpen(false);

    setTimeout(() => {
      const el = document.getElementById(`char-${char.id}`);
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY - 100;
        window.scrollTo({ top: y, behavior: 'smooth' });
        el.classList.add('ring-4', isHellMode ? 'ring-red-500' : 'ring-pink-500', 'ring-offset-4', 'transition-all', 'duration-300');
        setTimeout(() => {
          el.classList.remove('ring-4', isHellMode ? 'ring-red-500' : 'ring-pink-500', 'ring-offset-4');
        }, 2000);
      }
    }, 150);
  };

  // Calculate rank lookup map for quick badges based on 24-hour leaderboard snapshot
  const rankMap = useMemo(() => {
    const map = new Map<string, { rank: number; label: string; color: string }>();
    top3LeaderboardCharacters.forEach((char, idx) => {
      map.set(char.id, {
        rank: idx + 1,
        label: `Top ${idx + 1}`,
        color: idx === 0 ? 'amber' : idx === 1 ? 'slate' : 'amber-700',
      });
    });
    return map;
  }, [top3LeaderboardCharacters]);

  if (isGalleryOpen && !isHellMode) {
    return (
      <ArtGalleryPage
        onBackToHub={handleCloseGallery}
        characters={characters}
        isHellMode={isHellMode}
        soundEnabled={soundEnabled}
      />
    );
  }

  return (
    <div
      className={`relative min-h-screen w-full flex flex-col font-dessert select-none overflow-x-hidden transition-colors duration-700 ${
        isHellMode ? 'text-purple-100 bg-[#0b020e]' : 'text-slate-800 bg-[#87CEEB]'
      }`}
    >
      {/* Background Switch: Heaven/Meadow vs Hell Landscape */}
      {isHellMode ? (
        <HellBackground reducedMotion={reducedMotion} />
      ) : (
        <RobloxBackground reducedMotion={reducedMotion} />
      )}

      {/* 1. TOP NAVIGATION BAR */}
      <RPTopNavBar
        onBackToWelcome={onBackToWelcome}
        votedCount={votedIds.length}
        totalCharacters={characters.length}
        isHellMode={isHellMode}
        onOpenAgeVerification={handleOpenAgeVerification}
        onReturnToEarth={handleReturnToEarth}
        onOpenGallery={handleOpenGallery}
        onOpenAuthModal={() => {
          setIsHellModeAuthPrompt(false);
          setAuthModalMode('login');
          setIsAuthModalOpen(true);
        }}
        reducedMotion={reducedMotion}
        onToggleReducedMotion={handleToggleReducedMotion}
      />

      {/* 1.1 DUAL-TAB NAVIGATION SUB-BAR (Trang Chủ & Kho Lệnh & Chế độ Địa Ngục 18+) */}
      <RPNavigationSubBar
        activeTab={activeSubTab}
        onTabChange={setActiveSubTab}
        isHellMode={isHellMode}
        soundEnabled={soundEnabled}
        totalCharacters={characters.length}
        totalCommands={INITIAL_RP_COMMANDS.length}
        onOpenAgeVerification={handleOpenAgeVerification}
        onReturnToEarth={handleReturnToEarth}
      />


      {/* 2. DYNAMIC MAIN VIEW: TRANG CHỦ vs KHO LỆNH vs TÂM THƯ */}
      {activeSubTab === 'commands' && !isHellMode ? (
        <CommandLibraryPage
          isHellMode={isHellMode}
          soundEnabled={soundEnabled}
          reducedMotion={reducedMotion}
        />
      ) : activeSubTab === 'confessions' && !isHellMode ? (
        <ConfessionsPage
          soundEnabled={soundEnabled}
          reducedMotion={reducedMotion}
        />
      ) : (
        <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-2.5 sm:px-6 md:px-12 py-4 sm:py-8">
          {/* Large Header Banner at Top */}
        <div
          className={`flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6 pb-4 sm:pb-6 border-b backdrop-blur-xs ${
            isHellMode ? 'border-red-900/50' : 'border-white/30'
          }`}
        >
          <div>
            <div
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-black mb-2.5 border-2 shadow-lg backdrop-blur-md transform hover:scale-[1.02] transition-transform select-none ${
                isHellMode
                  ? 'bg-gradient-to-r from-red-600 via-purple-600 to-amber-500 text-white border-red-300 ring-2 ring-purple-500/70 shadow-[0_0_20px_rgba(220,38,38,0.7)]'
                  : 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-amber-950 border-white ring-2 ring-amber-300/70 shadow-[0_4px_16px_rgba(245,158,11,0.45)]'
              }`}
            >
              <span className="text-sm">{isHellMode ? '🔥' : '💥'}</span>
              <span className="tracking-wide">
                {isHellMode
                  ? 'Độc quyền phân phối ngực Roblox chất lượng cao'
                  : 'Độc quyền phân phối chồng Roblox chất lượng cao'}
              </span>
              {isHellMode ? (
                <Sparkles className="w-3.5 h-3.5 text-amber-300 fill-amber-400 animate-pulse" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-800 fill-amber-500 animate-pulse" />
              )}
            </div>
            <h1 className="text-white text-2xl sm:text-4xl md:text-6xl font-black tracking-tight leading-tight dessert-title-shadow">
              {isHellMode ? 'Hi, my little demon!🔥' : 'Hi, my roblox kid! ✨'}
            </h1>
            <p
              className={`text-xs sm:text-sm md:text-base font-bold mt-1 drop-shadow-xs max-w-2xl ${
                isHellMode ? 'text-purple-200/90' : 'text-white/90'
              }`}
            >
              {isHellMode
                ? 'Dành cho các "dâm" yêu của mộng chè: nơi dục tình nảy nở và thăng hoa'
                : 'Dành cho các đáng yêu của mộng chè: nơi ái tình nảy nở (và Robux)'}
            </p>
          </div>

          {/* Quick Stats & Hell Realm Status Pill */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className={`px-3 sm:px-4 py-1.5 sm:py-2.5 rounded-xl sm:rounded-2xl backdrop-blur-md border shadow-xs sm:shadow-md flex items-center gap-2 ${
                isHellMode
                  ? 'bg-[#100314]/85 border-red-900/80 text-purple-200 shadow-[0_0_15px_rgba(220,38,38,0.3)]'
                  : 'bg-white/90 border-white text-slate-700'
              }`}
            >
              <Users className={`w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5] ${isHellMode ? 'text-red-400' : 'text-sky-600'}`} />
              <span className="text-[11px] sm:text-xs font-bold">
                Tổng: <strong className={`text-xs sm:text-sm font-black ${isHellMode ? 'text-amber-300' : 'text-sky-700'}`}>{activeModeCharacters.length}</strong> {isHellMode ? 'chồng damdang' : 'chồng RP'}
              </span>
            </div>
          </div>
        </div>

        {/* PROMINENT SEARCH BAR */}
        <div className="mb-5 sm:mb-8 w-full max-w-2xl mx-auto">
          {/* MARQUEE ANNOUNCEMENT TICKER BANNER */}
          <AnnouncementBanner
            onClick={() => setIsNgocHoangModalOpen(true)}
            soundEnabled={soundEnabled}
            isHellMode={isHellMode}
          />

          <div className="relative w-full shadow-md sm:shadow-lg rounded-xl sm:rounded-2xl group">
            <div className={`absolute inset-y-0 left-0 pl-3.5 sm:pl-5 flex items-center pointer-events-none ${isHellMode ? 'text-red-400' : 'text-sky-600'}`}>
              <Search className="w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6" />
            </div>
            <input
              id="input-search-husband-main"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isHellMode ? 'Tìm tên chồng damdang...' : 'Tìm tên chồng...'}
              className={`w-full pl-10 sm:pl-14 pr-10 sm:pr-12 py-2.5 sm:py-3.5 md:py-4 rounded-xl sm:rounded-2xl text-sm sm:text-base md:text-lg font-bold outline-none border-2 transition-all shadow-md sm:shadow-xl ${
                isHellMode
                  ? 'bg-[#0f0314]/90 hover:bg-[#16041c] focus:bg-[#16041c] text-purple-100 placeholder-purple-300/40 border-red-900/70 focus:border-red-500 shadow-[0_0_20px_rgba(220,38,38,0.25)]'
                  : 'bg-white/95 hover:bg-white focus:bg-white text-slate-900 placeholder-slate-400 border-white focus:border-sky-400'
              }`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                title="Xóa tìm kiếm"
                className="absolute inset-y-0 right-0 pr-3.5 sm:pr-5 flex items-center text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            )}
          </div>

          {/* DAILY CHECK-IN BAR (Chỉ có ở Chế độ Địa Ngục, nằm ngay dưới phần tìm tên chồng) */}
          {isHellMode && (
            <DailyCheckInBar
              isHellMode={isHellMode}
              damRobux={damRobuxData.damRobux}
              isCheckedInToday={damRobuxData.isCheckedInToday}
              isClaiming={isClaimingCheckIn}
              onClaimCheckIn={handleClaimDailyCheckIn}
              onOpenInfoModal={() => setIsDailyInfoModalOpen(true)}
              soundEnabled={soundEnabled}
              isAdmin={isAdmin}
            />
          )}
        </div>

        {/* SECTION 1: "Chồng giàu Robux" (LEADERBOARD TOP 3) - Only in normal mode */}
        {!isHellMode && !searchQuery && (
          <div
            className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 md:p-7 border sm:border-2 backdrop-blur-md shadow-md sm:shadow-xl mb-6 sm:mb-10 bg-white/85 border-white/80"
          >
            <RPRichLeaderboard
              topCharacters={top3LeaderboardCharacters}
              votedIds={votedIds}
              onPlay={handlePlay}
              onReadPlot={handleReadPlot}
              onDonateRobux={handleDonateRobux}
              isHellMode={false}
              remainingHours={leaderboardInfo.remainingHours}
              onRefreshLeaderboard={handleForceRefreshLeaderboard}
              reducedMotion={reducedMotion}
            />
          </div>
        )}

        {/* PROMINENT GACHA WHEEL BANNER (Chỉ hiển thị ở Hạ Giới, ẩn hoàn toàn trong Chế độ Địa Ngục) */}
        {!searchQuery && !isHellMode && (
          <GachaWheelBanner
            onOpenGacha={() => setIsGachaOpen(true)}
            soundEnabled={soundEnabled}
          />
        )}

        {/* 🎨 PHÒNG TRANH PROMINENT BANNER (Chỉ hiển thị ở Hạ Giới, ẩn hoàn toàn trong Chế độ Địa Ngục) */}
        {!searchQuery && !isHellMode && (
          <div className="mb-6 sm:mb-10 w-full">
            <ArtGalleryEntranceCard
              onOpenGallery={handleOpenGallery}
              isHellMode={isHellMode}
              soundEnabled={soundEnabled}
              reducedMotion={reducedMotion}
            />
          </div>
        )}

        {/* SECTION 2: "Các chồng / Danh sách nhân vật" */}
        <section
          className={`w-full rounded-2xl sm:rounded-3xl p-3 sm:p-5 md:p-7 border sm:border-2 backdrop-blur-md shadow-md sm:shadow-xl mb-8 sm:mb-12 ${
            isHellMode
              ? 'bg-gradient-to-b from-[#160418]/90 via-[#0f0212]/90 to-[#0a010c]/95 border-red-900/60 shadow-[0_4px_30px_rgba(0,0,0,0.85)]'
              : 'bg-white/85 border-white/80'
          }`}
        >
          {/* Section Subheader & Filters */}
          <div
            className={`flex flex-col gap-3 sm:gap-4 mb-4 sm:mb-6 pb-3 sm:pb-4 border-b ${
              isHellMode ? 'border-red-900/50' : 'border-slate-100'
            }`}
          >
            {/* Row 1: Section Title + Sort Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div
                  className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-xs sm:shadow-md text-white shrink-0 ${
                    isHellMode
                      ? 'bg-gradient-to-tr from-red-600 via-purple-600 to-amber-500 shadow-[0_0_15px_rgba(220,38,38,0.6)]'
                      : 'bg-gradient-to-tr from-sky-500 to-sky-400'
                  }`}
                >
                  {isHellMode ? <Flame className="w-4 h-4 sm:w-5 sm:h-5 fill-white" /> : <Users className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />}
                </div>
                <div className="min-w-0">
                  <h2 className={`text-lg sm:text-2xl font-black tracking-tight ${isHellMode ? 'text-purple-100' : 'text-slate-900'}`}>
                    {isHellMode ? 'Các chồng dâm' : 'Các chồng'}
                  </h2>
                  <span className={`text-[11px] sm:text-sm font-medium ${isHellMode ? 'text-purple-300/80' : 'text-slate-500'}`}>
                    {searchQuery
                      ? `Kết quả tìm kiếm cho "${searchQuery}" (${filteredCharacters.length})`
                      : isHellMode
                      ? 'Danh sách các chồng hư hỏng cần "phạt"'
                      : 'Danh sách lưu giữ các slot nhân vật Roleplay'}
                  </span>
                </div>
              </div>

              {/* Sort Mode Switcher: Mới nhất | Được yêu thích nhất */}
              <div
                role="group"
                aria-label="Chế độ sắp xếp nhân vật"
                className={`inline-flex items-center p-1 rounded-xl border self-start sm:self-auto shrink-0 ${
                  isHellMode
                    ? 'bg-[#0f0314]/85 border-red-900/60'
                    : 'bg-slate-100/90 border-slate-200/80'
                }`}
              >
                <button
                  id="sort-btn-newest"
                  type="button"
                  onClick={() => {
                    playUiClick(soundEnabled);
                    setSortBy('newest');
                  }}
                  className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap active:scale-95 ${
                    sortBy === 'newest'
                      ? isHellMode
                        ? 'bg-gradient-to-r from-red-600 to-purple-600 text-white shadow-sm'
                        : 'bg-sky-600 text-white shadow-sm'
                      : isHellMode
                      ? 'text-purple-200/80 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Mới nhất</span>
                </button>
                <button
                  id="sort-btn-popular"
                  type="button"
                  onClick={() => {
                    playUiClick(soundEnabled);
                    setSortBy('popular');
                  }}
                  className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap active:scale-95 ${
                    sortBy === 'popular'
                      ? isHellMode
                        ? 'bg-gradient-to-r from-red-600 via-rose-600 to-amber-500 text-white shadow-sm'
                        : 'bg-rose-500 text-white shadow-sm'
                      : isHellMode
                      ? 'text-purple-200/80 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 stroke-[2.5] ${sortBy === 'popular' ? 'fill-white' : ''}`} />
                  <span>Được yêu thích nhất</span>
                </button>
              </div>
            </div>

            {/* Row 2: Category Filter Pills */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1.5 custom-tag-scrollbar -mx-1 px-1">
              {[
                { key: 'all', label: `Tất cả (${activeModeCharacters.length})` },
                { key: 'locked', label: '🔒' },
                { key: 'hiendai', label: 'Hiện đại' },
                { key: 'hocduong', label: 'Học đường' },
                { key: 'cotrang', label: 'Cổ trang' },
                { key: 'vnxua', label: 'VN xưa' },
                { key: 'ngot', label: 'Ngọt' },
                { key: 'nguoc', label: 'Ngược' },
                { key: 'khac', label: 'Khác' },
                { key: 'f7', label: 'F7 Big Wrongs' },
              ].map((cat) => (
                <button
                  key={cat.key}
                  onClick={() => setActiveCategory(cat.key as any)}
                  className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-black transition-all cursor-pointer shadow-2xs active:scale-95 whitespace-nowrap shrink-0 ${
                    activeCategory === cat.key
                      ? isHellMode
                        ? 'bg-gradient-to-r from-red-600 via-purple-600 to-amber-500 text-white shadow-[0_0_12px_rgba(220,38,38,0.6)] border-t border-white/30'
                        : 'bg-sky-600 text-white shadow-xs border-t border-white/30'
                      : isHellMode
                      ? 'bg-[#0f0314]/80 text-purple-200 hover:bg-[#1a0522] border border-red-900/50'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Character Cards Grid: EXACTLY 2 COLUMNS ON MOBILE (grid-cols-2) with smooth mode transition */}
          {paginatedCharacters.length > 0 ? (
            <>
              <motion.div
                key={isHellMode ? 'hell-mode-active' : 'earth-mode-active'}
                initial={{ opacity: 0.75, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-6"
              >
                {paginatedCharacters.map((character) => (
                  <RPCharacterCard
                    key={character.id}
                    character={character}
                    hasVoted={votedIds.includes(character.id)}
                    isSpeaking={playingId === character.id}
                    onToggleVoice={handleToggleVoice}
                    onPlay={handlePlay}
                    onReadPlot={handleReadPlot}
                    onDonateRobux={handleDonateRobux}
                    rankBadge={rankMap.get(character.id)}
                    isHellMode={isHellMode}
                    commentCount={commentCounts[isHellMode ? `${character.id}_hell` : character.id] || 0}
                    reducedMotion={reducedMotion}
                    isUnlockedInHell={isAdmin || damRobuxData.unlockedHellChars.includes(character.id)}
                    hellCost={getCharacterHellCost(character.id)}
                    isAdmin={isAdmin}
                  />
                ))}
              </motion.div>

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 sm:gap-3 mt-8 sm:mt-10 mb-6">
                  {/* Stylized Previous Page Button */}
                  <button
                    id="btn-pagination-prev"
                    onClick={() => {
                      playUiClick(soundEnabled);
                      setCurrentPage(p => Math.max(1, p - 1));
                      window.scrollTo({ top: 300, behavior: 'smooth' });
                    }}
                    disabled={currentPage === 1}
                    aria-label="Trang trước"
                    title="Trang trước"
                    className={`group relative w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center transition-all duration-200 select-none ${
                      currentPage === 1 
                        ? 'opacity-30 cursor-not-allowed bg-slate-200/50 text-slate-400 border border-slate-200/40' 
                        : isHellMode 
                          ? 'bg-gradient-to-b from-red-950/90 to-black text-red-300 hover:text-white border-2 border-red-800/80 shadow-[0_0_16px_rgba(220,38,38,0.4)] hover:shadow-[0_0_24px_rgba(220,38,38,0.7)] hover:border-red-600 active:scale-90 cursor-pointer' 
                          : 'bg-gradient-to-b from-white via-white to-sky-50 text-slate-700 hover:text-sky-600 border-2 border-sky-100 shadow-[0_4px_16px_rgba(14,165,233,0.14)] hover:shadow-[0_6px_22px_rgba(14,165,233,0.25)] hover:border-sky-300 active:scale-90 cursor-pointer'
                    }`}
                  >
                    <ChevronsLeft className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5] transition-transform duration-200 group-hover:-translate-x-0.5" />
                  </button>

                  {/* Stylized Page Indicator / Pill Selector */}
                  <div className={`flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-2xl border-2 backdrop-blur-md shadow-xs ${
                    isHellMode 
                      ? 'bg-black/70 border-red-900/70 text-red-200' 
                      : 'bg-white/90 border-sky-100/90 text-slate-700'
                  }`}>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                      const isActive = pageNum === currentPage;
                      return (
                        <button
                          key={pageNum}
                          onClick={() => {
                            if (pageNum !== currentPage) {
                              playUiClick(soundEnabled);
                              setCurrentPage(pageNum);
                              window.scrollTo({ top: 300, behavior: 'smooth' });
                            }
                          }}
                          className={`min-w-[34px] sm:min-w-[38px] h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center transition-all duration-200 cursor-pointer ${
                            isActive
                              ? isHellMode
                                ? 'bg-gradient-to-r from-red-600 to-rose-700 text-white shadow-[0_0_14px_rgba(220,38,38,0.7)] border border-red-300/40 scale-105'
                                : 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/35 border border-sky-200/50 scale-105'
                              : isHellMode
                                ? 'text-red-400/70 hover:text-red-200 hover:bg-red-950/50'
                                : 'text-slate-500 hover:text-sky-600 hover:bg-sky-50'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
                  </div>

                  {/* Stylized Next Page Button */}
                  <button
                    id="btn-pagination-next"
                    onClick={() => {
                      playUiClick(soundEnabled);
                      setCurrentPage(p => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 300, behavior: 'smooth' });
                    }}
                    disabled={currentPage === totalPages}
                    aria-label="Trang sau"
                    title="Trang sau"
                    className={`group relative w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center transition-all duration-200 select-none ${
                      currentPage === totalPages 
                        ? 'opacity-30 cursor-not-allowed bg-slate-200/50 text-slate-400 border border-slate-200/40' 
                        : isHellMode 
                          ? 'bg-gradient-to-b from-red-950/90 to-black text-red-300 hover:text-white border-2 border-red-800/80 shadow-[0_0_16px_rgba(220,38,38,0.4)] hover:shadow-[0_0_24px_rgba(220,38,38,0.7)] hover:border-red-600 active:scale-90 cursor-pointer' 
                          : 'bg-gradient-to-b from-white via-white to-sky-50 text-slate-700 hover:text-sky-600 border-2 border-sky-100 shadow-[0_4px_16px_rgba(145,213,255,0.2)] hover:shadow-[0_6px_22px_rgba(14,165,233,0.25)] hover:border-sky-300 active:scale-90 cursor-pointer'
                    }`}
                  >
                    <ChevronsRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              )}
            </>
          ) : activeCategory === 'vnxua' && !searchQuery ? (
            <div
              className={`w-full py-8 sm:py-14 px-4 sm:px-6 flex flex-col items-center justify-center text-center backdrop-blur-md rounded-2xl sm:rounded-3xl border sm:border-2 shadow-md ${
                isHellMode ? 'bg-[#180606]/95 border-red-900/80' : 'bg-white/95 border-slate-200/80'
              }`}
            >
              <div className="relative w-36 h-36 sm:w-56 sm:h-56 rounded-2xl overflow-hidden shadow-md sm:shadow-lg border-2 border-sky-200 mb-4 sm:mb-5 bg-sky-50 flex items-center justify-center">
                <img
                  src="https://i.ibb.co/F9p186z/cf0014560db495e5fcd5bab9cc237c10.jpg"
                  alt="chưa có ông xã nào ở đây hếttt"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>

              <h3 className={`text-base sm:text-xl md:text-2xl font-black max-w-lg leading-snug ${isHellMode ? 'text-red-100' : 'text-slate-900'}`}>
                chưa có ông xã nào ở đây hếttt🥺💦
              </h3>

              <button
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className={`mt-4 sm:mt-6 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl text-white font-black text-xs sm:text-sm cursor-pointer shadow-md hover:shadow-lg transition-all active:scale-95 flex items-center gap-2 ${
                  isHellMode
                    ? 'bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500'
                    : 'bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-400 hover:to-sky-500'
                }`}
              >
                <X className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
                <span>Xem tất cả các chồng</span>
              </button>
            </div>
          ) : (
            <div
              className={`w-full py-8 sm:py-14 px-4 sm:px-6 flex flex-col items-center justify-center text-center backdrop-blur-md rounded-2xl sm:rounded-3xl border sm:border-2 shadow-md ${
                isHellMode ? 'bg-[#180606]/95 border-red-900/80' : 'bg-white/95 border-slate-200/80'
              }`}
            >
              <div className="relative w-36 h-36 sm:w-56 sm:h-56 rounded-2xl overflow-hidden shadow-md sm:shadow-lg border-2 border-pink-200 mb-4 sm:mb-5 bg-pink-50 flex items-center justify-center">
                <img
                  src="https://i.ibb.co/hJkq7VHp/9204390ef9b17b40be77241e0bf0374f.jpg"
                  alt="nhóc có chắc tên chồng này là đúng khumm"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://ibb.co/FL9PxzJG/9204390ef9b17b40be77241e0bf0374f.jpg';
                  }}
                />
              </div>

              <h3 className={`text-base sm:text-xl md:text-2xl font-black max-w-lg leading-snug ${isHellMode ? 'text-red-100' : 'text-slate-900'}`}>
                nhóc có chắc tên chồng này là đúng khumm
                <br />
                ((ヾ(≧皿≦ﾒ)ﾉ))
              </h3>

              <p className={`text-[11px] sm:text-sm mt-1.5 sm:mt-2 font-semibold max-w-md ${isHellMode ? 'text-red-300/70' : 'text-slate-500'}`}>
                {searchQuery ? `Không tìm thấy chồng nào khớp với từ khóa "${searchQuery}".` : 'Không có nhân vật nào trong mục này.'}
              </p>

              <button
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className={`mt-4 sm:mt-5 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl text-white font-black text-xs sm:text-sm cursor-pointer shadow-md hover:shadow-lg transition-all active:scale-95 flex items-center gap-2 ${
                  isHellMode
                    ? 'bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500'
                    : 'bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-400 hover:to-sky-500'
                }`}
              >
                <X className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
                <span>Xem tất cả các chồng</span>
              </button>
            </div>
          )}
        </section>

        {/* AI Họa Thần Rapunzel Flower Tribute Footer (Only in Earth Mode) */}
        {!isHellMode && <RapunzelTributeFooter soundEnabled={soundEnabled} isHellMode={isHellMode} />}
      </main>
      )}

      {/* Floating "Trở về Hạ Giới" (Return to Earth) Button when in Hell Mode */}
      {isHellMode && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 20 }}
          className="fixed bottom-6 left-6 z-40"
        >
          <button
            onClick={handleReturnToEarth}
            title="Trở về cõi trần gian tươi sáng"
            className="group flex items-center gap-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-emerald-500 hover:from-sky-400 hover:to-emerald-400 text-white font-black text-xs sm:text-sm border-2 border-white shadow-[0_0_25px_rgba(56,189,248,0.8)] cursor-pointer active:scale-95 transition-all"
          >
            <SunMedium className="w-5 h-5 text-yellow-200 group-hover:rotate-45 transition-transform" />
            <span className="tracking-wide">Trở về Hạ Giới 🌤️</span>
          </button>
        </motion.div>
      )}

      {/* Floating Bottom-Right Vinyl Record Audio Controller (Tự động tắt nhạc khi vào chế độ Chơi tương tác) */}
      {!interactiveHellChar && (
        <div className="fixed bottom-6 right-6 z-40">
          <VinylRecordButton
            isPlaying={soundEnabled && !interactiveHellChar}
            onTogglePlay={onToggleSound}
            isHellMode={isHellMode}
          />
        </div>
      )}

      {/* Floating Active Character Voice Speaker Banner */}
      <ActiveVoiceBanner characters={activeModeCharacters} />

      {/* Daily Check-In Explanation Info Modal */}
      <DailyCheckInInfoModal
        isOpen={isDailyInfoModalOpen}
        onClose={() => setIsDailyInfoModalOpen(false)}
        soundEnabled={soundEnabled}
      />

      {/* Unlock Hell Mode Character Modal */}
      <UnlockHellCharModal
        isOpen={isUnlockModalOpen}
        onClose={() => setIsUnlockModalOpen(false)}
        character={selectedUnlockChar}
        damRobux={damRobuxData.damRobux}
        isCheckedInToday={damRobuxData.isCheckedInToday}
        onConfirmUnlock={handleConfirmUnlockHellChar}
        onClaimCheckIn={handleClaimDailyCheckIn}
        soundEnabled={soundEnabled}
      />

      {/* Fullscreen Interactive Character View with AI Breathing Animation (Chế độ Địa Ngục) */}
      {interactiveHellChar && (
        <HellInteractiveCharacterView
          character={interactiveHellChar}
          isOpen={Boolean(interactiveHellChar)}
          onClose={() => setInteractiveHellChar(null)}
          soundEnabled={soundEnabled}
          isAdmin={isAdmin}
        />
      )}

      {/* Interactive Gacha Roulette Modal (Ẩn hoàn toàn trong Chế độ Địa Ngục) */}
      {!isHellMode && (
        <GachaModal
          isOpen={isGachaOpen}
          onClose={() => setIsGachaOpen(false)}
          characters={activeModeCharacters}
          soundEnabled={soundEnabled}
          reducedMotion={reducedMotion}
          onSelectCharacter={handleSelectFromGacha}
          onPlay={handlePlay}
          onReadPlot={handleReadPlot}
        />
      )}

      <PasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        character={selectedPasswordChar}
        soundEnabled={soundEnabled}
        isHellMode={isHellMode}
        onOpenCocKienTroi={handleOpenCocKienTroi}
      />

      {/* Cóc Kiện Trời: Đánh Trống Xin Gợi Ý Password */}
      <CocKienTroiModal
        isOpen={isCocKienTroiOpen}
        onClose={() => setIsCocKienTroiOpen(false)}
        characters={characters}
        initialSelectedCharId={cocKienTroiCharId}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenPasswordModal={(char) => {
          setSelectedPasswordChar(char);
          setIsPasswordModalOpen(true);
        }}
      />

      {/* Floating Cloud Announcement Modal (Ngọc Hoàng in Normal Mode / Cursed Letter in Hell Mode) */}
      <NgocHoangCloudModal
        isOpen={isNgocHoangModalOpen}
        onClose={() => setIsNgocHoangModalOpen(false)}
        soundEnabled={soundEnabled}
        isHellMode={isHellMode}
        onOpenImperialEdict={() => setIsImperialEdictOpen(true)}
      />

      {/* Chiếu Chỉ Từ Ngọc Hoàng (Imperial Edict Modal) */}
      <NgocHoangImperialEdictModal
        isOpen={isImperialEdictOpen}
        onClose={() => setIsImperialEdictOpen(false)}
        onSelectCharacter={scrollToCharacter}
        soundEnabled={soundEnabled}
      />

      {/* User Login & Registration Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
        initialMode={authModalMode}
        isHellModePrompt={isHellModeAuthPrompt}
        soundEnabled={soundEnabled}
      />

      {/* 18+ Age Verification Caution Modal for Hell Realm */}
      <AgeVerificationModal
        isOpen={isAgeVerificationOpen}
        onClose={() => setIsAgeVerificationOpen(false)}
        onConfirm={handleConfirmHellMode}
        soundEnabled={soundEnabled}
      />

      {/* Fullscreen Dramatic Falling Mascot & Shatter Screen Transition Overlay */}
      <HellFallingOverlay
        isActive={isFallingOverlayActive}
        onComplete={handleFallingOverlayComplete}
        soundEnabled={soundEnabled}
      />

      {/* Modal Thông Báo Nhận Link (ví dụ Valentin De Vigny) */}
      <AnimatePresence>
        {warningNoticeChar && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[190] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setWarningNoticeChar(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 rounded-3xl border-2 shadow-2xl relative ${
                isHellMode
                  ? 'bg-[#121215] border-amber-500/60 shadow-[0_20px_60px_rgba(0,0,0,0.85)] text-slate-100'
                  : 'bg-[#181d24] border-amber-400/80 shadow-[0_20px_60px_rgba(0,0,0,0.7)] text-slate-100'
              }`}
            >
              <div className="absolute top-3 right-3 z-10">
                <button
                  onClick={() => setWarningNoticeChar(null)}
                  className="p-2 rounded-full transition-colors cursor-pointer text-slate-400 hover:text-white hover:bg-white/10"
                  aria-label="Đóng"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col items-center text-center">
                {/* Warning Icon Badge */}
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3 border border-amber-400/40 shadow-[0_0_24px_rgba(245,158,11,0.25)]">
                  <AlertTriangle className="w-7 h-7 stroke-[2.5]" />
                </div>

                {/* Character preview */}
                <div className="flex items-center gap-2 mb-2 px-3 py-1 rounded-full bg-black/40 border border-amber-400/30">
                  <img
                    src={warningNoticeChar.avatarUrl}
                    alt={warningNoticeChar.name}
                    className="w-5 h-5 rounded-full object-cover border border-amber-400/40"
                  />
                  <span className="text-xs font-bold text-amber-300">
                    {warningNoticeChar.name}
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-black mb-3 text-amber-400 tracking-wide drop-shadow-sm">
                  Cảnh Báo Nội Dung & Hướng Dẫn Nhận Link
                </h3>

                {/* Khối Cảnh Báo Nội Dung */}
                <div className="w-full mb-3.5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/40 text-left">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300 text-xs sm:text-sm uppercase tracking-wide mb-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Cảnh báo nội dung:</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    Nhân vật này chứa các yếu tố được coi là <strong className="text-amber-300 font-bold">&quot;lệch lạc&quot;</strong> so với các tiêu chuẩn đạo đức thông thường. Rất mong bạn cân nhắc kỹ, đảm bảo tinh thần thoải mái nhất và giữ vững nhận thức phân biệt rõ ràng giữa thực tế và RP (Roleplay) trước khi bắt đầu.
                  </p>
                </div>

                {/* Khối Điều Kiện Nhận Link */}
                <div className="w-full mb-3.5 p-3.5 rounded-2xl bg-black/40 border border-slate-700/80 text-left space-y-2.5">
                  <div className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                    Vì tính chất của nhân vật, để nhận link Mộng Chè cần đảm bảo:
                  </div>

                  <div className="space-y-2 text-xs sm:text-sm text-slate-200">
                    <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.04] border border-white/5">
                      <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-black text-xs flex items-center justify-center shrink-0 border border-amber-400/30">
                        1
                      </span>
                      <p className="leading-relaxed">
                        Chụp <strong className="text-amber-300">CCCD</strong> của các bạn để rõ <strong className="text-white">tên</strong> và <strong className="text-white">năm sinh</strong> <span className="text-slate-400 text-xs">(có thể che tất cả các thông tin khác)</span>.
                      </p>
                    </div>

                    <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.04] border border-white/5">
                      <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-black text-xs flex items-center justify-center shrink-0 border border-amber-400/30">
                        2
                      </span>
                      <div className="flex-1">
                        <p className="leading-relaxed mb-2">
                          Inbox Facebook của Mộng Chè để nhận được link.
                        </p>
                        <a
                          href="https://www.facebook.com/profile.php?id=61590620211736"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => playUiClick(soundEnabled)}
                          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl font-bold text-xs bg-[#1877F2] hover:bg-[#166fe5] text-white shadow-md shadow-blue-900/40 active:scale-95 transition-all cursor-pointer border border-blue-400/30"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Inbox Facebook Mộng Chè</span>
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Lưu ý riêng từ Mộng Chè */}
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs leading-relaxed text-amber-200/90 mt-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-300 mb-1">
                      <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>💡 Lưu ý riêng từ Mộng Chè:</span>
                    </div>
                    <p className="text-slate-300">
                      Hãy chắc chắn bạn đã đủ tin tưởng Mộng Chè trước khi gửi thông tin. Mình cam kết tuyệt đối bảo mật và không chia sẻ hay sử dụng thông tin cá nhân của bạn cho bất kỳ mục đích nào khác hoặc bên thứ ba.
                    </p>
                  </div>
                </div>

                {/* Tiện ích trong lúc chờ link: Đọc Plot Truyện & Nghe Voice */}
                <div className="w-full mb-4 p-3 rounded-2xl bg-black/40 border border-amber-400/30 flex flex-col gap-2 text-left">
                  <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5 px-0.5">
                    <Sparkles className="w-3 h-3 text-amber-400" />
                    <span>Tiện ích trong lúc chờ link:</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {/* Nút Đọc Plot Truyện */}
                    {warningNoticeChar.plotUrl ? (
                      <a
                        href={warningNoticeChar.plotUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => playUiClick(soundEnabled)}
                        className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-md shadow-amber-500/20 active:scale-95 transition-all cursor-pointer border border-amber-300"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-slate-950" />
                        <span>Đọc Plot Truyện</span>
                      </a>
                    ) : (
                      <button
                        onClick={() => {
                          playUiClick(soundEnabled);
                          handleReadPlot(warningNoticeChar);
                          setWarningNoticeChar(null);
                        }}
                        className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-md shadow-amber-500/20 active:scale-95 transition-all cursor-pointer border border-amber-300"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-slate-950" />
                        <span>Đọc Plot Truyện</span>
                      </button>
                    )}

                    {/* Nút Nghe Voice */}
                    {warningNoticeChar.voiceUrl ? (
                      <button
                        type="button"
                        onClick={() => {
                          handleToggleVoice(warningNoticeChar);
                        }}
                        className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl font-bold text-xs border transition-all cursor-pointer shadow-sm active:scale-95 ${
                          playingId === warningNoticeChar.id
                            ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-amber-400/40 animate-pulse font-extrabold'
                            : 'bg-white/10 hover:bg-white/15 text-slate-100 border-white/15 hover:border-amber-400/50'
                        }`}
                      >
                        <Volume2 className={`w-3.5 h-3.5 ${playingId === warningNoticeChar.id ? 'text-slate-950 animate-bounce' : 'text-amber-400'}`} />
                        <span>{playingId === warningNoticeChar.id ? 'Đang phát...' : 'Nghe Voice'}</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs text-slate-400 italic border border-dashed border-white/15">
                        <Volume2 className="w-3.5 h-3.5 opacity-50" />
                        <span>Chưa có voice</span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => setWarningNoticeChar(null)}
                  className="w-full py-2.5 px-4 rounded-xl font-black text-sm bg-gradient-to-b from-amber-400 via-amber-500 to-yellow-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 border-t border-amber-100 border-b-2 border-amber-600 shadow-lg shadow-amber-500/30 active:scale-95 transition-all cursor-pointer"
                >
                  Đã hiểu
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Notification when clicking a temporarily locked or warning link */}
      <AnimatePresence>
        {lockedToastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[150] max-w-[92vw] sm:max-w-md px-4 py-3 rounded-2xl bg-slate-950/95 text-white border-2 border-amber-400 shadow-[0_10px_35px_rgba(0,0,0,0.65)] backdrop-blur-md flex items-center gap-3"
          >
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0 border border-amber-400/40">
              {lockedToastType === 'warning' ? (
                <AlertTriangle className="w-4 h-4 stroke-[2.5]" />
              ) : (
                <Lock className="w-4 h-4 stroke-[2.5]" />
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-100 flex-1 leading-snug">
              {lockedToastMessage}
            </p>
            <button
              onClick={() => setLockedToastMessage(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer shrink-0"
              title="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Feature Under Development Maintenance Modal for Non-Admin Users */}
      <HellModeDevModal
        isOpen={isHellDevModalOpen}
        onClose={() => setIsHellDevModalOpen(false)}
        soundEnabled={soundEnabled}
      />
    </div>
  );
};
