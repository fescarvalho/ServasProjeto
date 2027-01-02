import { useState, useEffect, useMemo, useRef, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";
import {
  Cross,
  Calendar,
  FileText,
  User,
  Clock,
  LogOut,
  Check,
  Trophy,
  Medal,
  Megaphone,
  ChevronLeft,
  ChevronRight,
  Search,
  Hourglass,
  Bell,
  BookMarked,
  CalendarPlus,
  CalendarOff,
  CheckCircle2,
  Trash2,
  Filter,
  WifiOff,
  RefreshCw,
  ArrowRight,
  Camera,
  Loader2,
  Eye,
  X,
  Ban,
  Cake,
  Sparkles,
  MessageCircle,
  Download,
  Gift,
  GraduationCap
} from "lucide-react";
import { Mass, MassPhotoData, UserData, Notice, SwapRequest } from "../types/types";
import { formatRole, getUserGender, setGlobalUserGenders } from "../constants/roles";
import { formatServoName, setGlobalShortNames, registerUsersFromMasses } from "../utils/format.utils";
import { getGoogleCalendarUrl, downloadMassICS } from "../utils/calendar.utils";
import {
  compressMassPhotoFile,
  computeVeteranCapUnlockMs,
  uploadMassPhoto,
  getMassPhoto,
  downloadMassPhotoFile,
  getScaleRules,
  ScaleRulesConfig,
} from "../services/api/mass.service";
import {
  getOfflinePhotoQueue,
  getOfflinePhotoForMass,
  enqueueOfflinePhoto,
  syncOfflinePhotos,
  OfflinePhotoItem,
} from "../services/storage/offlinePhoto.service";
import {
  getUserMetadata,
  getMyUnavailabilities,
  addUnavailability,
  removeUnavailability,
  UnavailabilityItem,
  ScaleSuspension,
  ImageConsentRecord,
} from "../services/api/user.service";
import {
  getMyPendingPrize,
  isRosaryPrize,
  MyPendingPrizeResponse,
  PrizeClaimRecord,
} from "../services/api/prize.service";
import { api } from "../services/api";
import { quizService } from "../services/quizService";
import * as swapRequestService from "../services/api/swap-request.service";
import { CountdownTimer } from "./CountdownTimer";
import { ImageConsentModal } from "./ImageConsentModal";
import { ToastContainer, ConfirmModal, useToast } from "./Toast";
import { theme } from "../theme/theme";
import { calculateRanking, getMassPoints } from "../utils/ranking.utils";
import { resolveLiturgicalColorInfo, getSacristyRoleTip } from "../utils/liturgyGuide.utils";
import {
  addDaysToYmd,
  findUnavailabilityForDate,
  formatUnavailabilityRangeLabel,
  getUnavailabilityDaySpan,
  getUnavailabilityKey,
} from "../utils/unavailability.utils";
import { lazyWithRetry } from "../utils/lazyWithRetry";
import "./css/UserPanel.css"; // CSS Importado aqui

// Lazy loading de abas secundárias e modais pesados (com auto-recuperação pós-deploy)
const OfficialDocument = lazyWithRetry(() => import("./OfficialDocument").then((m) => ({ default: m.OfficialDocument })));
const RankingModal = lazyWithRetry(() => import("./RankingModal").then((m) => ({ default: m.RankingModal })));
const BadgesModal = lazyWithRetry(() => import("./BadgesModal").then((m) => ({ default: m.BadgesModal })));
const WinnerModal = lazyWithRetry(() => import("./WinnerModal").then((m) => ({ default: m.WinnerModal })));
const TeamPhotosModal = lazyWithRetry(() => import("./TeamPhotosModal").then((m) => ({ default: m.TeamPhotosModal })));
const YearReviewModal = lazyWithRetry(() => import("./YearReviewModal").then((m) => ({ default: m.YearReviewModal })));
const Prayers = lazyWithRetry(() => import("./Prayers").then((m) => ({ default: m.Prayers })));

interface UserPanelProps {
  masses: Mass[];
  user: UserData;
  onToggleSignup: (massId: string) => void;
  onLogout: () => void;
  onUpdate?: () => void;
}

export function UserPanel({ masses, user, onToggleSignup, onLogout, onUpdate }: UserPanelProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"inscricoes" | "documento" | "oracoes">("inscricoes");
  const [onlyMyMasses, setOnlyMyMasses] = useState(false);
  const [showBadges, setShowBadges] = useState(false);
  const [showRanking, setShowRanking] = useState(false);
  const [showTeamPhotos, setShowTeamPhotos] = useState(false);
  const [showYearReview, setShowYearReview] = useState(false);
  const [nextLiturgyApiColor, setNextLiturgyApiColor] = useState<string | null>(null);
  const [pendingQuizCount, setPendingQuizCount] = useState(0);
  const [totalQuizCount, setTotalQuizCount] = useState(0);
  const [showUnavailabilityModal, setShowUnavailabilityModal] = useState(false);
  const [myUnavailabilities, setMyUnavailabilities] = useState<UnavailabilityItem[]>(() => {
    try {
      const raw = localStorage.getItem(`servas_unav_${user.id}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [unavDate, setUnavDate] = useState("");
  const [unavEndDate, setUnavEndDate] = useState("");
  const [unavReason, setUnavReason] = useState("");
  const [unavLoading, setUnavLoading] = useState(false);
  const [mySuspension, setMySuspension] = useState<ScaleSuspension | null>(() => {
    try {
      const raw = localStorage.getItem(`servas_suspension_${user.id}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [myInvestitureDate, setMyInvestitureDate] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`servas_investiture_${user.id}`) || null;
    } catch {
      return null;
    }
  });
  const [globalInvestitureDates, setGlobalInvestitureDates] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem("servas_investiture_map_v1");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [calendarModalMass, setCalendarModalMass] = useState<{ mass: Mass; roleLabel: string } | null>(null);
  const [notices, setNotices] = useState<Notice[]>(() => {
    try {
      const cached = localStorage.getItem("servas_notices_cache_v1");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [swapRequests, setSwapRequests] = useState<SwapRequest[]>([]);
  const [swapLoading, setSwapLoading] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [pendingMassIds, setPendingMassIds] = useState<string[]>([]);
  const { toasts, remove, show } = useToast();

  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [showPreReleasePopup, setShowPreReleasePopup] = useState(false);
  const [isPreReleaseWindow, setIsPreReleaseWindow] = useState(false);
  const [pendingPrize, setPendingPrize] = useState<MyPendingPrizeResponse | null>(null);
  const [scaleRules, setScaleRules] = useState<ScaleRulesConfig>({
    autoReleaseEnabled: true,
    releaseDayOfWeek: 1,
    releaseTime: "19:00",
    staggeredReleaseEnabled: true,
    veteranCutoffDate: "2026-11-29",
    newServoReleaseDayOfWeek: 1,
    newServoReleaseTime: "19:30",
    veteranLimitPerMassEnabled: true,
    maxVeteransPerMass: 2,
    maxVeteransPerTwoServerMass: 1,
    veteranLimitUnlockDayOfWeek: 3,
    veteranLimitUnlockTime: "00:00",
    reserveEnabled: false,
    limitsEnabled: true,
    monthlyLimit: 8,
    weeklyLimit: 2,
    lastMinuteUnlockHours: 24,
    exemptHolyWeek: true,
    exemptNovenario: true,
  });

  // Confirm modal state
  const [confirmState, setConfirmState] = useState<{ message: string; onConfirm: () => void } | null>(null);

  function promptConfirm(message: string): Promise<boolean> {
    return new Promise((resolve) => {
      setConfirmState({
        message,
        onConfirm: () => { setConfirmState(null); resolve(true); },
      });
      // Cancel resolves false via ConfirmModal onCancel
    });
  }

  // Ref para o Auto-Scroll e Virtualização
  const parentRef = useRef<HTMLDivElement>(null);
  const photoTargetMassIdRef = useRef<string | null>(null);

  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // --- FILTRO MENSAL ---
  // Sempre inicia no mês de Brasília, independente do fuso do dispositivo
  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    const brStr = now.toLocaleDateString("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
    // brStr formato: "MM/DD/YYYY"
    const [month, , year] = brStr.split("/").map(Number);
    return new Date(year, month - 1, 1);
  });

  useEffect(() => {
    api.get("/notices").then((res) => {
      setNotices(res.data);
      try {
        localStorage.setItem("servas_notices_cache_v1", JSON.stringify(res.data));
      } catch { }
    });
    getScaleRules().then(setScaleRules).catch(() => { });
    quizService
      .getAvailableQuizzes()
      .then((list) => {
        const activeOpen = list.filter((q) => !q.isExpired);
        setTotalQuizCount(activeOpen.length);
        setPendingQuizCount(activeOpen.filter((q) => !q.isAnswered).length);
      })
      .catch(() => { });
    loadSwapRequests();
    loadUnreadNotifications();
    getMyUnavailabilities()
      .then((list) => {
        if (Array.isArray(list)) {
          setMyUnavailabilities(list);
          try {
            localStorage.setItem(`servas_unav_${user.id}`, JSON.stringify(list));
          } catch { }
        }
      })
      .catch(() => { });

    getUserMetadata()
      .then((meta) => {
        if (meta?.genders) setGlobalUserGenders(meta.genders);
        if (meta?.shortNames) {
          setGlobalShortNames(meta.shortNames, meta.shortNamesByFull);
          setShortNamesRev((v) => v + 1);
        }
        if (meta?.investitureDates) {
          setGlobalInvestitureDates(meta.investitureDates);
          try {
            localStorage.setItem("servas_investiture_map_v1", JSON.stringify(meta.investitureDates));
          } catch { }
        }
        if (meta && "myInvestitureDate" in meta) {
          const inv = meta.myInvestitureDate || null;
          setMyInvestitureDate(inv);
          try {
            if (inv) {
              localStorage.setItem(`servas_investiture_${user.id}`, inv);
            } else {
              localStorage.removeItem(`servas_investiture_${user.id}`);
            }
          } catch { }
        }
        if (meta && "mySuspension" in meta) {
          const susp = meta.mySuspension || null;
          setMySuspension(susp);
          try {
            if (susp) {
              localStorage.setItem(`servas_suspension_${user.id}`, JSON.stringify(susp));
            } else {
              localStorage.removeItem(`servas_suspension_${user.id}`);
            }
          } catch { }
        }
        if (meta && "myImageConsent" in meta) {
          const consent = meta.myImageConsent || null;
          setMyImageConsent(consent);
          if (!consent && !hasAutoOpenedConsentRef.current) {
            hasAutoOpenedConsentRef.current = true;
            setShowImageConsentModal(true);
          }
        }
      })
      .catch(() => { });
  }, [user?.id]);

  const [myImageConsent, setMyImageConsent] = useState<ImageConsentRecord | null | undefined>(undefined);
  const [showImageConsentModal, setShowImageConsentModal] = useState(false);
  const hasAutoOpenedConsentRef = useRef(false);

  const [, setShortNamesRev] = useState(0);
  registerUsersFromMasses(masses, [user]);

  const todayBrStr = useMemo(() => {
    return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  }, []);

  const hasValidSuspension = Boolean(mySuspension && mySuspension.until >= todayBrStr);
  const isActiveSuspensionToday = Boolean(
    mySuspension && todayBrStr >= mySuspension.from && todayBrStr <= mySuspension.until
  );

  function isSuspendedForDate(dateKey: string): boolean {
    if (!hasValidSuspension || !mySuspension) return false;
    return isActiveSuspensionToday || (dateKey >= mySuspension.from && dateKey <= mySuspension.until);
  }

  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [pendingOfflinePhotos, setPendingOfflinePhotos] = useState<OfflinePhotoItem[]>(() =>
    getOfflinePhotoQueue(user.id)
  );
  const [isSyncingPhotos, setIsSyncingPhotos] = useState(false);
  const [uploadingPhotoMassId, setUploadingPhotoMassId] = useState<string | null>(null);
  const [photoSourcePickerMass, setPhotoSourcePickerMass] = useState<Mass | null>(null);
  useEffect(() => {
    if (photoSourcePickerMass?.id) {
      photoTargetMassIdRef.current = photoSourcePickerMass.id;
    }
  }, [photoSourcePickerMass]);
  const [viewingPhotoMass, setViewingPhotoMass] = useState<{
    mass: Mass;
    photo: MassPhotoData | null;
    loading: boolean;
  } | null>(null);

  const handleSyncOfflinePhotos = async (manual = false) => {
    setIsSyncingPhotos(true);
    try {
      const { syncedCount, failedMessages } = await syncOfflinePhotos(user.id);
      setPendingOfflinePhotos(getOfflinePhotoQueue(user.id));

      if (syncedCount > 0) {
        show(
          `📸 ${syncedCount} foto(s) da equipe salva(s) offline foi(ram) enviada(s) com sucesso!`,
          "success",
          6000
        );
        onUpdate?.();
      } else if (manual && failedMessages.length === 0) {
        show("Sem conexão estável no momento. As fotos continuam salvas com segurança no celular.", "info", 5000);
      }

      if (failedMessages.length > 0) {
        show(failedMessages[0], "error", 8000);
      }
    } finally {
      setIsSyncingPhotos(false);
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      handleSyncOfflinePhotos(false);
    };
    const handleOffline = () => setIsOnline(false);
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        handleSyncOfflinePhotos(false);
      }
    };

    setPendingOfflinePhotos(getOfflinePhotoQueue(user.id));
    if (navigator.onLine && getOfflinePhotoQueue(user.id).length > 0) {
      handleSyncOfflinePhotos(false);
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [user?.id]);

  function isMassInPhotoWindow(massDateIso: string): boolean {
    const now = new Date();
    const massDate = new Date(massDateIso);
    const diffHours = (now.getTime() - massDate.getTime()) / (1000 * 60 * 60);
    const nowBrDay = now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const massBrDay = massDate.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    return nowBrDay === massBrDay || (diffHours >= -4 && diffHours <= 24);
  }

  async function handleUploadTeamPhoto(massId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    const capturedAt = new Date().toISOString();

    try {
      setUploadingPhotoMassId(massId);
      const compressedDataUrl = await compressMassPhotoFile(file, 960, 0.74);

      const saveLocally = async (reasonMsg: string) => {
        let saved = enqueueOfflinePhoto({
          massId,
          userId: user.id,
          userName: user.name,
          imageDataUrl: compressedDataUrl,
          capturedAt,
        });
        if (!saved) {
          const compactDataUrl = await compressMassPhotoFile(file, 720, 0.6);
          saved = enqueueOfflinePhoto({
            massId,
            userId: user.id,
            userName: user.name,
            imageDataUrl: compactDataUrl,
            capturedAt,
          });
        }
        if (saved) {
          setPendingOfflinePhotos(getOfflinePhotoQueue(user.id));
          show(
            `📶 ${reasonMsg} A foto foi salva no celular e será enviada automaticamente assim que a internet voltar!`,
            "warning",
            8000
          );
        } else {
          show("Sem internet e sem espaço suficiente no navegador para salvar a foto offline.", "error", 7000);
        }
      };

      if (!navigator.onLine) {
        await saveLocally("Você está sem internet agora.");
        return;
      }

      try {
        await uploadMassPhoto(massId, compressedDataUrl, capturedAt);
        show("📸 Foto da equipe enviada com sucesso! A coordenação fará a conferência de presença.", "success", 6000);
        onUpdate?.();
      } catch (uploadErr: any) {
        const status = uploadErr?.response?.status;
        if (!uploadErr?.response || status >= 500 || status === 401) {
          await saveLocally("Sinal fraco ou sem conexão com o servidor.");
        } else {
          const msg = uploadErr?.response?.data?.error || "Erro ao enviar a foto da equipe.";
          show(msg, "error", 7000);
        }
      }
    } catch (err: any) {
      const msg = err?.message || "Erro ao processar a foto da equipe.";
      show(msg, "error", 7000);
    } finally {
      try {
        inputEl.value = "";
      } catch {
        // ignore
      }
      setUploadingPhotoMassId(null);
    }
  }

  async function handleViewTeamPhoto(mass: Mass) {
    if (!mass.hasPhoto) {
      const localPending = getOfflinePhotoForMass(mass.id, user.id);
      if (localPending) {
        setViewingPhotoMass({
          mass,
          photo: {
            massId: mass.id,
            uploadedById: localPending.userId,
            uploadedByName: `${formatServoName(localPending.userName, localPending.userId)} (salva offline)`,
            uploadedAt: localPending.capturedAt,
            imageDataUrl: localPending.imageDataUrl,
          },
          loading: false,
        });
        return;
      }
    }

    setViewingPhotoMass({ mass, photo: null, loading: true });
    try {
      const photo = await getMassPhoto(mass.id);
      setViewingPhotoMass({ mass, photo, loading: false });
    } catch (err: any) {
      setViewingPhotoMass(null);
      show(err?.response?.data?.error || "Não foi possível carregar a foto desta missa.", "error", 6000);
    }
  }

  function renderTeamPhotoSection(mass: Mass, jaEstouInscrita: boolean, souReserva: boolean) {
    if (!jaEstouInscrita || souReserva) return null;
    const inWindow = isMassInPhotoWindow(mass.date);
    const pendingLocal = !mass.hasPhoto ? pendingOfflinePhotos.find((p) => p.massId === mass.id) : undefined;
    if (!inWindow && !mass.hasPhoto && !pendingLocal) return null;
    const isUploading = uploadingPhotoMassId === mass.id;

    if (pendingLocal) {
      return (
        <div
          style={{
            marginTop: "8px",
            padding: "9px 10px",
            borderRadius: "9px",
            background: "#FFFBEB",
            border: "1.5px solid #FCD34D",
            display: "flex",
            flexDirection: "column",
            gap: "7px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#92400E", fontSize: "0.76rem", fontWeight: 800 }}>
              <Camera size={14} />
              <span>⏳ Foto salva no celular (aguardando internet)</span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => handleViewTeamPhoto(mass)}
              style={{
                padding: "5px 9px",
                borderRadius: "6px",
                border: "1px solid #FCD34D",
                background: "#FFFFFF",
                color: "#92400E",
                fontSize: "0.72rem",
                fontWeight: 800,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Eye size={12} /> Ver
            </button>
            <button
              type="button"
              onClick={() => setPhotoSourcePickerMass(mass)}
              disabled={isUploading}
              style={{
                padding: "5px 9px",
                borderRadius: "6px",
                border: `1px solid ${theme.colors.border}`,
                background: "#FFFFFF",
                color: theme.colors.primary,
                fontSize: "0.72rem",
                fontWeight: 700,
                cursor: isUploading ? "not-allowed" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Camera size={12} /> Trocar
            </button>
            {isOnline && (
              <button
                type="button"
                onClick={() => handleSyncOfflinePhotos(true)}
                disabled={isSyncingPhotos}
                style={{
                  padding: "5px 9px",
                  borderRadius: "6px",
                  border: "none",
                  background: "#92400E",
                  color: "#FFFFFF",
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  cursor: isSyncingPhotos ? "not-allowed" : "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <RefreshCw size={12} className={isSyncingPhotos ? "animate-spin" : ""} />
                <span>{isSyncingPhotos ? "Enviando..." : "Enviar agora"}</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    if (mass.hasPhoto) {
      return (
        <div
          style={{
            marginTop: "8px",
            padding: "8px 10px",
            borderRadius: "9px",
            background: "#F0FDF4",
            border: "1px solid #BBF7D0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#166534", fontSize: "0.76rem", fontWeight: 700 }}>
            <Camera size={14} />
            <span>
              Foto da equipe enviada{mass.photoUploadedBy ? ` por ${formatServoName(mass.photoUploadedBy)}` : ""}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <button
              type="button"
              onClick={() => handleViewTeamPhoto(mass)}
              style={{
                padding: "4px 8px",
                borderRadius: "6px",
                border: "1px solid #86EFAC",
                background: "#FFFFFF",
                color: "#166534",
                fontSize: "0.72rem",
                fontWeight: 800,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Eye size={12} /> Ver
            </button>
            {inWindow && (
              <button
                type="button"
                onClick={() => setPhotoSourcePickerMass(mass)}
                disabled={isUploading}
                style={{
                  padding: "4px 8px",
                  borderRadius: "6px",
                  border: `1px solid ${theme.colors.border}`,
                  background: "#FFFFFF",
                  color: theme.colors.primary,
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: isUploading ? "not-allowed" : "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  margin: 0,
                }}
              >
                {isUploading ? <Loader2 size={12} className="animate-spin" /> : <Camera size={12} />}
                <span>{isUploading ? "Enviando..." : "Trocar"}</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => setPhotoSourcePickerMass(mass)}
        disabled={isUploading}
        style={{
          marginTop: "8px",
          width: "100%",
          padding: "10px 12px",
          borderRadius: "9px",
          border: "none",
          background: "linear-gradient(135deg, #166534 0%, #15803D 100%)",
          color: "#FFFFFF",
          fontWeight: 800,
          fontSize: "0.8rem",
          cursor: isUploading ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "7px",
          boxShadow: "0 3px 10px rgba(22, 101, 52, 0.25)",
          textAlign: "center",
        }}
      >
        {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
        <span>{isUploading ? "Comprimindo e enviando foto..." : "📸 Enviar Foto da Equipe (Presença)"}</span>
      </button>
    );
  }

  async function loadUnreadNotifications() {
    try {
      const res = await api.get("/notifications/unread");
      const masses = res.data.masses as Mass[];

      const viewedIds = JSON.parse(localStorage.getItem("viewedMasses") || "[]");
      const unreadMasses = masses.filter((m: Mass) => !viewedIds.includes(m.id));

      setPendingMassIds(unreadMasses.map((m: Mass) => m.id));
      setUnreadCount(unreadMasses.length);
    } catch (err) {
      console.error("Erro notifications", err);
    }
  }

  // Polling inteligente para economizar dados móveis e bateria:
  // Só consulta quando a aba está visível e online, aumentando o intervalo em redes 2G/3G ou Economia de Dados
  useEffect(() => {
    const conn = (navigator as any).connection;
    const isSlowOrDataSaver =
      conn?.saveData === true || conn?.effectiveType === "2g" || conn?.effectiveType === "3g";
    const intervalMs = isSlowOrDataSaver ? 120000 : 60000;

    const p = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        loadUnreadNotifications();
      }
    }, intervalMs);

    const handleVis = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        loadUnreadNotifications();
      }
    };
    document.addEventListener("visibilitychange", handleVis);

    return () => {
      clearInterval(p);
      document.removeEventListener("visibilitychange", handleVis);
    };
  }, []);

  // --- Lógica da Premiação Mensal (3 Balões) ---
  // Continua abrindo os 3 balões em TODOS os logins/acessos até a vencedora estourar um balão!
  const hasAutoOpenedBalloonRef = useRef(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    hasAutoOpenedBalloonRef.current = false;

    const checkPendingBalloon = () => {
      getMyPendingPrize()
        .then((res) => {
          if (cancelled) return;
          const isUndeliveredRosary = Boolean(
            res?.alreadyClaimed &&
              res.claim &&
              !res.claim.delivered &&
              isRosaryPrize(res.claim.prizeWon)
          );

          if (!res?.eligible || (res.alreadyClaimed && !isUndeliveredRosary)) {
            setPendingPrize(null);
            return;
          }
          setPendingPrize(res);

          // Abre automaticamente se ainda não estourou o balão OU ganhou o Terço e ainda não preencheu o formulário (1x por sessão)
          const needsImmediateAction =
            !res.alreadyClaimed || (isUndeliveredRosary && !res.claim?.rosaryOrder);
          if (needsImmediateAction && !hasAutoOpenedBalloonRef.current) {
            hasAutoOpenedBalloonRef.current = true;
            setShowWinnerModal(true);
          }
        })
        .catch(() => { });
    };

    checkPendingBalloon();

    const handleVisPrize = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        checkPendingBalloon();
      }
    };
    document.addEventListener("visibilitychange", handleVisPrize);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisPrize);
    };
  }, [user?.id]);

  const handleBalloonClaimed = (claim: PrizeClaimRecord) => {
    setPendingPrize((prev) =>
      prev
        ? {
          ...prev,
          alreadyClaimed: true,
          claim,
        }
        : prev
    );
  };

  const handleCloseWinnerModal = () => {
    setShowWinnerModal(false);
    // Se ganhou um Terço ainda não entregue, mantém o banner para poder preencher/editar as preferências; nos demais prêmios, limpa o aviso
    setPendingPrize((prev) => {
      if (!prev?.alreadyClaimed) return prev;
      if (prev.claim && !prev.claim.delivered && isRosaryPrize(prev.claim.prizeWon)) {
        return prev;
      }
      return null;
    });
  };

  async function loadSwapRequests() {
    try {
      const data = await swapRequestService.getOpenSwapRequests();
      setSwapRequests(data);
    } catch (err) {
      console.error(err);
    }
  }

  async function handleRequestSwap(signupId: string) {
    const ok = await promptConfirm("Confirma o pedido de substituição? Outras servas verão este pedido e poderão aceitar.");
    if (!ok) return;
    try {
      setSwapLoading(signupId);
      await swapRequestService.createSwapRequest(signupId, user.id);
      await loadSwapRequests();
      show("Pedido de substituição enviado! Aguarde outra serva aceitar.", "success");
    } catch (err: any) {
      show(err?.response?.data?.message || "Erro ao criar pedido.", "error");
    } finally {
      setSwapLoading(null);
    }
  }

  async function handleAcceptSwap(swapRequestId: string) {
    const ok = await promptConfirm("Confirma que você vai assumir esta missa no lugar da serva solicitante?");
    if (!ok) return;
    try {
      setSwapLoading(swapRequestId);
      await swapRequestService.acceptSwapRequest(swapRequestId, user.id);
      await loadSwapRequests();
      show("Substituição realizada! A escala foi atualizada.", "success");
    } catch (err: any) {
      show(err?.response?.data?.message || "Erro ao aceitar substituição.", "error");
    } finally {
      setSwapLoading(null);
    }
  }

  async function handleCancelSwap(swapRequestId: string) {
    const ok = await promptConfirm("Cancelar o pedido de substituição?");
    if (!ok) return;
    try {
      setSwapLoading(swapRequestId);
      await swapRequestService.cancelSwapRequest(swapRequestId, user.id);
      await loadSwapRequests();
      show("Pedido cancelado.", "info");
    } catch (err: any) {
      show(err?.response?.data?.message || "Erro ao cancelar pedido.", "error");
    } finally {
      setSwapLoading(null);
    }
  }

  async function handleAddUnavailability(e: React.FormEvent) {
    e.preventDefault();
    if (!unavDate) return;
    const effectiveEnd = unavEndDate && unavEndDate.trim() ? unavEndDate.trim() : unavDate;
    if (effectiveEnd < unavDate) {
      show("A data final não pode ser anterior à data inicial.", "error");
      return;
    }
    try {
      setUnavLoading(true);
      const updated = await addUnavailability(unavDate, unavReason, effectiveEnd);
      setMyUnavailabilities(updated);
      try {
        localStorage.setItem(`servas_unav_${user.id}`, JSON.stringify(updated));
      } catch { }
      const isRange = effectiveEnd > unavDate;
      setUnavDate("");
      setUnavEndDate("");
      setUnavReason("");
      show(
        isRange
          ? "Período de ausência registrado! Esses dias não contarão como tempo sem escala."
          : "Ausência registrada! Este dia não contará como tempo sem escala.",
        "success"
      );
    } catch (err: any) {
      show(err?.response?.data?.error || "Erro ao registrar indisponibilidade.", "error");
    } finally {
      setUnavLoading(false);
    }
  }

  async function handleRemoveUnavailability(key: string) {
    try {
      setUnavLoading(true);
      const updated = await removeUnavailability(key);
      setMyUnavailabilities(updated);
      try {
        localStorage.setItem(`servas_unav_${user.id}`, JSON.stringify(updated));
      } catch { }
      show("Período/data liberado novamente.", "info");
    } catch {
      show("Erro ao remover ausência.", "error");
    } finally {
      setUnavLoading(false);
    }
  }

  // Helpers de Data
  const currentMonthName = selectedDate.toLocaleDateString("pt-BR", { month: "long" });
  const currentYear = selectedDate.getFullYear();

  // Navegação do Mês
  const handlePrevMonth = () => {
    setSelectedDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  };
  const handleNextMonth = () => {
    setSelectedDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  };

  // --- FILTRO MENSAL BASE ---
  const monthMasses = useMemo(() => {
    const filtered = masses.filter(mass => {
      const mDate = new Date(mass.date);
      const brDate = new Date(mDate.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));

      return (
        brDate.getMonth() === selectedDate.getMonth() &&
        brDate.getFullYear() === selectedDate.getFullYear()
      );
    });

    return filtered
      .filter(m => !m.name?.includes("Ajuste de Pontos"))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [masses, selectedDate]);

  const myMonthMassesCount = useMemo(() => {
    return monthMasses.filter(m => m.signups.some(s => s.userId === user.id)).length;
  }, [monthMasses, user.id]);

  // --- FILTRO PRINCIPAL (Ordenado por data + Filtro "Minhas Escalas") ---
  const filteredMasses = useMemo(() => {
    if (!onlyMyMasses) return monthMasses;
    return monthMasses.filter(m => m.signups.some(s => s.userId === user.id));
  }, [monthMasses, onlyMyMasses, user.id]);

  // --- AGRUPAMENTO POR DIA (para agrupar missas do mesmo dia e rolar 1 dia por vez) ---
  const groupedMassesByDay = useMemo(() => {
    const groups: { dateKey: string; dateObj: Date; masses: Mass[] }[] = [];
    const map = new Map<string, { dateKey: string; dateObj: Date; masses: Mass[] }>();

    for (const mass of filteredMasses) {
      const d = new Date(mass.date);
      const brKey = d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      let grp = map.get(brKey);
      if (!grp) {
        grp = { dateKey: brKey, dateObj: d, masses: [] };
        map.set(brKey, grp);
        groups.push(grp);
      }
      grp.masses.push(mass);
    }
    return groups;
  }, [filteredMasses]);

  const dayCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const hasAutoSelectedMonthRef = useRef(false);
  const lastScrolledContextRef = useRef("");

  // Se o mês atual já não tiver mais nenhuma missa futura (ex: fim do mês), avança automaticamente na abertura para o mês da próxima missa
  useEffect(() => {
    if (hasAutoSelectedMonthRef.current || masses.length === 0) return;
    hasAutoSelectedMonthRef.current = true;

    const cutoffMs = Date.now() - 60 * 60 * 1000;
    const validMasses = masses
      .filter((m) => !m.name?.includes("Ajuste de Pontos"))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const hasUpcomingInCurrentSelectedMonth = validMasses.some((m) => {
      const mTime = new Date(m.date).getTime();
      if (mTime < cutoffMs) return false;
      const brDate = new Date(new Date(m.date).toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      return (
        brDate.getMonth() === selectedDate.getMonth() &&
        brDate.getFullYear() === selectedDate.getFullYear()
      );
    });

    if (!hasUpcomingInCurrentSelectedMonth) {
      const nextUpcomingMass = validMasses.find((m) => new Date(m.date).getTime() >= cutoffMs);
      if (nextUpcomingMass) {
        const nextBr = new Date(
          new Date(nextUpcomingMass.date).toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })
        );
        setSelectedDate(new Date(nextBr.getFullYear(), nextBr.getMonth(), 1));
      }
    }
  }, [masses, selectedDate]);

  // --- AUTO-SCROLL PRECISO PARA O DIA MAIS PRÓXIMO DA ESCALA ---
  useEffect(() => {
    if (activeTab !== "inscricoes" || groupedMassesByDay.length === 0) return;

    const contextKey = `${selectedDate.getFullYear()}-${selectedDate.getMonth()}-${activeTab}-${onlyMyMasses}-${isMobile}`;
    if (lastScrolledContextRef.current === contextKey) return;

    const cutoffMs = Date.now() - 60 * 60 * 1000;
    const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

    const firstUpcoming =
      groupedMassesByDay.find((g) =>
        g.masses.some((m) => new Date(m.date).getTime() >= cutoffMs)
      ) || groupedMassesByDay.find((g) => g.dateKey >= todayKey);

    if (!firstUpcoming) return;

    const timer = setTimeout(() => {
      const el = dayCardRefs.current[firstUpcoming.dateKey];
      if (!el) return;

      lastScrolledContextRef.current = contextKey;

      if (isMobile && parentRef.current) {
        const container = parentRef.current;
        const targetLeft = el.offsetLeft - (container.clientWidth - el.clientWidth) / 2;
        container.scrollTo({
          left: Math.max(0, targetLeft),
          behavior: "smooth",
        });
      } else {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [selectedDate, activeTab, onlyMyMasses, isMobile, groupedMassesByDay]);

  // Função robusta para checar se expirou
  const checkStatus = (massDate: string, deadline?: string) => {
    const now = new Date();
    if (deadline) return new Date(deadline) < now;
    const massD = new Date(massDate);
    return massD < now;
  };

  // Atualiza automaticamente a tela no segundo exato em que uma abertura semanal agendada ou liberação de cota (00h de terça p/ quarta) chega
  useEffect(() => {
    const nowMs = Date.now();
    let nearestOpenMs = Infinity;
    for (const m of masses) {
      if (!m.open && m.scheduledOpenAt) {
        const t = new Date(m.scheduledOpenAt).getTime();
        if (!isNaN(t) && t > nowMs && t < nearestOpenMs) {
          nearestOpenMs = t;
        }
      }
      if (m.open && scaleRules.staggeredReleaseEnabled && scaleRules.veteranLimitPerMassEnabled !== false) {
        const capUnlockT = computeVeteranCapUnlockMs(m, scaleRules);
        if (!isNaN(capUnlockT) && capUnlockT > nowMs && capUnlockT < nearestOpenMs) {
          nearestOpenMs = capUnlockT;
        }
      }
    }
    const diff = nearestOpenMs - nowMs;
    if (diff > 0 && diff <= 12 * 3600 * 1000) {
      const timer = setTimeout(() => {
        if (onUpdate) onUpdate();
      }, diff + 400);
      return () => clearTimeout(timer);
    }
  }, [masses, onUpdate, scaleRules]);

  const isMyTierNewServo = useMemo(() => {
    if (!scaleRules.staggeredReleaseEnabled) return false;
    if (!myInvestitureDate || !/^\d{4}-\d{2}-\d{2}$/.test(myInvestitureDate)) return false;
    const cutoff = /^\d{4}-\d{2}-\d{2}$/.test(scaleRules.veteranCutoffDate || "")
      ? scaleRules.veteranCutoffDate!
      : "2026-11-29";
    return myInvestitureDate >= cutoff;
  }, [scaleRules.staggeredReleaseEnabled, scaleRules.veteranCutoffDate, myInvestitureDate]);

  const myEffectiveReleaseDay = isMyTierNewServo
    ? (scaleRules.newServoReleaseDayOfWeek ?? scaleRules.releaseDayOfWeek ?? 1)
    : (scaleRules.releaseDayOfWeek ?? 1);

  const myEffectiveReleaseTime = useMemo(() => {
    const candidate = isMyTierNewServo ? scaleRules.newServoReleaseTime : scaleRules.releaseTime;
    return candidate && /^\d{2}:\d{2}$/.test(candidate)
      ? candidate
      : isMyTierNewServo
        ? "19:30"
        : "19:00";
  }, [isMyTierNewServo, scaleRules.newServoReleaseTime, scaleRules.releaseTime]);

  const myEffectiveReleaseDayShortLabel = useMemo(() => {
    const shortNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    return shortNames[myEffectiveReleaseDay] || "Seg";
  }, [myEffectiveReleaseDay]);

  // Lembrete automático de Segunda-feira ANTES do horário de abertura do servo ao entrar/logar no app
  useEffect(() => {
    if (!user?.id || !scaleRules.autoReleaseEnabled) {
      setIsPreReleaseWindow(false);
      setShowPreReleasePopup(false);
      return;
    }

    const releaseDay = myEffectiveReleaseDay;
    const releaseTime = myEffectiveReleaseTime;

    const evaluatePreReleaseReminder = () => {
      const now = new Date();
      const brNow = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      const dayKey = now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const hhMm = `${String(brNow.getHours()).padStart(2, "0")}:${String(brNow.getMinutes()).padStart(2, "0")}`;

      const inWindow = brNow.getDay() === releaseDay && hhMm < releaseTime;
      setIsPreReleaseWindow(inWindow);

      if (!inWindow) {
        setShowPreReleasePopup(false);
        return;
      }

      const sessionKey = `servas_pre19h_seen_${dayKey}_${user.id}`;
      try {
        if (!sessionStorage.getItem(sessionKey)) {
          setShowPreReleasePopup(true);
        }
      } catch {
        setShowPreReleasePopup(true);
      }
    };

    evaluatePreReleaseReminder();
    const timer = setInterval(evaluatePreReleaseReminder, 30 * 1000);
    return () => clearInterval(timer);
  }, [user?.id, scaleRules.autoReleaseEnabled, myEffectiveReleaseDay, myEffectiveReleaseTime]);

  const handleDismissPreReleasePopup = () => {
    const dayKey = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    try {
      sessionStorage.setItem(`servas_pre19h_seen_${dayKey}_${user.id}`, "1");
    } catch {
      // ignore
    }
    setShowPreReleasePopup(false);
  };

  const handleUserLogout = () => {
    const dayKey = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    try {
      sessionStorage.removeItem(`servas_pre19h_seen_${dayKey}_${user.id}`);
    } catch {
      // ignore
    }
    onLogout();
  };

  // Contagem de escalas confirmadas regulares (não-substituição e fora de Semana Santa / Novenário) por semana e mês
  const myQuotaUsage = useMemo(() => {
    const byMonth: Record<string, number> = {};
    const byWeek: Record<string, number> = {};
    for (const m of masses) {
      if (m.name?.includes("Ajuste de Pontos") || m.limitExemptReason) continue;
      const myConf = m.signups?.find(
        (s) => s.userId === user.id && (s as any).status !== "RESERVA" && !s.isSubstitution
      );
      if (!myConf) continue;
      const ymKey = new Date(m.date).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
      byMonth[ymKey] = (byMonth[ymKey] || 0) + 1;
      if (m.weekCycleKey) {
        byWeek[m.weekCycleKey] = (byWeek[m.weekCycleKey] || 0) + 1;
      }
    }
    return { byMonth, byWeek };
  }, [masses, user.id]);

  const teamPhotosCount = useMemo(() => {
    return masses.filter((m) => m.hasPhoto).length;
  }, [masses]);

  const quotaSummary = useMemo(() => {
    const selectedYmKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}`;
    const monthUsed = myQuotaUsage.byMonth[selectedYmKey] || 0;

    const cutoffMs = Date.now() - 60 * 60 * 1000;
    const futureValid = masses
      .filter((m) => !m.name?.includes("Ajuste de Pontos") && new Date(m.date).getTime() >= cutoffMs)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const activeWeekMass = futureValid.find((m) => m.open) || futureValid[0] || null;
    const activeWeekKey = activeWeekMass?.weekCycleKey || "";
    const weekUsed = activeWeekKey ? myQuotaUsage.byWeek[activeWeekKey] || 0 : 0;
    const activeWeekExempt = activeWeekMass?.limitExemptReason || null;

    return {
      monthUsed,
      weekUsed,
      activeWeekExempt,
    };
  }, [masses, selectedDate, myQuotaUsage]);

  const formatScheduledOpenLabel = (iso?: string | null): string => {
    if (!iso) return "EM BREVE";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "EM BREVE";
    const wk = d
      .toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short" })
      .replace(".", "")
      .toUpperCase();
    const dm = d.toLocaleDateString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
    });
    const hm = d.toLocaleTimeString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
    });
    return `🔒 ABRE ${wk} ${dm} ÀS ${hm}`;
  };

  const getMassLimitBlockLabel = (
    mass: Mass,
    vagasRestantes: number,
    isFirstMaleForSolemnity = false
  ): string | null => {
    if (!scaleRules.limitsEnabled || mass.limitExemptReason || isFirstMaleForSolemnity) return null;
    const hoursUntil = (new Date(mass.date).getTime() - Date.now()) / (1000 * 60 * 60);
    if (
      scaleRules.lastMinuteUnlockHours > 0 &&
      hoursUntil <= scaleRules.lastMinuteUnlockHours &&
      vagasRestantes > 0
    ) {
      return null;
    }
    const ymKey = new Date(mass.date).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
    const wCount = mass.weekCycleKey ? myQuotaUsage.byWeek[mass.weekCycleKey] || 0 : 0;
    const mCount = myQuotaUsage.byMonth[ymKey] || 0;
    if (wCount >= scaleRules.weeklyLimit) {
      return `LIMITE SEMANAL (${wCount}/${scaleRules.weeklyLimit})`;
    }
    if (mCount >= scaleRules.monthlyLimit) {
      return `LIMITE MENSAL (${mCount}/${scaleRules.monthlyLimit})`;
    }
    return null;
  };

  const confirmedScore = useMemo(() => {
    return masses.reduce((acc, mass) => {
      const mySignup = mass.signups.find((s) => s.userId === user.id);
      if (mySignup && mySignup.present && (mySignup as any).status !== "RESERVA") return acc + 1;
      return acc;
    }, 0);
  }, [masses, user.id]);

  const currentMonthScore = useMemo(() => {
    const now = new Date();
    const monthlyRanking = calculateRanking(masses, now.getMonth(), now.getFullYear());
    return monthlyRanking.find((r) => r.id === user.id)?.score ?? 0;
  }, [masses, user.id]);

  const rankTitle = useMemo(() => {
    if (confirmedScore >= 100) return "Lenda de Santa Terezinha";
    if (confirmedScore >= 50) return "Guardiã(o) do Altar";
    if (confirmedScore >= 30) return "Coluna do Santuário";
    if (confirmedScore >= 15) return "Servo(a) Fiel";
    if (confirmedScore >= 5) return "Servo(a) Dedicado(a)";
    return "Iniciante do Altar";
  }, [confirmedScore]);

  const nextUpcomingScale = useMemo(() => {
    const minTime = Date.now() - 2 * 60 * 60 * 1000;
    const upcoming = masses
      .map((mass) => {
        const signup = mass.signups.find((s) => s.userId === user.id && (s as any).status !== "RESERVA");
        return signup ? { mass, signup } : null;
      })
      .filter((item): item is { mass: Mass; signup: Mass["signups"][number] } => {
        if (!item) return false;
        return new Date(item.mass.date).getTime() >= minTime;
      })
      .sort((a, b) => new Date(a.mass.date).getTime() - new Date(b.mass.date).getTime());

    return upcoming[0] || null;
  }, [masses, user.id]);

  // Busca cor litúrgica exata da API para a próxima escala (com cache por data e fallback local instantâneo)
  useEffect(() => {
    if (!nextUpcomingScale?.mass?.date) {
      setNextLiturgyApiColor(null);
      return;
    }
    const dateKey = new Date(nextUpcomingScale.mass.date).toLocaleDateString("en-CA", {
      timeZone: "America/Sao_Paulo",
    });
    const cacheKey = `servas_liturgy_cor_${dateKey}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        setNextLiturgyApiColor(cached);
        return;
      }
    } catch {
      // ignore
    }
    let active = true;
    api
      .get("/liturgy", { params: { date: dateKey } })
      .then((res) => {
        const cor = typeof res.data?.cor === "string" ? res.data.cor : null;
        if (active && cor) {
          setNextLiturgyApiColor(cor);
          try {
            sessionStorage.setItem(cacheKey, cor);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [nextUpcomingScale?.mass?.date]);

  // Missas que precisam de apoio urgente nas próximas 36 horas (substituições abertas ou vagas ociosas)
  const urgentSupportItems = useMemo(() => {
    const nowMs = Date.now();
    if (mySuspension?.until && new Date(mySuspension.until).getTime() > nowMs) {
      return [];
    }

    type UrgentItem =
      | {
        kind: "SWAP";
        key: string;
        swapId: string;
        mass: Mass;
        requesterName: string;
        roleLabel: string;
        hoursUntil: number;
      }
      | {
        kind: "OPEN_SLOT";
        key: string;
        mass: Mass;
        slotsLeft: number;
        hoursUntil: number;
      };

    const items: UrgentItem[] = [];
    const massById = new Map<string, Mass>();
    for (const m of masses) massById.set(m.id, m);

    const coveredMassIds = new Set<string>();

    // 1. Pedidos de substituição de colegas nas próximas 36h
    for (const sr of swapRequests) {
      if (sr.status !== "PENDING" || sr.requesterId === user.id) continue;
      const fullMass = massById.get(sr.signup.mass.id);
      const massDateStr = fullMass?.date || sr.signup.mass.date;
      const hoursUntil = (new Date(massDateStr).getTime() - nowMs) / (1000 * 60 * 60);
      if (hoursUntil <= 0 || hoursUntil > 36) continue;
      if (fullMass?.signups?.some((s) => s.userId === user.id)) continue;

      const targetMass: Mass =
        fullMass ||
        ({
          id: sr.signup.mass.id,
          date: sr.signup.mass.date,
          name: sr.signup.mass.name,
          maxServers: 4,
          open: true,
          published: true,
          signups: [],
        } as Mass);

      coveredMassIds.add(targetMass.id);
      items.push({
        kind: "SWAP",
        key: `swap-${sr.id}`,
        swapId: sr.id,
        mass: targetMass,
        requesterName: formatServoName(sr.requester?.name, sr.requesterId),
        roleLabel: sr.signup.role
          ? formatRole(sr.signup.role, getUserGender(user.id, user.name))
          : "Servo(a)",
        hoursUntil,
      });
    }

    // 2. Missas abertas com vagas vazias nas próximas 36h
    const myGender = getUserGender(user.id, user.name);
    for (const m of masses) {
      if (coveredMassIds.has(m.id)) continue;
      if (m.name?.includes("Ajuste de Pontos")) continue;
      if (m.open === false || checkStatus(m.date, m.deadline)) continue;

      const hoursUntil = (new Date(m.date).getTime() - nowMs) / (1000 * 60 * 60);
      if (hoursUntil <= 0 || hoursUntil > 36) continue;
      if (m.signups?.some((s) => s.userId === user.id)) continue;

      const confirmed = (m.signups || []).filter((s) => (s as any).status !== "RESERVA");
      const slotsLeft = m.maxServers - confirmed.length;
      if (slotsLeft <= 0) continue;

      const hasConfirmedMale = confirmed.some(
        (s) => getUserGender(s.userId, s.user?.name) === "M"
      );
      const isSolemnityMaleReserved =
        Boolean(m.isSolemnity) &&
        m.maxServers >= 3 &&
        slotsLeft === 1 &&
        hoursUntil > 24 &&
        !hasConfirmedMale &&
        myGender !== "M";
      if (isSolemnityMaleReserved) continue;

      const isFirstMaleForSolemnity =
        Boolean(m.isSolemnity) && m.maxServers >= 3 && myGender === "M" && !hasConfirmedMale;
      if (getMassLimitBlockLabel(m, slotsLeft, isFirstMaleForSolemnity) !== null) {
        continue;
      }

      items.push({
        kind: "OPEN_SLOT",
        key: `slot-${m.id}`,
        mass: m,
        slotsLeft,
        hoursUntil,
      });
    }

    items.sort((a, b) => a.hoursUntil - b.hoursUntil);
    return items.slice(0, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masses, swapRequests, user.id, user.name, mySuspension, scaleRules, myQuotaUsage]);

  return (
    <div
      className="user-panel-container"
      style={{
        width: "100%",
        minHeight: "100vh",
        overflowX: "hidden",
        position: "relative",
        display: "flex",
        flexDirection: "column",
        backgroundColor: theme.colors.background,
        paddingBottom: isMobile ? "74px" : "0",
      }}
    >
      <Suspense fallback={null}>
        {showBadges && (
          <BadgesModal
            masses={masses}
            userId={user.id}
            userName={user.name}
            onClose={() => setShowBadges(false)}
          />
        )}
        {showRanking && (
          <RankingModal
            masses={masses}
            currentUserId={user.id}
            currentUserName={user.name}
            onClose={() => setShowRanking(false)}
          />
        )}
        {showWinnerModal && pendingPrize?.eligible && pendingPrize.year !== undefined && pendingPrize.month !== undefined && (
          <WinnerModal
            score={pendingPrize.score || 0}
            totalPresences={pendingPrize.totalPresences}
            month={pendingPrize.month}
            year={pendingPrize.year}
            ymKey={pendingPrize.ymKey}
            customLabel={pendingPrize.customLabel}
            userName={formatServoName(user.name, user.id)}
            initialClaim={pendingPrize.claim || null}
            onClaimed={handleBalloonClaimed}
            onClose={handleCloseWinnerModal}
          />
        )}
        {showImageConsentModal && !showWinnerModal && (
          <ImageConsentModal
            userName={user.name}
            initialConsent={myImageConsent ?? null}
            onSaved={(saved) => {
              setMyImageConsent(saved);
              setShowImageConsentModal(false);
              show(
                saved.authorized
                  ? "Autorização de uso de imagem registrada com sucesso!"
                  : "Preferência registrada: uso de imagem não autorizado.",
                "success"
              );
            }}
            onLater={() => setShowImageConsentModal(false)}
          />
        )}
        {showTeamPhotos && (
          <TeamPhotosModal
            masses={masses}
            currentUserId={user.id}
            onClose={() => setShowTeamPhotos(false)}
          />
        )}
        {showYearReview && (
          <YearReviewModal
            masses={masses}
            userId={user.id}
            userName={user.name}
            onClose={() => setShowYearReview(false)}
          />
        )}
      </Suspense>

      {/* MODAL AUTOMÁTICO DE SEGUNDA-FEIRA (ANTES DAS 19H): LEMBRETE DE ABERTURA DAS ESCALAS */}
      {showPreReleasePopup && (
        <div
          onClick={handleDismissPreReleasePopup}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(24, 14, 8, 0.72)",
            zIndex: 10025,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "18px",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "linear-gradient(160deg, #FFFDF9 0%, #FAF5EC 100%)",
              width: "100%",
              maxWidth: "380px",
              borderRadius: "20px",
              padding: "24px 20px 20px",
              border: "2px solid #C8A46B",
              boxShadow: "0 20px 50px rgba(44, 26, 16, 0.4)",
              textAlign: "center",
              position: "relative",
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: "16px",
                background: "linear-gradient(135deg, #4A3222 0%, #6A4932 100%)",
                border: "1.5px solid #D4A44C",
                color: "#FDE68A",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "12px",
                boxShadow: "0 6px 16px rgba(74, 50, 34, 0.22)",
              }}
            >
              <Clock size={28} />
            </div>

            <div
              style={{
                display: "inline-block",
                background: "#FEF3C7",
                color: "#92400E",
                border: "1px solid #FDE68A",
                borderRadius: "999px",
                padding: "3px 11px",
                fontSize: "0.68rem",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                marginBottom: "8px",
              }}
            >
              ⏰ Lembrete de Segunda-feira
            </div>

            <h3 style={{ margin: "0 0 8px 0", color: "#3B2314", fontSize: "1.22rem", fontWeight: 900 }}>
              Escalas Abrem Hoje às {myEffectiveReleaseTime}!
            </h3>

            <p style={{ margin: "0 0 18px 0", color: "#5C4028", fontSize: "0.88rem", lineHeight: 1.5, fontWeight: 600 }}>
              Olá, <strong>{formatServoName(user.name, user.id)}</strong>! Hoje às{" "}
              <strong>{myEffectiveReleaseTime}</strong> abrem automaticamente as inscrições para as missas da semana. Fique atento(a) para garantir seus horários!
            </p>

            <button
              type="button"
              onClick={handleDismissPreReleasePopup}
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: "11px",
                border: "none",
                background: theme.colors.primaryGradient,
                color: "#FFFFFF",
                fontWeight: 900,
                fontSize: "0.92rem",
                cursor: "pointer",
                boxShadow: theme.colors.shadowPrimary,
              }}
            >
              Entendi, vou lembrar!
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE EXPORTAÇÃO PARA AGENDA DO CELULAR */}
      {calendarModalMass && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            backdropFilter: "blur(3px)",
          }}
          onClick={() => setCalendarModalMass(null)}
        >
          <div
            style={{
              background: "white",
              width: "100%",
              maxWidth: "360px",
              borderRadius: "14px",
              padding: "24px",
              boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
              border: `1px solid ${theme.colors.borderLight}`,
              textAlign: "center",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: "0 0 8px 0", color: theme.colors.primary, fontSize: "1.1rem" }}>
              Adicionar à Agenda
            </h3>
            <p style={{ margin: "0 0 18px 0", fontSize: "0.85rem", color: theme.colors.textSecondary }}>
              Escolha como deseja salvar o lembrete desta missa no seu celular (com alarme 1h antes):
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <a
                href={getGoogleCalendarUrl(calendarModalMass.mass, calendarModalMass.roleLabel)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setCalendarModalMass(null)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  padding: "12px",
                  borderRadius: "8px",
                  background: theme.colors.primaryGradient,
                  color: "white",
                  textDecoration: "none",
                  fontWeight: "bold",
                  fontSize: "0.85rem",
                }}
              >
                <CalendarPlus size={16} /> Abrir no Google Agenda
              </a>
              <button
                onClick={() => {
                  downloadMassICS(calendarModalMass.mass, calendarModalMass.roleLabel);
                  setCalendarModalMass(null);
                  show("Arquivo da agenda baixado! Abra-o para salvar o alarme.", "success");
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  padding: "12px",
                  borderRadius: "8px",
                  background: theme.colors.backgroundLight,
                  color: theme.colors.primary,
                  border: `1px solid ${theme.colors.border}`,
                  fontWeight: "bold",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                <Calendar size={16} /> Baixar para iPhone / Calendário (.ics)
              </button>
              <button
                onClick={() => setCalendarModalMass(null)}
                style={{
                  marginTop: "4px",
                  padding: "8px",
                  background: "transparent",
                  border: "none",
                  color: theme.colors.textMuted,
                  cursor: "pointer",
                  fontSize: "0.8rem",
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE INDISPONIBILIDADE PROGRAMADA / JUSTIFICATIVA DE AUSÊNCIA */}
      {showUnavailabilityModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            backdropFilter: "blur(3px)",
          }}
          onClick={() => setShowUnavailabilityModal(false)}
        >
          <div
            style={{
              background: "white",
              width: "100%",
              maxWidth: "400px",
              borderRadius: "14px",
              padding: "24px",
              boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
              border: `1px solid ${theme.colors.borderLight}`,
              maxHeight: "85vh",
              display: "flex",
              flexDirection: "column",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
              <h3 style={{ margin: 0, color: theme.colors.primary, fontSize: "1.05rem", display: "flex", alignItems: "center", gap: "8px" }}>
                <CalendarOff size={20} /> Indisponibilidade Programada
              </h3>
              <button onClick={() => setShowUnavailabilityModal(false)} style={{ background: "none", border: "none", cursor: "pointer", color: theme.colors.textSecondary, fontSize: "1.1rem" }}>✕</button>
            </div>
            <p style={{ margin: "0 0 12px 0", fontSize: "0.82rem", color: theme.colors.textSecondary, lineHeight: 1.4 }}>
              Informe um dia ou período (semana, quinzena, mês) em que não poderá servir. A coordenação não escalará você nessas datas e <strong>esses dias não contarão como tempo sem escala</strong>.
            </p>

            <form onSubmit={handleAddUnavailability} style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div>
                  <label style={{ fontSize: "0.75rem", fontWeight: "bold", color: theme.colors.textSecondary, display: "block", marginBottom: "4px" }}>
                    Data Inicial *
                  </label>
                  <input
                    type="date"
                    value={unavDate}
                    min={todayBrStr}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setUnavDate(nextStart);
                      if (!unavEndDate || (nextStart && unavEndDate < nextStart)) {
                        setUnavEndDate(nextStart);
                      }
                    }}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", fontWeight: "bold", color: theme.colors.textSecondary, display: "block", marginBottom: "4px" }}>
                    Data Final
                  </label>
                  <input
                    type="date"
                    value={unavEndDate || unavDate}
                    min={unavDate || todayBrStr}
                    onChange={(e) => setUnavEndDate(e.target.value)}
                  />
                </div>
              </div>

              {/* ATALHOS RÁPIDOS DE DURAÇÃO */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {[
                  { label: "1 Dia", addDays: 0 },
                  { label: "1 Semana", addDays: 6 },
                  { label: "15 Dias", addDays: 14 },
                  { label: "1 Mês", addDays: 29 },
                ].map((preset) => {
                  const baseStart = unavDate || todayBrStr;
                  const targetEnd = addDaysToYmd(baseStart, preset.addDays);
                  const isActivePreset =
                    Boolean(unavDate) && (unavEndDate || unavDate) === targetEnd;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        const s = unavDate || todayBrStr;
                        setUnavDate(s);
                        setUnavEndDate(addDaysToYmd(s, preset.addDays));
                      }}
                      style={{
                        flex: "1 1 auto",
                        padding: "5px 9px",
                        borderRadius: "999px",
                        border: `1px solid ${isActivePreset ? theme.colors.primary : theme.colors.border}`,
                        background: isActivePreset ? theme.colors.primaryFill : "#FAF8F5",
                        color: isActivePreset ? "#FFFFFF" : theme.colors.primary,
                        fontSize: "0.73rem",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {unavDate && (
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "#785A3C",
                    background: "#FAF8F5",
                    border: "1px solid #E5DEC9",
                    borderRadius: "8px",
                    padding: "7px 10px",
                    fontWeight: 700,
                  }}
                >
                  {(() => {
                    const span = getUnavailabilityDaySpan(unavDate, unavEndDate || unavDate);
                    return span === 1
                      ? "📅 1 dia selecionado (não conta como dia sem escala)"
                      : `📅 Período de ${span} dias selecionado (não contam como dias sem escala)`;
                  })()}
                </div>
              )}

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: "bold", color: theme.colors.textSecondary, display: "block", marginBottom: "4px" }}>Motivo / Justificativa (Opcional)</label>
                <input
                  type="text"
                  value={unavReason}
                  onChange={(e) => setUnavReason(e.target.value)}
                  placeholder="Ex: Viagem, Férias, Provas, Trabalho..."
                />
              </div>
              <button
                type="submit"
                disabled={unavLoading}
                style={{
                  padding: "12px",
                  background: theme.colors.primaryGradient,
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: "bold",
                  cursor: "pointer",
                }}
              >
                {unavLoading ? "Salvando..." : "+ Registrar Ausência"}
              </button>
            </form>

            <div style={{ flex: 1, overflowY: "auto", borderTop: `1px solid ${theme.colors.borderLight}`, paddingTop: "12px" }}>
              <strong style={{ fontSize: "0.8rem", color: theme.colors.textSecondary, display: "block", marginBottom: "8px" }}>
                Ausências Registradas ({myUnavailabilities.length})
              </strong>
              {myUnavailabilities.length === 0 ? (
                <p style={{ fontSize: "0.82rem", color: theme.colors.textMuted, textAlign: "center", padding: "12px 0", margin: 0 }}>
                  Nenhuma indisponibilidade programada.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {myUnavailabilities.map((item) => {
                    const itemKey = getUnavailabilityKey(item);
                    return (
                      <div
                        key={itemKey}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "8px 12px",
                          background: theme.colors.backgroundLight,
                          borderRadius: "8px",
                          border: `1px solid ${theme.colors.border}`,
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: "0.84rem", color: theme.colors.textMain, display: "block" }}>
                            {formatUnavailabilityRangeLabel(item, { includeWeekdayOnSingle: true })}
                          </strong>
                          {item.reason && <span style={{ fontSize: "0.77rem", color: theme.colors.textSecondary }}>{item.reason}</span>}
                        </div>
                        <button
                          onClick={() => handleRemoveUnavailability(itemKey)}
                          disabled={unavLoading}
                          style={{ background: "none", border: "none", color: theme.colors.danger, cursor: "pointer", padding: "4px" }}
                          title="Remover ausência"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HEADER HERO */}
      <div className="header-hero no-print" style={{ position: "relative", width: "100%", boxSizing: "border-box", paddingBottom: "34px" }}>
        <div style={{ position: "absolute", top: "calc(34px + env(safe-area-inset-top, 0px))", right: "14px", zIndex: 5 }}>
          <ThemeToggle variant="hero" showLabels={!isMobile} />
        </div>
        <div className="header-icon-wrapper">
          <Cross size={28} strokeWidth={2.2} color="#E6C786" />
        </div>

        <h1>GRUPO DE SERVOS E SERVAS <br /> SANTA TEREZINHA</h1>

        <div style={{
          marginTop: "10px",
          marginBottom: "6px",
          background: "rgba(255, 255, 255, 0.12)",
          border: "1px solid rgba(230, 199, 134, 0.35)",
          padding: "6px 18px",
          borderRadius: "8px",
          display: "inline-block",
          backdropFilter: "blur(5px)"
        }}>
          <p style={{ margin: 0, fontSize: "1rem", fontWeight: "500", fontStyle: "normal", color: "#FDFBF7" }}>
            Olá, <strong style={{ fontWeight: "800", color: "#E6C786" }}>{formatServoName(user.name, user.id)}</strong>
          </p>
        </div>

        <div style={{ marginTop: "6px", marginBottom: "2px" }}>
          <button
            type="button"
            onClick={() => setShowRanking(true)}
            style={{
              background: "rgba(230, 199, 134, 0.18)",
              border: "1px solid rgba(230, 199, 134, 0.45)",
              color: "#FDFBF7",
              padding: "5px 14px",
              borderRadius: "20px",
              fontSize: "0.76rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              backdropFilter: "blur(4px)",
            }}
            title="Abrir meu extrato de pontos e ranking"
          >
            <Trophy size={13} color="#E6C786" />
            <span>{currentMonthScore} pts este mês</span>
            <span style={{ opacity: 0.65 }}>•</span>
            <span style={{ color: "#E6C786" }}>{rankTitle}</span>
            <ArrowRight size={12} color="#E6C786" />
          </button>
        </div>

        <p style={{ fontSize: "0.85rem", opacity: 0.85, marginTop: "6px", letterSpacing: "0.5px" }}>"Servir ao Altar com zelo e alegria."</p>
      </div>

      {/* ABAS E AÇÕES RÁPIDAS */}
      <div className="container-tabs no-print" style={{ width: "100%", boxSizing: "border-box" }}>
        {/* Linha 1 (Desktop): Abas de navegação (no mobile ficam fixas na barra inferior) */}
        {!isMobile && (
          <div className="menu-tabs-scroll-wrapper" style={{
            display: "flex",
            width: "100%",
            background: "white",
            borderRadius: "12px 12px 0 0",
            padding: "6px 6px 0",
            boxSizing: "border-box",
            boxShadow: "0 -2px 10px rgba(0,0,0,0.05)",
            border: `1px solid ${theme.colors.borderLight}`,
            borderBottom: "none",
          }}>
            <button onClick={() => setActiveTab("inscricoes")} className={`tab-btn ${activeTab === "inscricoes" ? "active" : ""}`} style={{ flex: "1 0 auto", display: "flex", justifyContent: "center", gap: "5px" }}>
              <Calendar size={16} /> <span>Inscrições</span>
            </button>
            <button onClick={() => setActiveTab("documento")} className={`tab-btn ${activeTab === "documento" ? "active" : ""}`} style={{ flex: "1 0 auto", display: "flex", justifyContent: "center", gap: "5px" }}>
              <FileText size={16} /> <span>Escala</span>
            </button>
            <button onClick={() => setActiveTab("oracoes")} className={`tab-btn ${activeTab === "oracoes" ? "active" : ""}`} style={{ flex: "1 0 auto", display: "flex", justifyContent: "center", gap: "5px" }} title="Orações">
              <BookMarked size={16} /> <span>Orações</span>
            </button>
          </div>
        )}

        {/* Barra de ações rápidas com legendas claras */}
        <div
          style={{
            display: "flex",
            width: "100%",
            background: "white",
            borderRadius: isMobile ? "12px" : "0 0 12px 12px",
            padding: isMobile ? "6px 4px" : "4px 6px 6px",
            boxSizing: "border-box",
            border: `1px solid ${theme.colors.borderLight}`,
            borderTop: isMobile ? `1px solid ${theme.colors.borderLight}` : "1px solid #f0ede6",
            boxShadow: "0 6px 16px rgba(44, 26, 16, 0.08)",
            justifyContent: "space-between",
            gap: "2px",
          }}
        >
          <button
            onClick={() => setShowRanking(true)}
            className="tab-btn"
            style={{ flex: 1, color: theme.colors.success, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: "center", justifyContent: "center", gap: isMobile ? "2px" : "5px", padding: isMobile ? "6px 2px" : undefined, fontSize: isMobile ? "0.65rem" : "0.82rem" }}
            title="Placar Mensal e Extrato"
          >
            <Medal size={17} />
            <span>Placar</span>
          </button>
          <button
            onClick={() => setShowBadges(true)}
            className="tab-btn"
            style={{ flex: 1, color: theme.colors.warning, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: "center", justifyContent: "center", gap: isMobile ? "2px" : "5px", padding: isMobile ? "6px 2px" : undefined, fontSize: isMobile ? "0.65rem" : "0.82rem" }}
            title="Minhas Conquistas"
          >
            <Trophy size={17} />
            <span>Conquistas</span>
          </button>
          <button
            onClick={() => setShowUnavailabilityModal(true)}
            className="tab-btn"
            style={{ flex: 1, color: myUnavailabilities.length > 0 ? theme.colors.primary : theme.colors.textSecondary, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: "center", justifyContent: "center", gap: isMobile ? "2px" : "5px", padding: isMobile ? "6px 2px" : undefined, fontSize: isMobile ? "0.65rem" : "0.82rem", position: "relative" }}
            title="Indisponibilidade Programada / Justificar Ausência"
          >
            <CalendarOff size={17} />
            <span>Ausência</span>
            {myUnavailabilities.length > 0 && (
              <span style={{ position: "absolute", top: 2, right: isMobile ? 6 : 6, background: theme.colors.primaryFill, color: "white", fontSize: "0.58rem", fontWeight: "bold", padding: "1px 4px", borderRadius: "8px" }}>
                {myUnavailabilities.length}
              </span>
            )}
          </button>
          <div style={{ position: "relative", flex: 1, display: "flex" }}>
            <button
              onClick={() => {
                if (unreadCount > 0) {
                  show(`Existem escalas disponíveis para escolha. Veja na aba de inscrições.`, "info", 8000);
                  const viewedIds = JSON.parse(localStorage.getItem("viewedMasses") || "[]");
                  const novosIds = Array.from(new Set([...viewedIds, ...pendingMassIds]));
                  localStorage.setItem("viewedMasses", JSON.stringify(novosIds));
                  setUnreadCount(0);
                  setPendingMassIds([]);
                } else {
                  show("Você não tem missas abertas pendentes no momento.", "info");
                }
              }}
              className="tab-btn"
              style={{ width: "100%", color: unreadCount > 0 ? theme.colors.danger : theme.colors.textMuted, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: "center", justifyContent: "center", gap: isMobile ? "2px" : "5px", padding: isMobile ? "6px 2px" : undefined, fontSize: isMobile ? "0.65rem" : "0.82rem" }}
              title="Notificações do Sistema"
            >
              <Bell size={17} />
              <span>Avisos</span>
              {unreadCount > 0 && (
                <span style={{ position: "absolute", top: 2, right: 6, background: "red", color: "white", fontSize: "0.58rem", fontWeight: "bold", padding: "1px 5px", borderRadius: "10px", minWidth: "14px", textAlign: "center", lineHeight: "1" }}>
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
          <button
            onClick={handleUserLogout}
            className="tab-btn logout"
            style={{ flex: 1, display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: "center", justifyContent: "center", gap: isMobile ? "2px" : "5px", padding: isMobile ? "6px 2px" : undefined, fontSize: isMobile ? "0.65rem" : "0.82rem", color: theme.colors.dangerDark }}
            title="Sair da conta"
          >
            <LogOut size={17} />
            <span>Sair</span>
          </button>
        </div>

        {/* ATALHOS DE COMUNIDADE: RECICLAGEM (APENAS QUANDO HÁ QUIZ ATIVO PUBLICADO) E MURAL DE FOTOS */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: totalQuizCount > 0 ? "1fr 1fr" : "1fr",
            gap: "8px",
            marginTop: "8px",
          }}
        >
          {totalQuizCount > 0 && (
            <button
              type="button"
              onClick={() => navigate("/formacao/quizzes")}
              style={{
                background: "#FFFFFF",
                border: pendingQuizCount > 0 ? "1.5px solid #D97706" : `1px solid ${theme.colors.border}`,
                borderRadius: "12px",
                padding: "9px 11px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                cursor: "pointer",
                boxShadow: "0 2px 8px rgba(44, 26, 16, 0.05)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                <div
                  style={{
                    background: pendingQuizCount > 0 ? "#FEF3C7" : "#F5EFE6",
                    color: pendingQuizCount > 0 ? "#B45309" : theme.colors.primary,
                    width: 30,
                    height: 30,
                    borderRadius: "8px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <GraduationCap size={17} />
                </div>
                <div style={{ textAlign: "left", minWidth: 0 }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 800, color: theme.colors.primary, lineHeight: 1.15 }}>
                    Reciclagem
                  </div>
                  <div style={{ fontSize: "0.66rem", color: "#785A3C", fontWeight: 600 }}>
                    {pendingQuizCount > 0
                      ? `${pendingQuizCount} ${pendingQuizCount === 1 ? "quiz novo!" : "quizzes novos!"}`
                      : "Ver resultado"}
                  </div>
                </div>
              </div>
              {pendingQuizCount > 0 && (
                <span
                  style={{
                    background: "#D97706",
                    color: "#FFFFFF",
                    fontSize: "0.65rem",
                    fontWeight: 900,
                    padding: "2px 7px",
                    borderRadius: "999px",
                    flexShrink: 0,
                  }}
                >
                  {pendingQuizCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowTeamPhotos(true)}
            style={{
              background: "#FFFFFF",
              border: `1px solid ${theme.colors.border}`,
              borderRadius: "12px",
              padding: "9px 11px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(44, 26, 16, 0.05)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
              <div
                style={{
                  background: "#F5EFE6",
                  color: theme.colors.primary,
                  width: 30,
                  height: 30,
                  borderRadius: "8px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Camera size={16} />
              </div>
              <div style={{ textAlign: "left", minWidth: 0 }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 800, color: theme.colors.primary, lineHeight: 1.15 }}>
                  Mural de Fotos
                </div>
                <div style={{ fontSize: "0.66rem", color: "#785A3C", fontWeight: 600 }}>
                  {teamPhotosCount > 0
                    ? `${teamPhotosCount} ${teamPhotosCount === 1 ? "registro" : "registros"} (7 dias)`
                    : "Últimos 7 dias"}
                </div>
              </div>
            </div>
            {teamPhotosCount > 0 && (
              <span
                style={{
                  background: theme.colors.primaryFill,
                  color: "#FDFBF7",
                  fontSize: "0.65rem",
                  fontWeight: 900,
                  padding: "2px 7px",
                  borderRadius: "999px",
                  flexShrink: 0,
                }}
              >
                {teamPhotosCount}
              </span>
            )}
          </button>
        </div>

        {/* BOTÃO ESPECIAL DE FIM DE ANO: RETROSPECTIVA NO ALTAR */}
        <button
          type="button"
          onClick={() => setShowYearReview(true)}
          style={{
            width: "100%",
            marginTop: "8px",
            background: "linear-gradient(135deg, #4A3222 0%, #6A4932 55%, #3B2618 100%)",
            border: "1.5px solid #C8A46B",
            borderRadius: "12px",
            padding: "9px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            cursor: "pointer",
            color: "#FDFBF7",
            boxShadow: "0 4px 12px rgba(74, 50, 34, 0.16)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: "8px",
                background: "rgba(230, 199, 134, 0.2)",
                border: "1px solid rgba(230, 199, 134, 0.45)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#F3D99B",
                flexShrink: 0,
              }}
            >
              <Sparkles size={16} />
            </div>
            <div style={{ textAlign: "left", minWidth: 0 }}>
              <div style={{ fontSize: "0.8rem", fontWeight: 900, color: "#FFF8EB", lineHeight: 1.15 }}>
                ✨ Meu {new Date().getFullYear()} no Altar — Retrospectiva
              </div>
              <div style={{ fontSize: "0.67rem", color: "#E8D5B5", fontWeight: 600 }}>
                Veja seu resumo anual e compartilhe seu card
              </div>
            </div>
          </div>
          <ArrowRight size={16} color="#F3D99B" style={{ flexShrink: 0 }} />
        </button>
      </div>

      {/* FAIXA DE MODO OFFLINE / FOTOS PENDENTES */}
      {(!isOnline || pendingOfflinePhotos.length > 0) && (
        <div
          className="no-print"
          style={{
            margin: "12px 15px 0 15px",
            padding: "10px 14px",
            borderRadius: "10px",
            background: pendingOfflinePhotos.length > 0 ? "#FEF3C7" : "#F3F4F6",
            border: `1px solid ${pendingOfflinePhotos.length > 0 ? "#FCD34D" : "#D1D5DB"}`,
            color: pendingOfflinePhotos.length > 0 ? "#92400E" : "#374151",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            fontSize: "0.78rem",
            fontWeight: 700,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <WifiOff size={16} style={{ flexShrink: 0 }} />
            <span>
              {pendingOfflinePhotos.length > 0
                ? `${pendingOfflinePhotos.length} foto(s) da equipe salva(s) offline — será(ão) enviada(s) automaticamente ao conectar.`
                : "Modo Offline ativo — você pode consultar escalas e salvar a foto da equipe no celular para envio automático depois."}
            </span>
          </div>
          {pendingOfflinePhotos.length > 0 && isOnline && (
            <button
              type="button"
              onClick={() => handleSyncOfflinePhotos(true)}
              disabled={isSyncingPhotos}
              style={{
                background: "#92400E",
                color: "#fff",
                border: "none",
                borderRadius: "8px",
                padding: "5px 10px",
                fontSize: "0.72rem",
                fontWeight: 800,
                cursor: isSyncingPhotos ? "not-allowed" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                flexShrink: 0,
              }}
            >
              <RefreshCw size={12} className={isSyncingPhotos ? "animate-spin" : ""} />
              <span>{isSyncingPhotos ? "Enviando..." : "Sincronizar"}</span>
            </button>
          )}
        </div>
      )}


      {/* FAIXA LEMBRETE DE SEGUNDA-FEIRA ANTES DAS 19H */}
      {isPreReleaseWindow && (
        <div
          className="no-print"
          style={{
            margin: "12px 15px 0 15px",
            padding: "10px 14px",
            borderRadius: "12px",
            background: "linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)",
            border: "1.5px solid #F59E0B",
            color: "#78350F",
            display: "flex",
            alignItems: "center",
            gap: "9px",
            fontSize: "0.8rem",
            fontWeight: 800,
            boxShadow: "0 3px 10px rgba(217, 119, 6, 0.12)",
          }}
        >
          <Clock size={17} color="#B45309" style={{ flexShrink: 0 }} />
          <span>
            Hoje às <strong>{myEffectiveReleaseTime}</strong> abrem automaticamente as inscrições das escalas da semana!
          </span>
        </div>
      )}

      {/* BANNER DE AUTORIZAÇÃO DE USO DE IMAGEM PENDENTE */}
      {myImageConsent === null && !showImageConsentModal && (
        <div
          className="no-print"
          onClick={() => setShowImageConsentModal(true)}
          style={{
            margin: "12px 15px 0 15px",
            padding: "12px 14px",
            borderRadius: "14px",
            background: theme.colors.surfaceSubtle,
            border: `1.5px solid ${theme.colors.borderDark}`,
            color: theme.colors.textMain,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            cursor: "pointer",
            boxShadow: `0 4px 12px ${theme.colors.shadowBase}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <div
              style={{
                background: theme.colors.primaryFill,
                color: "#E6C786",
                padding: "8px",
                borderRadius: "50%",
                flexShrink: 0,
                display: "flex",
              }}
            >
              <Camera size={17} />
            </div>
            <div style={{ fontSize: "0.82rem", lineHeight: 1.35 }}>
              <div style={{ fontWeight: 900, fontSize: "0.85rem", color: theme.colors.primary }}>
                Autorização de Uso de Imagem pendente
              </div>
              <div style={{ fontSize: "0.74rem", fontWeight: 600, color: theme.colors.textSecondary }}>
                Peça ao seu responsável para responder o aviso do Instagram e aplicativo.
              </div>
            </div>
          </div>
          <span
            style={{
              background: theme.colors.primaryFill,
              color: "#FDFBF7",
              padding: "6px 11px",
              borderRadius: "999px",
              fontSize: "0.74rem",
              fontWeight: 800,
              flexShrink: 0,
              whiteSpace: "nowrap",
            }}
          >
            Responder
          </span>
        </div>
      )}

      {/* BANNER DE PREMIAÇÃO DO MÊS (BALÃO PENDENTE OU PERSONALIZAÇÃO DO TERÇO) */}
      {pendingPrize?.eligible &&
        (!pendingPrize.alreadyClaimed ||
          (pendingPrize.claim &&
            !pendingPrize.claim.delivered &&
            isRosaryPrize(pendingPrize.claim.prizeWon))) && (() => {
          const isRosaryFollowUp = Boolean(
            pendingPrize.alreadyClaimed &&
              pendingPrize.claim &&
              isRosaryPrize(pendingPrize.claim.prizeWon)
          );
          const hasRosaryOrder = Boolean(pendingPrize.claim?.rosaryOrder);

          return (
            <div
              className="no-print"
              onClick={() => setShowWinnerModal(true)}
              style={{
                margin: "12px 15px 0 15px",
                padding: "13px 15px",
                borderRadius: "14px",
                background: hasRosaryOrder ? theme.colors.surfaceSubtle : theme.colors.rankGoldBg,
                border: `1.5px solid ${hasRosaryOrder ? theme.colors.successBorder : theme.colors.rankGoldBorder}`,
                color: theme.colors.textMain,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                cursor: "pointer",
                boxShadow: "0 6px 16px rgba(217, 119, 6, 0.16)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                <div
                  style={{
                    background: hasRosaryOrder ? theme.colors.success : theme.colors.warning,
                    color: "#fff",
                    padding: "8px",
                    borderRadius: "50%",
                    flexShrink: 0,
                    display: "flex",
                  }}
                >
                  <Gift size={18} />
                </div>
                <div style={{ fontSize: "0.82rem", lineHeight: 1.35 }}>
                  {!pendingPrize.alreadyClaimed ? (
                    <>
                      <div style={{ fontWeight: 900, fontSize: "0.88rem", color: theme.colors.primary }}>
                        🎈 Você venceu o Destaque do Mês!
                      </div>
                      <div style={{ fontWeight: 600, color: theme.colors.textSecondary }}>
                        Toque aqui para escolher e estourar seu balão premiado!
                      </div>
                    </>
                  ) : isRosaryFollowUp && !hasRosaryOrder ? (
                    <>
                      <div style={{ fontWeight: 900, fontSize: "0.86rem", color: theme.colors.primary }}>
                        📿 Você ganhou um Terço!
                      </div>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: theme.colors.textSecondary }}>
                        Toque aqui para escolher cores, cruz, entremeio e nome do seu terço.
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontWeight: 900, fontSize: "0.85rem", color: theme.colors.successDark }}>
                        📿 Pedido do seu Terço enviado!
                      </div>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: theme.colors.textSecondary }}>
                        A coordenação já recebeu suas escolhas. Toque para ver ou editar.
                      </div>
                    </>
                  )}
                </div>
              </div>
              <span
                style={{
                  background: theme.colors.primaryFill,
                  color: "#FDFBF7",
                  padding: "6px 11px",
                  borderRadius: "999px",
                  fontSize: "0.74rem",
                  fontWeight: 800,
                  flexShrink: 0,
                  whiteSpace: "nowrap",
                }}
              >
                {!pendingPrize.alreadyClaimed
                  ? "Estourar 🎈"
                  : isRosaryFollowUp && !hasRosaryOrder
                    ? "Personalizar"
                    : "Ver / Editar"}
              </span>
            </div>
          );
        })()}

      {/* AVISO DE SUSPENSÃO TEMPORÁRIA DE ESCALAS */}
      {hasValidSuspension && mySuspension && (
        <div
          className="no-print"
          style={{
            margin: "12px 15px 0 15px",
            padding: "12px 14px",
            borderRadius: "12px",
            background: "linear-gradient(135deg, #FEF2F2 0%, #FFF1F2 100%)",
            border: "1.5px solid #F87171",
            color: "#991B1B",
            display: "flex",
            alignItems: "flex-start",
            gap: "10px",
            boxShadow: "0 4px 12px rgba(185, 28, 28, 0.1)",
          }}
        >
          <div style={{ background: "#DC2626", padding: "7px", borderRadius: "50%", color: "#fff", flexShrink: 0, marginTop: "2px" }}>
            <Ban size={18} />
          </div>
          <div style={{ fontSize: "0.82rem", lineHeight: 1.45 }}>
            <div style={{ fontWeight: 900, fontSize: "0.86rem", textTransform: "uppercase", letterSpacing: "0.3px", marginBottom: "2px" }}>
              Suspensão Temporária de Escalas
            </div>
            <div>
              Você está suspenso(a) de pegar novas escalas no período de{" "}
              <strong>{new Date(mySuspension.from + "T12:00:00").toLocaleDateString("pt-BR")}</strong> até{" "}
              <strong>{new Date(mySuspension.until + "T12:00:00").toLocaleDateString("pt-BR")}</strong>
              {mySuspension.reason ? ` (${mySuspension.reason})` : ""}.
            </div>
            <div style={{ marginTop: "3px", fontSize: "0.75rem", color: "#7F1D1D", fontWeight: 600 }}>
              Seu acesso ao aplicativo (avisos, escala oficial e orações) continua normal.
            </div>
          </div>
        </div>
      )}

      {/* AVISOS */}
      {(() => {
        const visibleNotices = notices.filter((n) => {
          const isChampionNotice =
            n.text?.includes("Destaque do mês") ||
            n.text?.includes("Serva Campeã") ||
            n.text?.includes("Campeão do mês");
          if (isChampionNotice && n.createdAt) {
            const ageMs = Date.now() - new Date(n.createdAt).getTime();
            if (!isNaN(ageMs) && ageMs > 48 * 60 * 60 * 1000) return false;
          }
          return true;
        });
        if (visibleNotices.length === 0) return null;
        return (
        <div className="no-print" style={{ margin: "15px 15px 5px 15px", display: "flex", flexDirection: "column", gap: "10px" }}>
          {visibleNotices.map((notice) => {
            const isBirthday = notice.id === "birthday-notice-auto" || Boolean(notice.isBirthday);

            if (isBirthday) {
              const people = notice.birthdayPeople && notice.birthdayPeople.length > 0 ? notice.birthdayPeople : [];
              const isMyBirthday = people.some((p) => p.id === user.id);
              const others = people.filter((p) => p.id !== user.id);
              const namesForWa = (others.length > 0 ? others : people).map((p) => formatServoName(p.name, p.id));
              const formattedWaNames =
                namesForWa.length <= 1
                  ? namesForWa[0] || ""
                  : namesForWa.length === 2
                    ? `${namesForWa[0]} e ${namesForWa[1]}`
                    : `${namesForWa.slice(0, -1).join(", ")} e ${namesForWa[namesForWa.length - 1]}`;
              const waText = `🎂 Parabéns, ${formattedWaNames}! Que Deus abençoe muito ${namesForWa.length > 1 ? "vocês" : "você"} e o serviço no Altar! 🙏🎉`;

              return (
                <div
                  key={notice.id}
                  className="notice-animated"
                  style={{
                    background: "linear-gradient(135deg, #FFFBF0 0%, #FDF2D6 55%, #FCE7B2 100%)",
                    border: "1.5px solid #D4A44C",
                    borderLeft: "5px solid #B8925A",
                    color: "#4A3222",
                    padding: "16px",
                    borderRadius: theme.borderRadius.md,
                    boxShadow: "0 6px 18px rgba(184, 146, 90, 0.22)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div
                      style={{
                        background: "linear-gradient(135deg, #B8925A 0%, #8C6530 100%)",
                        width: "42px",
                        height: "42px",
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        boxShadow: "0 3px 8px rgba(140, 101, 48, 0.3)",
                      }}
                    >
                      <Cake size={22} color="#FFFFFF" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          fontSize: "0.74rem",
                          fontWeight: 800,
                          textTransform: "uppercase",
                          letterSpacing: "0.07em",
                          color: "#8C6530",
                        }}
                      >
                        {isMyBirthday ? (
                          <>
                            <Sparkles size={13} />
                            <span>Feliz Aniversário!</span>
                          </>
                        ) : (
                          <span>
                            {people.length > 1 ? "🎂 Aniversariantes do Dia" : "🎂 Aniversariante do Dia"}
                          </span>
                        )}
                      </div>
                      {people.length === 0 && (
                        <div style={{ fontSize: "0.98rem", fontWeight: 700, color: "#4A3222", marginTop: "3px" }}>
                          {notice.text}
                        </div>
                      )}
                    </div>
                  </div>

                  {people.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                      {people.map((person) => (
                        <span
                          key={person.id}
                          style={{
                            background: "rgba(255, 255, 255, 0.9)",
                            border: "1px solid #E2BE72",
                            borderRadius: "999px",
                            padding: "6px 12px",
                            fontSize: "0.96rem",
                            fontWeight: 800,
                            color: "#4A3222",
                            boxShadow: "0 1px 4px rgba(74, 50, 34, 0.08)",
                          }}
                        >
                          🎉 {formatServoName(person.name, person.id)}
                        </span>
                      ))}
                    </div>
                  )}

                  <div style={{ fontSize: "0.88rem", color: "#5C4028", lineHeight: 1.45, fontWeight: 500 }}>
                    {isMyBirthday
                      ? "Hoje é o seu dia especial! Que Deus abençoe grandemente a sua vida e o seu serviço no Altar do Senhor! 🙏✨"
                      : `Vamos parabenizar e rezar! Que Deus abençoe muito ${people.length > 1 ? "as suas vidas" : "a sua vida"} e o serviço no Altar! 🙏✨`}
                  </div>

                  {people.length > 0 && others.length > 0 && (
                    <div>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          background: "#4A3222",
                          color: "#FFFFFF",
                          textDecoration: "none",
                          fontSize: "0.78rem",
                          fontWeight: 700,
                          padding: "7px 12px",
                          borderRadius: "8px",
                        }}
                      >
                        <MessageCircle size={14} />
                        <span>Parabenizar no WhatsApp</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div key={notice.id} className="notice-animated" style={{ background: theme.colors.warningLight, borderLeft: `5px solid ${theme.colors.warning}`, color: theme.colors.warningDark, padding: "15px", borderRadius: theme.borderRadius.md, display: "flex", alignItems: "center", gap: "12px", boxShadow: theme.colors.shadowBase }}>
                <div style={{ background: theme.colors.warning, padding: "8px", borderRadius: "50%", color: "white" }}>
                  <Megaphone size={20} fill="white" />
                </div>
                <div>
                  <strong style={{ display: "block", fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.5px", color: theme.colors.warningDark, marginBottom: "4px" }}>Comunicado do Grupo</strong>
                  <span style={{ display: "block", fontSize: "0.94rem", fontWeight: "bold", whiteSpace: "pre-line", lineHeight: 1.45 }}>{notice.text}</span>
                </div>
              </div>
            );
          })}
        </div>
        );
      })()}

      {/* CONTEÚDO PRINCIPAL */}
      <div style={{ flex: 1, width: "100%", boxSizing: "border-box" }}>
        {activeTab === "inscricoes" ? (
          <div>
            {/* BANNER DE APOIO URGENTE (PRÓXIMAS 36 HORAS: VAGAS VAZIAS OU SUBSTITUIÇÃO) */}
            {urgentSupportItems.length > 0 && (
              <div
                className="no-print"
                style={{
                  margin: "12px 16px 4px 16px",
                  padding: "12px 14px",
                  borderRadius: "14px",
                  background: theme.colors.urgentBg,
                  border: `1.5px solid ${theme.colors.urgentBorder}`,
                  boxShadow: `0 4px 12px ${theme.colors.shadowBase}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 900,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: theme.colors.ruralDark,
                    }}
                  >
                    🚨 Missa Precisando de Apoio ({urgentSupportItems.length})
                  </span>
                  <span style={{ fontSize: "0.67rem", fontWeight: 700, color: theme.colors.warningDark }}>
                    Próximas horas
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
                  {urgentSupportItems.map((item) => {
                    const d = new Date(item.mass.date);
                    const dStr = d.toLocaleDateString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      weekday: "short",
                      day: "2-digit",
                      month: "2-digit",
                    });
                    const tStr = d.toLocaleTimeString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      hour: "2-digit",
                      minute: "2-digit",
                    });
                    const loc = item.mass.local || "Santuário";

                    return (
                      <div
                        key={item.key}
                        style={{
                          background: theme.colors.surface,
                          border: `1px solid ${theme.colors.urgentItemBorder}`,
                          borderRadius: "10px",
                          padding: "9px 11px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: "0.82rem",
                              fontWeight: 800,
                              color: theme.colors.textMain,
                              textTransform: "capitalize",
                            }}
                          >
                            {dStr} • {tStr} — {loc}
                          </div>
                          <div style={{ fontSize: "0.73rem", color: theme.colors.ruralDark, fontWeight: 700, marginTop: "2px" }}>
                            {item.kind === "SWAP"
                              ? `🤝 ${item.requesterName} pediu substituição (${item.roleLabel})`
                              : `⛪ ${item.slotsLeft === 1 ? "Falta 1 servo(a)" : `Faltam ${item.slotsLeft} servos`} para completar a equipe`}
                          </div>
                        </div>

                        {item.kind === "SWAP" ? (
                          <button
                            type="button"
                            disabled={swapLoading === item.swapId}
                            onClick={() => handleAcceptSwap(item.swapId)}
                            style={{
                              background: "#C2410C",
                              color: "#FFFFFF",
                              border: "none",
                              borderRadius: "8px",
                              padding: "7px 11px",
                              fontSize: "0.74rem",
                              fontWeight: 800,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                              flexShrink: 0,
                            }}
                          >
                            {swapLoading === item.swapId ? "..." : "Assumir"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onToggleSignup(item.mass.id)}
                            style={{
                              background: theme.colors.primaryGradient,
                              color: "#FFFFFF",
                              border: "none",
                              borderRadius: "8px",
                              padding: "7px 11px",
                              fontSize: "0.74rem",
                              fontWeight: 800,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                              flexShrink: 0,
                            }}
                          >
                            Posso Servir
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CARD DE DESTAQUE: SUA PRÓXIMA ESCALA */}
            {nextUpcomingScale && (() => {
              const nextMass = nextUpcomingScale.mass;
              const nextSignup = nextUpcomingScale.signup;
              const nextDate = new Date(nextMass.date);
              const nextDateStr = nextDate.toLocaleDateString("pt-BR", {
                timeZone: "America/Sao_Paulo",
                weekday: "short",
                day: "2-digit",
                month: "2-digit",
              });
              const nextTimeStr = nextDate.toLocaleTimeString("pt-BR", {
                timeZone: "America/Sao_Paulo",
                hour: "2-digit",
                minute: "2-digit",
              });
              const nextRole = nextSignup.role
                ? formatRole(nextSignup.role, getUserGender(user.id, user.name))
                : "Auxiliar";
              const isConfirmedPresent = Boolean(nextSignup.present);
              const liturgyColor = resolveLiturgicalColorInfo(
                nextMass.date,
                nextMass.isSolemnity,
                nextMass.name,
                nextLiturgyApiColor
              );
              const sacristyTip = getSacristyRoleTip(nextRole, nextMass.published);

              return (
                <div
                  className="no-print"
                  style={{
                    margin: "12px 16px 4px 16px",
                    padding: "14px 16px",
                    borderRadius: "14px",
                    background: "linear-gradient(135deg, #FFFFFF 0%, #FAF6EE 100%)",
                    border: "1.5px solid #B8925A",
                    boxShadow: "0 4px 14px rgba(74, 50, 34, 0.08)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#8C6530" }}>
                      ⛪ Sua Próxima Escala
                    </span>
                    {isConfirmedPresent ? (
                      <span style={{ background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: "10px", fontSize: "0.68rem", fontWeight: 800 }}>
                        ✓ Presença Confirmada
                      </span>
                    ) : nextMass.hasPhoto ? (
                      <span style={{ background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: "10px", fontSize: "0.68rem", fontWeight: 800 }}>
                        📸 Foto da Equipe Enviada
                      </span>
                    ) : pendingOfflinePhotos.some((p) => p.massId === nextMass.id) ? (
                      <span style={{ background: "#FEF3C7", color: "#92400E", padding: "2px 8px", borderRadius: "10px", fontSize: "0.68rem", fontWeight: 800 }}>
                        ⏳ Foto Salva Offline
                      </span>
                    ) : nextMass.published ? (
                      <span
                        style={{
                          background: "linear-gradient(135deg, #4A3222 0%, #6A4932 100%)",
                          color: "#FDE68A",
                          border: "1.5px solid #D4A44C",
                          padding: "3px 10px",
                          borderRadius: "999px",
                          fontSize: "0.72rem",
                          fontWeight: 900,
                          boxShadow: "0 2px 6px rgba(74, 50, 34, 0.18)",
                        }}
                      >
                        ⭐ Função: {nextRole}
                      </span>
                    ) : (
                      <span style={{ background: "#F7F5F0", color: theme.colors.primary, border: `1px solid ${theme.colors.border}`, padding: "2px 8px", borderRadius: "10px", fontSize: "0.68rem", fontWeight: 700 }}>
                        Aguardando publicação
                      </span>
                    )}
                  </div>

                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.98rem", color: "#23170F", textTransform: "capitalize" }}>
                      {nextDateStr} • {nextTimeStr}
                      {nextMass.name ? ` — ${nextMass.name}` : ""}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "4px", fontSize: "0.78rem", color: "#5A4332", fontWeight: 600 }}>
                      <span>
                        📍 {nextMass.local || "Santuário"}
                        {nextMass.published && ` • Função: ${nextRole}`}
                      </span>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: liturgyColor.bgColor,
                          border: `1px solid ${liturgyColor.borderColor}`,
                          color: liturgyColor.textColor,
                          fontSize: "0.7rem",
                          fontWeight: 800,
                        }}
                      >
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: liturgyColor.dotColor,
                            display: "inline-block",
                          }}
                        />
                        Cor Litúrgica: {liturgyColor.label}
                      </span>
                    </div>

                    {!isConfirmedPresent && (
                      <div
                        style={{
                          marginTop: "8px",
                          padding: "8px 11px",
                          borderRadius: "10px",
                          background: "#FAF6EE",
                          border: "1px dashed #D6C3A5",
                          color: "#4A3222",
                          fontSize: "0.75rem",
                          lineHeight: 1.4,
                          fontWeight: 600,
                        }}
                      >
                        <strong style={{ color: "#785A3C" }}>
                          🕯️ Dica{nextMass.published ? ` (${nextRole})` : ""}:
                        </strong>{" "}
                        {sacristyTip}
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => setCalendarModalMass({ mass: nextMass, roleLabel: nextRole })}
                      style={{
                        flex: 1,
                        minWidth: "120px",
                        padding: "7px 10px",
                        borderRadius: "8px",
                        border: `1px solid ${theme.colors.border}`,
                        background: "#ffffff",
                        color: theme.colors.primary,
                        fontSize: "0.76rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "5px",
                      }}
                    >
                      <CalendarPlus size={14} /> Agenda
                    </button>
                    {!onlyMyMasses && (
                      <button
                        type="button"
                        onClick={() => setOnlyMyMasses(true)}
                        style={{
                          flex: 1,
                          minWidth: "120px",
                          padding: "7px 10px",
                          borderRadius: "8px",
                          border: "none",
                          background: theme.colors.primaryFill,
                          color: "#ffffff",
                          fontSize: "0.76rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "5px",
                        }}
                      >
                        <Filter size={14} /> Minhas Escalas
                      </button>
                    )}
                  </div>

                  {renderTeamPhotoSection(nextMass, true, false)}
                </div>
              );
            })()}

            {/* NAVEGADOR DE MESES */}
            <div className="month-navigator">
              <button className="nav-btn" onClick={handlePrevMonth}>
                <ChevronLeft size={18} />
              </button>

              <div className="current-month-label">
                {currentMonthName}
                <span className="current-year-label">{currentYear}</span>
              </div>

              <button className="nav-btn" onClick={handleNextMonth}>
                <ChevronRight size={18} />
              </button>
            </div>

            {/* RESUMO DA COTA DO MÊS E DA SEMANA NO TOPO */}
            {scaleRules.limitsEnabled && (
              <div
                className="no-print"
                style={{
                  maxWidth: "460px",
                  margin: "0 auto 10px auto",
                  padding: "0 16px",
                  boxSizing: "border-box",
                  width: "100%",
                }}
              >
                <div
                  style={{
                    background: "#FFFFFF",
                    border: `1px solid ${theme.colors.border}`,
                    borderRadius: "14px",
                    padding: "10px 13px",
                    boxShadow: "0 2px 8px rgba(44, 26, 16, 0.04)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    {/* Cota Semanal */}
                    <div
                      style={{
                        background: "#FAF8F5",
                        border: `1px solid ${theme.colors.borderLight}`,
                        borderRadius: "10px",
                        padding: "7px 10px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.71rem" }}>
                        <span style={{ color: "#785A3C", fontWeight: 700 }}>Esta semana</span>
                        <strong
                          style={{
                            color: quotaSummary.weekUsed >= scaleRules.weeklyLimit ? "#B45309" : theme.colors.primary,
                            fontSize: "0.78rem",
                          }}
                        >
                          {quotaSummary.weekUsed}/{scaleRules.weeklyLimit}
                        </strong>
                      </div>
                      <div
                        style={{
                          width: "100%",
                          height: "5px",
                          background: "#EAE3D5",
                          borderRadius: "999px",
                          overflow: "hidden",
                          marginTop: "5px",
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, Math.round((quotaSummary.weekUsed / Math.max(1, scaleRules.weeklyLimit)) * 100))}%`,
                            height: "100%",
                            borderRadius: "999px",
                            background:
                              quotaSummary.weekUsed >= scaleRules.weeklyLimit
                                ? "linear-gradient(90deg, #B8925A 0%, #D97706 100%)"
                                : "linear-gradient(90deg, #4A3222 0%, #785A3C 100%)",
                            transition: "width 0.3s ease",
                          }}
                        />
                      </div>
                    </div>

                    {/* Cota Mensal */}
                    <div
                      style={{
                        background: "#FAF8F5",
                        border: `1px solid ${theme.colors.borderLight}`,
                        borderRadius: "10px",
                        padding: "7px 10px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.71rem" }}>
                        <span style={{ color: "#785A3C", fontWeight: 700, textTransform: "capitalize" }}>
                          {currentMonthName}
                        </span>
                        <strong
                          style={{
                            color: quotaSummary.monthUsed >= scaleRules.monthlyLimit ? "#B45309" : theme.colors.primary,
                            fontSize: "0.78rem",
                          }}
                        >
                          {quotaSummary.monthUsed}/{scaleRules.monthlyLimit}
                        </strong>
                      </div>
                      <div
                        style={{
                          width: "100%",
                          height: "5px",
                          background: "#EAE3D5",
                          borderRadius: "999px",
                          overflow: "hidden",
                          marginTop: "5px",
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, Math.round((quotaSummary.monthUsed / Math.max(1, scaleRules.monthlyLimit)) * 100))}%`,
                            height: "100%",
                            borderRadius: "999px",
                            background:
                              quotaSummary.monthUsed >= scaleRules.monthlyLimit
                                ? "linear-gradient(90deg, #B8925A 0%, #D97706 100%)"
                                : "linear-gradient(90deg, #4A3222 0%, #785A3C 100%)",
                            transition: "width 0.3s ease",
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: "0.68rem", color: "#8C7360", textAlign: "center", fontWeight: 600 }}>
                    {quotaSummary.activeWeekExempt
                      ? `✨ ${quotaSummary.activeWeekExempt}: limites liberados!`
                      : `⏰ Sua abertura: ${myEffectiveReleaseDayShortLabel} às ${myEffectiveReleaseTime} • 🔓 Repescagem livre ${scaleRules.lastMinuteUnlockHours}h antes`}
                  </div>
                </div>
              </div>
            )}

            {/* BARRA DE FILTRO RÁPIDO: TODAS X MINHAS ESCALAS */}
            <div
              className="no-print"
              style={{
                display: "flex",
                gap: "8px",
                padding: "0 16px 10px 16px",
                justifyContent: "center",
              }}
            >
              <button
                onClick={() => setOnlyMyMasses(false)}
                style={{
                  flex: 1,
                  maxWidth: "220px",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: `1px solid ${!onlyMyMasses ? theme.colors.secondary : theme.colors.border}`,
                  background: !onlyMyMasses ? theme.colors.primaryFill : theme.colors.surface,
                  color: !onlyMyMasses ? "#FDFBF7" : theme.colors.textSecondary,
                  fontWeight: "bold",
                  fontSize: "0.78rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <Calendar size={14} /> Todas do Mês ({monthMasses.length})
              </button>
              <button
                onClick={() => setOnlyMyMasses(true)}
                style={{
                  flex: 1,
                  maxWidth: "220px",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: `1px solid ${onlyMyMasses ? theme.colors.secondary : theme.colors.border}`,
                  background: onlyMyMasses ? theme.colors.primaryFill : theme.colors.surface,
                  color: onlyMyMasses ? "#FDFBF7" : theme.colors.textSecondary,
                  fontWeight: "bold",
                  fontSize: "0.78rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <Filter size={14} /> Minhas Escalas ({myMonthMassesCount})
              </button>
            </div>

            {/* BANNER DE SUBSTITUIÇÕES ABERTAS */}
            {swapRequests.length > 0 && (
              <div className="no-print" style={{ margin: "10px 15px", borderRadius: "12px", overflow: "hidden", border: `1px solid ${theme.colors.warning}`, background: theme.colors.warningLight }}>
                <div style={{ background: theme.colors.warning, color: "white", padding: "10px 15px", fontWeight: "bold", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "8px" }}>
                  🔄 Substituições em Aberto ({swapRequests.length})
                </div>
                {swapRequests.map((sr) => {
                  const massDate = new Date(sr.signup.mass.date).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
                  const massDateBrKey = new Date(sr.signup.mass.date).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
                  const isMyRequest = sr.requesterId === user.id;
                  const blockedSwapBySuspension = !isMyRequest && isSuspendedForDate(massDateBrKey);
                  return (
                    <div key={sr.id} style={{ padding: "12px 15px", borderBottom: `1px solid ${theme.colors.warningBorder}`, display: "flex", flexDirection: "column", gap: "6px" }}>
                      <div style={{ fontSize: "0.9rem", color: theme.colors.textMain }}>
                        <strong>{formatServoName(sr.signup.user.name, sr.signup.user?.id || sr.requesterId)}</strong> não pode atender a <strong>{sr.signup.mass.name || massDate}</strong>
                      </div>
                      <div style={{ fontSize: "0.8rem", color: theme.colors.textSecondary }}>{massDate} · Função: {formatRole(sr.signup.role)}</div>
                      {isMyRequest ? (
                        <button
                          onClick={() => handleCancelSwap(sr.id)}
                          disabled={swapLoading === sr.id}
                          style={{ alignSelf: "flex-start", padding: "6px 14px", borderRadius: "20px", border: "none", background: theme.colors.dangerLight, color: theme.colors.dangerDark, fontWeight: "bold", cursor: "pointer", fontSize: "0.8rem" }}
                        >
                          {swapLoading === sr.id ? "..." : "Cancelar pedido"}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleAcceptSwap(sr.id)}
                          disabled={swapLoading === sr.id || blockedSwapBySuspension}
                          style={{
                            alignSelf: "flex-start",
                            padding: "6px 14px",
                            borderRadius: "20px",
                            border: "none",
                            background: blockedSwapBySuspension ? theme.colors.dangerLight : theme.colors.successLight,
                            color: blockedSwapBySuspension ? theme.colors.dangerDark : theme.colors.successDark,
                            fontWeight: "bold",
                            cursor: blockedSwapBySuspension ? "not-allowed" : "pointer",
                            fontSize: "0.8rem",
                          }}
                        >
                          {swapLoading === sr.id
                            ? "..."
                            : blockedSwapBySuspension
                              ? "🚫 Suspenso(a) de escalas"
                              : "✅ Aceitar e entrar no lugar"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* LISTA VAZIA */}
            {filteredMasses.length === 0 ? (
              <div style={{
                textAlign: "center", padding: "40px 20px", color: theme.colors.textMuted,
                border: `2px dashed ${theme.colors.border}`, borderRadius: "12px", margin: "10px 15px"
              }}>
                <Search size={32} style={{ opacity: 0.3, marginBottom: 10 }} />
                <p>Nenhuma escala encontrada para <strong>{currentMonthName}</strong>.</p>
                <p style={{ fontSize: "0.8rem" }}>Use as setas acima para navegar.</p>
              </div>
            ) : (
              /* --- LISTA AGRUPADA POR DIA (1 dia por vez no celular com scroll-snap) --- */
              <div>
                {isMobile && groupedMassesByDay.length > 1 && (
                  <div style={{ textAlign: "center", fontSize: "0.72rem", color: theme.colors.textLight, fontWeight: 700, marginBottom: "6px" }}>
                    ↔ Deslize para navegar entre os dias ({groupedMassesByDay.length} dias no mês)
                  </div>
                )}
                <div
                  ref={parentRef}
                  className="responsive-list-container no-scrollbar"
                  style={
                    isMobile
                      ? {
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "flex-start",
                        position: "relative",
                        gap: "12px",
                        overflowX: "auto",
                        overflowY: "hidden",
                        scrollSnapType: "x mandatory",
                        WebkitOverflowScrolling: "touch",
                        padding: "6px 18px 18px 18px",
                        boxSizing: "border-box",
                        width: "100%",
                        height: "auto",
                      }
                      : {
                        display: "flex",
                        flexDirection: "column",
                        gap: "18px",
                        padding: "0 30px 40px 30px",
                        maxWidth: "820px",
                        margin: "0 auto",
                        width: "100%",
                        height: "auto",
                        boxSizing: "border-box",
                      }
                  }
                >
                  {groupedMassesByDay.map((group, groupIdx) => {
                    const dayNum = group.dateObj.toLocaleDateString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      day: "2-digit",
                    });
                    const monthShort = group.dateObj
                      .toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "short" })
                      .replace(".", "")
                      .toUpperCase();
                    const weekdayLabel = group.dateObj.toLocaleDateString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      weekday: "long",
                    });
                    const hasSolemnity = group.masses.some((m) => m.isSolemnity);
                    const exemptReason = group.masses.find((m) => m.limitExemptReason)?.limitExemptReason || null;
                    const groupTitle = group.masses.find((m) => m.name)?.name || weekdayLabel;
                    const myConfirmedInDay = group.masses.some((m) =>
                      m.signups?.some((s) => s.userId === user.id && (s as any).status !== "RESERVA")
                    );

                    return (
                      <div
                        key={group.dateKey}
                        ref={(el) => {
                          dayCardRefs.current[group.dateKey] = el;
                        }}
                        style={{
                          flex: isMobile ? "0 0 calc(100vw - 36px)" : "0 0 auto",
                          width: isMobile ? "calc(100vw - 36px)" : "100%",
                          scrollSnapAlign: isMobile ? "center" : undefined,
                          scrollSnapStop: isMobile ? "always" : undefined,
                          scrollMarginTop: "24px",
                          background: theme.colors.surface,
                          borderRadius: "18px",
                          border: hasSolemnity
                            ? `1.5px solid ${theme.colors.solemnityBorder}`
                            : myConfirmedInDay
                              ? `1.5px solid ${theme.colors.secondary}`
                              : `1px solid ${theme.colors.border}`,
                          boxShadow: `0 6px 20px ${theme.colors.shadowBase}`,
                          overflow: "hidden",
                          display: "flex",
                          flexDirection: "column",
                          boxSizing: "border-box",
                        }}
                      >
                        {/* CABEÇALHO UNIFICADO DO DIA */}
                        <div
                          style={{
                            background: hasSolemnity
                              ? theme.colors.solemnityHeaderGradient
                              : theme.colors.dayHeaderGradient,
                            color: "#FDFBF7",
                            padding: "14px 16px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                background: "rgba(255,255,255,0.14)",
                                border: "1px solid rgba(230, 199, 134, 0.55)",
                                borderRadius: "12px",
                                padding: "7px 12px",
                                minWidth: "54px",
                                textAlign: "center",
                                lineHeight: 1.05,
                                flexShrink: 0,
                              }}
                            >
                              <div style={{ fontSize: "1.4rem", fontWeight: 900, color: "#E6C786" }}>{dayNum}</div>
                              <div style={{ fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.06em", marginTop: "2px" }}>
                                {monthShort}
                              </div>
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 800, fontSize: "0.98rem", lineHeight: 1.25, wordBreak: "break-word" }}>
                                {groupTitle}
                              </div>
                              <div
                                style={{
                                  fontSize: "0.75rem",
                                  color: "rgba(253, 248, 240, 0.88)",
                                  textTransform: "capitalize",
                                  marginTop: "3px",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  flexWrap: "wrap",
                                }}
                              >
                                <span>
                                  {weekdayLabel} • {group.masses.length} {group.masses.length === 1 ? "horário" : "horários"}
                                </span>
                                {exemptReason && (
                                  <span
                                    style={{
                                      background: "rgba(254, 243, 199, 0.22)",
                                      border: "1px solid rgba(253, 230, 138, 0.5)",
                                      color: "#FDE68A",
                                      padding: "1px 7px",
                                      borderRadius: "999px",
                                      fontSize: "0.66rem",
                                      fontWeight: 800,
                                      textTransform: "none",
                                    }}
                                  >
                                    ✨ Sem limite de escalas
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {isMobile && (
                            <span
                              style={{
                                fontSize: "0.68rem",
                                fontWeight: 800,
                                color: "#FDFBF7",
                                background: "rgba(0,0,0,0.22)",
                                border: "1px solid rgba(255,255,255,0.14)",
                                padding: "3px 9px",
                                borderRadius: "999px",
                                flexShrink: 0,
                              }}
                            >
                              {groupIdx + 1}/{groupedMassesByDay.length}
                            </span>
                          )}
                        </div>

                        {/* HORÁRIOS DESTE DIA */}
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          {group.masses.map((mass, mIdx) => {
                            const totalConfirmados = mass.signups
                              ? mass.signups.filter((s: any) => s.status !== "RESERVA").length
                              : 0;
                            const vagasRestantes = Math.max(0, mass.maxServers - totalConfirmados);
                            const fillPct = mass.maxServers > 0
                              ? Math.min(100, Math.round((totalConfirmados / mass.maxServers) * 100))
                              : 100;
                            const meuSignup = mass.signups.find((s) => s.userId === user.id);
                            const jaEstouInscrita = !!meuSignup;
                            const souReserva = (meuSignup as any)?.status === "RESERVA";
                            const minhaFuncao = formatRole(meuSignup?.role, user.name, user.id);

                            const estaAberto = mass.open;
                            const prazoEncerrado = checkStatus(mass.date, mass.deadline);
                            const lotado = totalConfirmados >= mass.maxServers;
                            const botaoDesabilitado = prazoEncerrado || !estaAberto;
                            const isInativa = prazoEncerrado;

                            const myGender = getUserGender(user.id, user.name);
                            const confirmedMalesCount = mass.signups
                              ? mass.signups.filter(
                                  (s: any) =>
                                    s.status !== "RESERVA" &&
                                    getUserGender(s.userId, s.user?.name) === "M"
                                ).length
                              : 0;
                            const hoursUntilMass =
                              (new Date(mass.date).getTime() - Date.now()) / (1000 * 60 * 60);
                            const unlockWindowHours =
                              scaleRules.lastMinuteUnlockHours > 0 ? scaleRules.lastMinuteUnlockHours : 24;

                            // Reserva a última vaga de Solenidades (3+ vagas) para um Servo (M - Turiferário) até 24h antes
                            const isTuriferarioSlotReservedForMale =
                              Boolean(mass.isSolemnity) &&
                              mass.maxServers >= 3 &&
                              confirmedMalesCount === 0 &&
                              !lotado &&
                              totalConfirmados >= mass.maxServers - 1 &&
                              hoursUntilMass > unlockWindowHours;

                            const isBlockedByTuriferarioSlot =
                              !jaEstouInscrita &&
                              estaAberto &&
                              !prazoEncerrado &&
                              isTuriferarioSlotReservedForMale &&
                              myGender !== "M";

                            const isFirstMaleForSolemnity =
                              Boolean(mass.isSolemnity) &&
                              mass.maxServers >= 3 &&
                              confirmedMalesCount === 0 &&
                              myGender === "M" &&
                              vagasRestantes > 0;

                            // Cota máxima de veteranas por escala (2 nas de 3+ vagas; 1 nas comunidades de 2 vagas) até 24h antes
                            const cutoffForTier =
                              scaleRules.veteranCutoffDate && /^\d{4}-\d{2}-\d{2}$/.test(scaleRules.veteranCutoffDate)
                                ? scaleRules.veteranCutoffDate
                                : "2026-11-29";
                            const veteranCap =
                              mass.maxServers <= 2
                                ? (scaleRules.maxVeteransPerTwoServerMass ?? 1)
                                : (scaleRules.maxVeteransPerMass ?? 2);
                            const confirmedVeteransCount = mass.signups
                              ? mass.signups.filter((s: any) => {
                                  if (s.status === "RESERVA") return false;
                                  const sInv = globalInvestitureDates[s.userId];
                                  const sIsNew = Boolean(
                                    sInv && /^\d{4}-\d{2}-\d{2}$/.test(sInv) && sInv >= cutoffForTier
                                  );
                                  return !sIsNew;
                                }).length
                              : 0;
                            const isVeteranCapActive =
                              Boolean(scaleRules.staggeredReleaseEnabled) &&
                              scaleRules.veteranLimitPerMassEnabled !== false;
                            const veteranCapUnlockMs = computeVeteranCapUnlockMs(mass, scaleRules);
                            const isPastVeteranCapWindow =
                              Date.now() >= veteranCapUnlockMs || hoursUntilMass <= unlockWindowHours;
                            const isBlockedByVeteranCap =
                              !jaEstouInscrita &&
                              estaAberto &&
                              !prazoEncerrado &&
                              !lotado &&
                              isVeteranCapActive &&
                              !isMyTierNewServo &&
                              !isFirstMaleForSolemnity &&
                              !isPastVeteranCapWindow &&
                              confirmedVeteransCount >= veteranCap;

                            const myUnavForDay = findUnavailabilityForDate(myUnavailabilities, group.dateKey);
                            const isBlockedByUnav = !jaEstouInscrita && Boolean(myUnavForDay);
                            const isBlockedBySuspension = !jaEstouInscrita && isSuspendedForDate(group.dateKey);
                            const limitBlockLabel = !jaEstouInscrita && estaAberto && !prazoEncerrado
                              ? getMassLimitBlockLabel(mass, vagasRestantes, isFirstMaleForSolemnity)
                              : null;
                            const isBlockedByFullNoReserve =
                              !jaEstouInscrita && lotado && !scaleRules.reserveEnabled;
                            const botaoDesabilitadoFinal =
                              botaoDesabilitado ||
                              isBlockedByUnav ||
                              isBlockedBySuspension ||
                              isBlockedByTuriferarioSlot ||
                              isBlockedByVeteranCap ||
                              Boolean(limitBlockLabel) ||
                              isBlockedByFullNoReserve;

                            let btnClass = "btn-servir";
                            let btnText: React.ReactNode = (
                              <>
                                <Check size={16} strokeWidth={2.5} /> QUERO SERVIR
                              </>
                            );

                            if (jaEstouInscrita) {
                              if (botaoDesabilitado) {
                                btnClass = "btn-disabled";
                                btnText = "INSCRIÇÕES ENCERRADAS";
                              } else {
                                btnClass = "btn-desistir";
                                btnText = souReserva ? "SAIR DA FILA DE ESPERA" : "DESISTIR DA ESCALA";
                              }
                            } else if (isBlockedBySuspension && mySuspension) {
                              const shortUntil = new Date(mySuspension.until + "T12:00:00").toLocaleDateString("pt-BR");
                              btnClass = "btn-disabled";
                              btnText = `🚫 SUSPENSO ATÉ ${shortUntil}`;
                            } else if (isBlockedByUnav) {
                              btnClass = "btn-disabled";
                              btnText = `AUSENTE: ${myUnavForDay?.reason || "Indisponível"}`;
                            } else if (!estaAberto) {
                              btnClass = "btn-disabled";
                              btnText = formatScheduledOpenLabel(mass.scheduledOpenAt);
                            } else if (prazoEncerrado) {
                              btnClass = "btn-disabled";
                              btnText = "ENCERRADO";
                            } else if (isBlockedByTuriferarioSlot) {
                              btnClass = "btn-disabled";
                              btnText = "🔥 VAGA RESERVADA P/ TURIFERÁRIO";
                            } else if (isBlockedByVeteranCap) {
                              btnClass = "btn-disabled";
                              btnText = `⛪ VAGAS RESERVADAS P/ NOVOS (${confirmedVeteransCount}/${veteranCap} VETERANAS)`;
                            } else if (lotado && !scaleRules.reserveEnabled) {
                              btnClass = "btn-disabled";
                              btnText = "VAGAS ESGOTADAS";
                            } else if (limitBlockLabel) {
                              btnClass = "btn-disabled";
                              btnText = limitBlockLabel;
                            } else if (lotado) {
                              btnClass = "btn-reserva";
                              btnText = (
                                <>
                                  <Hourglass size={16} /> ENTRAR NA FILA DE ESPERA
                                </>
                              );
                            }

                            const pts =
                              mass.points !== undefined && mass.points !== null
                                ? mass.points
                                : getMassPoints(mass.date, mass.local);
                            const timeLabel = new Date(mass.date).toLocaleTimeString("pt-BR", {
                              timeZone: "America/Sao_Paulo",
                              hour: "2-digit",
                              minute: "2-digit",
                            });

                            // Selo rápido de status no canto superior direito do horário
                            let statusPill: { label: string; bg: string; color: string; border: string } | null = null;
                            if (jaEstouInscrita && !souReserva) {
                              statusPill = {
                                label: "✓ Escalado(a)",
                                bg: theme.colors.successLight,
                                color: theme.colors.successDark,
                                border: theme.colors.successBorder,
                              };
                            } else if (jaEstouInscrita && souReserva) {
                              statusPill = {
                                label: "⏳ Na Reserva",
                                bg: theme.colors.warningLight,
                                color: theme.colors.warningDark,
                                border: theme.colors.warningBorder,
                              };
                            } else if (!estaAberto && !prazoEncerrado) {
                              statusPill = {
                                label: "🔒 Aguardando abertura",
                                bg: theme.colors.surfaceMuted,
                                color: theme.colors.textSecondary,
                                border: theme.colors.borderLight,
                              };
                            } else if (!prazoEncerrado && isTuriferarioSlotReservedForMale) {
                              statusPill = {
                                label: "🔥 1 vaga (Turiferário)",
                                bg: theme.colors.ruralLight,
                                color: theme.colors.ruralDark,
                                border: theme.colors.ruralBorder,
                              };
                            } else if (!prazoEncerrado && !lotado) {
                              statusPill = {
                                label: `${vagasRestantes} ${vagasRestantes === 1 ? "vaga livre" : "vagas livres"}`,
                                bg: theme.colors.successSoft,
                                color: theme.colors.successDark,
                                border: theme.colors.successBorder,
                              };
                            } else if (!prazoEncerrado && lotado) {
                              statusPill = {
                                label: "Vagas completas",
                                bg: theme.colors.warningSoft,
                                color: theme.colors.warningDark,
                                border: theme.colors.warningBorder,
                              };
                            }

                            return (
                              <div
                                key={mass.id}
                                style={{
                                  padding: "16px",
                                  borderTop: mIdx > 0 ? `1.5px solid ${theme.colors.borderLight}` : "none",
                                  background: jaEstouInscrita && !souReserva
                                    ? theme.colors.surfaceEnrolled
                                    : isInativa
                                      ? theme.colors.surfaceSubtle
                                      : theme.colors.surface,
                                  opacity: isInativa ? 0.86 : 1,
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "11px",
                                }}
                              >
                                {/* LINHA 1: HORÁRIO, LOCAL, PONTOS E STATUS */}
                                <div
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "flex-start",
                                    gap: "8px",
                                    flexWrap: "wrap",
                                  }}
                                >
                                  <div style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
                                    <span
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "5px",
                                        background: theme.colors.surfaceMuted,
                                        color: theme.colors.primary,
                                        border: `1px solid ${theme.colors.border}`,
                                        padding: "5px 11px",
                                        borderRadius: "10px",
                                        fontWeight: 900,
                                        fontSize: "0.96rem",
                                      }}
                                    >
                                      <Clock size={15} strokeWidth={2.5} /> {timeLabel}
                                    </span>

                                    {mass.local && (
                                      <span
                                        style={{
                                          fontSize: "0.76rem",
                                          fontWeight: 700,
                                          color: theme.colors.textSecondary,
                                          background: theme.colors.surfaceSubtle,
                                          border: `1px solid ${theme.colors.borderLight}`,
                                          padding: "4px 9px",
                                          borderRadius: "8px",
                                        }}
                                      >
                                        📍 {mass.local}
                                      </span>
                                    )}

                                    <span
                                      style={{
                                        fontSize: "0.7rem",
                                        fontWeight: 800,
                                        padding: "4px 8px",
                                        borderRadius: "8px",
                                        background: pts >= 3 ? theme.colors.ruralLight : pts >= 2 ? theme.colors.warningLight : theme.colors.surfaceSubtle,
                                        color: pts >= 3 ? theme.colors.ruralDark : pts >= 2 ? theme.colors.warningDark : theme.colors.textSecondary,
                                        border: `1px solid ${pts >= 3 ? theme.colors.ruralBorder : pts >= 2 ? theme.colors.warningBorder : theme.colors.borderLight}`,
                                      }}
                                    >
                                      +{pts} {pts === 1 ? "pt" : "pts"}
                                    </span>

                                    {mass.isSolemnity && (
                                      <span
                                        style={{
                                          fontSize: "0.68rem",
                                          fontWeight: 800,
                                          padding: "4px 8px",
                                          borderRadius: "8px",
                                          background: theme.colors.warningLight,
                                          color: theme.colors.warningDark,
                                          border: `1px solid ${theme.colors.warningBorder}`,
                                        }}
                                      >
                                        👑 Solenidade
                                      </span>
                                    )}
                                  </div>

                                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                                    {mass.deadline && !prazoEncerrado && estaAberto ? (
                                      <CountdownTimer deadline={mass.deadline} />
                                    ) : statusPill ? (
                                      <span
                                        style={{
                                          fontSize: "0.7rem",
                                          fontWeight: 800,
                                          padding: "4px 9px",
                                          borderRadius: "999px",
                                          background: statusPill.bg,
                                          color: statusPill.color,
                                          border: `1px solid ${statusPill.border}`,
                                          whiteSpace: "nowrap",
                                        }}
                                      >
                                        {statusPill.label}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                {/* DESTAQUE DA FUNÇÃO DO SERVO QUANDO A ESCALA ESTÁ PUBLICADA */}
                                {jaEstouInscrita && !souReserva && mass.published && (
                                  <div
                                    style={{
                                      background: "linear-gradient(135deg, #3A2518 0%, #5B3B26 100%)",
                                      border: "1.5px solid #C89E52",
                                      borderRadius: "10px",
                                      padding: "8px 12px",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      gap: "8px",
                                      flexWrap: "wrap",
                                      boxShadow: "0 3px 10px rgba(0, 0, 0, 0.18)",
                                    }}
                                  >
                                    <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#F3D99B" }}>
                                      ⭐ Sua função nesta missa:
                                    </span>
                                    <span
                                      style={{
                                        background: "#FDE68A",
                                        color: "#3B2314",
                                        padding: "2px 10px",
                                        borderRadius: "999px",
                                        fontSize: "0.77rem",
                                        fontWeight: 900,
                                        textTransform: "uppercase",
                                        letterSpacing: "0.04em",
                                      }}
                                    >
                                      {minhaFuncao}
                                    </span>
                                  </div>
                                )}

                                {/* LINHA 2: BARRA VISUAL DE VAGAS */}
                                <div
                                  style={{
                                    background: theme.colors.surfaceSubtle,
                                    border: `1px solid ${theme.colors.borderLight}`,
                                    borderRadius: "10px",
                                    padding: "8px 11px",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "6px",
                                  }}
                                >
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      fontSize: "0.78rem",
                                    }}
                                  >
                                    <span
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "5px",
                                        color: theme.colors.textMain,
                                        fontWeight: 700,
                                      }}
                                    >
                                      <User size={14} strokeWidth={2.5} color={theme.colors.primary} />
                                      <strong>{totalConfirmados}</strong> de <strong>{mass.maxServers}</strong> vagas preenchidas
                                    </span>
                                    <span
                                      style={{
                                        fontSize: "0.72rem",
                                        fontWeight: 800,
                                        color: lotado ? theme.colors.warningDark : theme.colors.successDark,
                                      }}
                                    >
                                      {lotado
                                        ? "Completa"
                                        : `Restam ${vagasRestantes}`}
                                    </span>
                                  </div>
                                  <div
                                    style={{
                                      width: "100%",
                                      height: "6px",
                                      borderRadius: "999px",
                                      background: theme.colors.progressTrack,
                                      overflow: "hidden",
                                    }}
                                  >
                                    <div
                                      style={{
                                        width: `${fillPct}%`,
                                        height: "100%",
                                        borderRadius: "999px",
                                        background: lotado
                                          ? "linear-gradient(90deg, #B8925A 0%, #D97706 100%)"
                                          : "linear-gradient(90deg, #64412B 0%, #B8925A 100%)",
                                        transition: "width 0.3s ease",
                                      }}
                                    />
                                  </div>
                                </div>

                                {/* BOTÃO PRINCIPAL DE AÇÃO */}
                                <button
                                  className={btnClass}
                                  onClick={() => onToggleSignup(mass.id)}
                                  disabled={botaoDesabilitadoFinal}
                                  style={
                                    mass.isSolemnity && btnClass === "btn-servir"
                                      ? {
                                          background: theme.colors.solemnityHeaderGradient,
                                          color: "#FFFFFF",
                                          boxShadow: "0 4px 12px rgba(217, 119, 6, 0.32)",
                                          border: `1px solid ${theme.colors.solemnityBorder}`,
                                        }
                                      : isBlockedByUnav || isBlockedBySuspension || isBlockedByVeteranCap || Boolean(limitBlockLabel)
                                        ? { whiteSpace: "normal", lineHeight: 1.25 }
                                        : undefined
                                  }
                                >
                                  {btnText}
                                </button>

                                {(limitBlockLabel || isBlockedByVeteranCap) && vagasRestantes > 0 && (
                                  <div style={{ fontSize: "0.7rem", color: theme.colors.textLight, textAlign: "center", marginTop: "-4px" }}>
                                    💡 {isBlockedByVeteranCap
                                      ? "Vagas reservadas para os novos servos até 00h de terça para quarta — depois abre para todos caso sobre vaga!"
                                      : scaleRules.lastMinuteUnlockHours > 0
                                        ? `Se ainda sobrar vaga faltando ${scaleRules.lastMinuteUnlockHours}h para a missa, a inscrição libera automaticamente.`
                                        : ""}
                                  </div>
                                )}

                                {jaEstouInscrita && !souReserva && meuSignup?.present && (
                                  <div
                                    style={{
                                      padding: "8px 10px",
                                      borderRadius: "10px",
                                      background: theme.colors.successLight,
                                      border: `1px solid ${theme.colors.successBorder}`,
                                      color: theme.colors.successDark,
                                      fontWeight: 800,
                                      fontSize: "0.8rem",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      gap: "6px",
                                    }}
                                  >
                                    <CheckCircle2 size={15} /> Presença Confirmada no Altar
                                  </div>
                                )}

                                {renderTeamPhotoSection(mass, jaEstouInscrita, souReserva)}

                                {jaEstouInscrita && !souReserva && !prazoEncerrado && (() => {
                                  const mySignup = mass.signups.find((s) => s.userId === user.id);
                                  const hasOpenRequest = swapRequests.some((sr) => sr.signupId === mySignup?.id);
                                  return (
                                    <div style={{ display: "flex", gap: "8px" }}>
                                      <button
                                        type="button"
                                        onClick={() => setCalendarModalMass({ mass, roleLabel: minhaFuncao })}
                                        style={{
                                          flex: 1,
                                          padding: "9px 8px",
                                          borderRadius: "10px",
                                          border: `1px solid ${theme.colors.border}`,
                                          background: theme.colors.surfaceSubtle,
                                          color: theme.colors.primary,
                                          fontWeight: 800,
                                          cursor: "pointer",
                                          fontSize: "0.76rem",
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          gap: "5px",
                                        }}
                                        title="Salvar na agenda do celular com alarme"
                                      >
                                        <CalendarPlus size={14} /> Salvar na Agenda
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => mySignup && handleRequestSwap(mySignup.id)}
                                        disabled={hasOpenRequest || swapLoading === mySignup?.id}
                                        style={{
                                          flex: 1.25,
                                          padding: "9px 8px",
                                          borderRadius: "10px",
                                          border: `1px dashed ${theme.colors.warning}`,
                                          background: hasOpenRequest ? theme.colors.warningLight : theme.colors.surfaceWarm,
                                          color: hasOpenRequest ? theme.colors.warningDark : theme.colors.warning,
                                          fontWeight: 800,
                                          cursor: hasOpenRequest ? "default" : "pointer",
                                          fontSize: "0.76rem",
                                        }}
                                      >
                                        {hasOpenRequest ? "⏳ Aguardando colega..." : "↔ Pedir Substituição"}
                                      </button>
                                    </div>
                                  );
                                })()}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <Suspense
            fallback={
              <div style={{ textAlign: "center", padding: "40px 20px", color: theme.colors.textSecondary }}>
                Carregando...
              </div>
            }
          >
            {activeTab === "oracoes" ? (
              <Prayers />
            ) : (
              <OfficialDocument
                masses={masses.filter((m) => m.published)}
                currentUserId={user.id}
              />
            )}
          </Suspense>
        )}
      </div>

      <footer className="app-footer no-print" style={{ width: "100%", boxSizing: "border-box" }}>
        <p>
          Desenvolvido por <a href="https://fescarvpage.vercel.app/" target="_blank" rel="noopener noreferrer" style={{ color: theme.colors.danger, textDecoration: "none", fontWeight: "bold" }}>Fernando Carvalho</a>
        </p>
        <p style={{ marginTop: "5px", opacity: 0.7 }}>
          &copy; {new Date().getFullYear()} Santuário Diocesano Nossa Senhora da Natividade - v17.0 (30/11/2026)
        </p>
      </footer>
      <ToastContainer toasts={toasts} onRemove={remove} />

      {confirmState && (
          <ConfirmModal
            message={confirmState.message}
            onConfirm={confirmState.onConfirm}
            onCancel={() => setConfirmState(null)}
          />
        )}

        {/* INPUTS PERSISTENTES DE FOTO (NÃO DESMONTAM AO FECHAR O MODAL — EVITA REVOGAÇÃO DE ARQUIVO NO ANDROID/iOS) */}
        <input
          id="servas-team-camera-input"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            const mId = photoTargetMassIdRef.current || photoSourcePickerMass?.id;
            setPhotoSourcePickerMass(null);
            if (mId) handleUploadTeamPhoto(mId, e);
          }}
          style={{ display: "none" }}
        />
        <input
          id="servas-team-gallery-input"
          type="file"
          accept="image/*,.heic,.heif"
          onChange={(e) => {
            const mId = photoTargetMassIdRef.current || photoSourcePickerMass?.id;
            setPhotoSourcePickerMass(null);
            if (mId) handleUploadTeamPhoto(mId, e);
          }}
          style={{ display: "none" }}
        />

        {/* MODAL: ESCOLHER CÂMERA OU GALERIA PARA ENVIAR A FOTO */}
        {photoSourcePickerMass && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.65)",
              zIndex: 10020,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
              backdropFilter: "blur(3px)",
            }}
            onClick={() => setPhotoSourcePickerMass(null)}
          >
            <div
              style={{
                background: "#FAF8F5",
                width: "100%",
                maxWidth: "360px",
                borderRadius: "16px",
                border: `1px solid ${theme.colors.border}`,
                boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
                overflow: "hidden",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  background: theme.colors.primaryGradient,
                  color: "#fff",
                  padding: "14px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div style={{ fontWeight: 800, fontSize: "0.95rem", display: "flex", alignItems: "center", gap: "7px" }}>
                  <Camera size={18} />
                  <span>Enviar Foto da Equipe</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPhotoSourcePickerMass(null)}
                  style={{
                    background: "rgba(255,255,255,0.22)",
                    border: "none",
                    borderRadius: "50%",
                    width: 28,
                    height: 28,
                    color: "#fff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={15} />
                </button>
              </div>

              <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ fontSize: "0.82rem", color: "#5A4332", fontWeight: 600, textAlign: "center", marginBottom: "2px" }}>
                  Como você deseja enviar a foto desta missa?
                </div>

                <label
                  htmlFor="servas-team-camera-input"
                  onClick={() => {
                    photoTargetMassIdRef.current = photoSourcePickerMass.id;
                  }}
                  style={{
                    padding: "13px 14px",
                    borderRadius: "10px",
                    background: "linear-gradient(135deg, #166534 0%, #15803D 100%)",
                    color: "#FFFFFF",
                    fontWeight: 800,
                    fontSize: "0.88rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    boxShadow: "0 4px 12px rgba(22, 101, 52, 0.25)",
                    margin: 0,
                  }}
                >
                  <span>📷 Abrir Câmera (Tirar Foto Agora)</span>
                </label>

                <label
                  htmlFor="servas-team-gallery-input"
                  onClick={() => {
                    photoTargetMassIdRef.current = photoSourcePickerMass.id;
                  }}
                  style={{
                    padding: "13px 14px",
                    borderRadius: "10px",
                    background: "#FFFFFF",
                    border: `1.5px solid ${theme.colors.primary}`,
                    color: theme.colors.primary,
                    fontWeight: 800,
                    fontSize: "0.88rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    margin: 0,
                  }}
                >
                  <span>🖼️ Escolher Foto da Galeria</span>
                </label>

                <button
                  type="button"
                  onClick={() => setPhotoSourcePickerMass(null)}
                  style={{
                    marginTop: "2px",
                    padding: "9px",
                    borderRadius: "8px",
                    border: "none",
                    background: "#EFECE6",
                    color: "#5A4332",
                    fontWeight: 700,
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE VISUALIZAÇÃO DA FOTO DA EQUIPE */}
        {viewingPhotoMass && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.75)",
              zIndex: 9999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
              backdropFilter: "blur(3px)",
            }}
            onClick={() => setViewingPhotoMass(null)}
          >
            <div
              style={{
                background: "#FAF8F5",
                width: "100%",
                maxWidth: "460px",
                maxHeight: "88vh",
                borderRadius: "16px",
                overflowY: "auto",
                border: `1px solid ${theme.colors.border}`,
                boxShadow: "0 20px 50px rgba(0,0,0,0.4)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  background: theme.colors.primaryGradient,
                  color: "#fff",
                  padding: "14px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: "0.96rem", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Camera size={17} />
                    <span>Foto da Equipe na Missa</span>
                  </div>
                  <div style={{ fontSize: "0.74rem", opacity: 0.9 }}>
                    {new Date(viewingPhotoMass.mass.date).toLocaleDateString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {viewingPhotoMass.mass.local ? ` • ${viewingPhotoMass.mass.local}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingPhotoMass(null)}
                  style={{
                    background: "rgba(255,255,255,0.22)",
                    border: "none",
                    borderRadius: "50%",
                    width: 30,
                    height: 30,
                    color: "#fff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ padding: "14px", textAlign: "center" }}>
                {viewingPhotoMass.loading ? (
                  <div style={{ padding: "40px 10px", color: theme.colors.textSecondary }}>
                    <Loader2 size={28} className="animate-spin" style={{ margin: "0 auto 10px" }} />
                    <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>Carregando foto da equipe...</div>
                  </div>
                ) : viewingPhotoMass.photo ? (
                  <div>
                    <img
                      src={viewingPhotoMass.photo.imageDataUrl}
                      alt="Foto da Equipe"
                      style={{
                        width: "100%",
                        maxHeight: "62vh",
                        objectFit: "contain",
                        borderRadius: "12px",
                        border: `1px solid ${theme.colors.border}`,
                        background: "#111",
                      }}
                    />
                    <div style={{ marginTop: "10px", fontSize: "0.78rem", color: "#5A4332", fontWeight: 600 }}>
                      Enviada por{" "}
                      <strong>
                        {viewingPhotoMass.photo.uploadedByName.endsWith("(salva offline)")
                          ? viewingPhotoMass.photo.uploadedByName
                          : formatServoName(viewingPhotoMass.photo.uploadedByName, viewingPhotoMass.photo.uploadedById)}
                      </strong>{" "}
                      em{" "}
                      {new Date(viewingPhotoMass.photo.uploadedAt).toLocaleString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                    <div style={{ marginTop: "4px", fontSize: "0.7rem", color: "#8C7360" }}>
                      As fotos são eliminadas automaticamente após 7 dias.
                    </div>
                    {(viewingPhotoMass.photo.uploadedById === user.id || user.role === "ADMIN") && (
                      <div style={{ marginTop: "12px", display: "flex", justifyContent: "center" }}>
                        <button
                          type="button"
                          onClick={() =>
                            downloadMassPhotoFile(
                              viewingPhotoMass.photo!.imageDataUrl,
                              viewingPhotoMass.mass.date
                            )
                          }
                          style={{
                            padding: "8px 16px",
                            borderRadius: "8px",
                            border: "none",
                            background: theme.colors.primaryFill,
                            color: "#FFFFFF",
                            fontSize: "0.82rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            boxShadow: "0 2px 8px rgba(74, 50, 34, 0.2)",
                          }}
                        >
                          <Download size={15} />
                          <span>Baixar Foto</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}

        {/* BARRA INFERIOR FIXA NO CELULAR */}
        {isMobile && (
          <nav
            className="no-print"
            style={{
              position: "fixed",
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: 900,
              background: theme.colors.surfaceBar,
              backdropFilter: "blur(10px)",
              borderTop: `1px solid ${theme.colors.border}`,
              boxShadow: `0 -4px 16px ${theme.colors.shadowBase}`,
              display: "flex",
              justifyContent: "space-around",
              alignItems: "center",
              padding: "6px 4px",
              paddingBottom: "calc(6px + env(safe-area-inset-bottom, 0px))",
            }}
          >
            {[
              { id: "inscricoes" as const, label: "Inscrições", icon: <Calendar size={19} /> },
              { id: "documento" as const, label: "Escala", icon: <FileText size={19} /> },
              { id: "oracoes" as const, label: "Orações", icon: <BookMarked size={19} /> },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "2px",
                    padding: "4px 2px",
                    border: "none",
                    background: "transparent",
                    color: isActive ? theme.colors.primary : theme.colors.textLight,
                    fontWeight: isActive ? 800 : 600,
                    fontSize: "0.68rem",
                    cursor: "pointer",
                    position: "relative",
                  }}
                >
                  {isActive && (
                    <span
                      style={{
                        position: "absolute",
                        top: "-6px",
                        width: "26px",
                        height: "3px",
                        borderRadius: "3px",
                        background: theme.colors.primary,
                      }}
                    />
                  )}
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
      );
}