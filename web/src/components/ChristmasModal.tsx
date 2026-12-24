import { useEffect } from "react";
import { X, Cross, Sparkles } from "lucide-react";
import { formatServoName } from "../utils/format.utils";

export const CHRISTMAS_START_ISO = "2026-12-24T22:00:00-03:00";
export const CHRISTMAS_END_ISO = "2026-12-26T23:59:59-03:00";
export const CHRISTMAS_STORAGE_PREFIX = "servas_christmas_2026_seen_";

export function isChristmasWindowActive(nowMs = Date.now()): boolean {
  const startMs = new Date(CHRISTMAS_START_ISO).getTime();
  const endMs = new Date(CHRISTMAS_END_ISO).getTime();
  return nowMs >= startMs && nowMs <= endMs;
}

export function hasSeenChristmasMessage(userId: string): boolean {
  try {
    return localStorage.getItem(`${CHRISTMAS_STORAGE_PREFIX}${userId}`) === "true";
  } catch {
    return false;
  }
}

export function markChristmasMessageSeen(userId: string): void {
  try {
    localStorage.setItem(`${CHRISTMAS_STORAGE_PREFIX}${userId}`, "true");
  } catch {
    // ignore storage errors
  }
}

interface ChristmasModalProps {
  userId: string;
  userName: string;
  onClose: () => void;
}

export function ChristmasModal({ userId, userName, onClose }: ChristmasModalProps) {
  const displayName = formatServoName(userName, userId) || "Servo(a)";

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="christmas-modal-title"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(14, 8, 4, 0.84)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        zIndex: 10050,
        animation: "christmasFadeIn 0.35s ease-out",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "440px",
          maxHeight: "92vh",
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          background:
            "radial-gradient(circle at 50% 10%, rgba(230, 199, 134, 0.22) 0%, rgba(230, 199, 134, 0) 52%), linear-gradient(165deg, #1E120A 0%, #311D11 45%, #462A19 78%, #1C1009 100%)",
          borderRadius: "24px",
          padding: "14px",
          border: "2px solid #D4AF72",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.65), 0 0 36px rgba(212, 175, 114, 0.18)",
          position: "relative",
          boxSizing: "border-box",
          color: "#FDFBF7",
          animation: "christmasPopIn 0.45s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        {/* Estrelas sutis de fundo */}
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "22px",
            left: "26px",
            color: "#F3D99B",
            fontSize: "0.75rem",
            opacity: 0.7,
            animation: "christmasTwinkle 2.6s ease-in-out infinite",
            pointerEvents: "none",
          }}
        >
          ✦
        </span>
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "44px",
            right: "54px",
            color: "#E6C786",
            fontSize: "0.6rem",
            opacity: 0.55,
            animation: "christmasTwinkle 3.2s ease-in-out 0.7s infinite",
            pointerEvents: "none",
          }}
        >
          ✧
        </span>
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "68px",
            left: "44px",
            color: "#FDE68A",
            fontSize: "0.5rem",
            opacity: 0.5,
            animation: "christmasTwinkle 2.9s ease-in-out 1.2s infinite",
            pointerEvents: "none",
          }}
        >
          ✦
        </span>

        {/* Moldura dourada interna */}
        <div
          style={{
            border: "1px solid rgba(230, 199, 134, 0.38)",
            borderRadius: "18px",
            padding: "24px 20px 22px",
            position: "relative",
            textAlign: "center",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar mensagem de Natal"
            title="Fechar"
            style={{
              position: "absolute",
              top: "12px",
              right: "12px",
              width: "32px",
              height: "32px",
              borderRadius: "50%",
              border: "1px solid rgba(230, 199, 134, 0.35)",
              background: "rgba(255, 255, 255, 0.08)",
              color: "#F3D99B",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={16} />
          </button>

          {/* Emblema Estrela de Belém + Cruz */}
          <div
            style={{
              width: "66px",
              height: "66px",
              margin: "0 auto 14px",
              borderRadius: "50%",
              background:
                "radial-gradient(circle at 35% 30%, #FDE68A 0%, #D4AF72 52%, #8C6530 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 0 28px rgba(243, 217, 155, 0.48), inset 0 1px 3px rgba(255,255,255,0.5)",
              position: "relative",
            }}
          >
            <Cross size={30} strokeWidth={2.3} color="#2C1A10" />
            <Sparkles
              size={16}
              color="#FFF9E6"
              style={{
                position: "absolute",
                top: "-4px",
                right: "-6px",
                filter: "drop-shadow(0 0 6px rgba(253, 230, 138, 0.9))",
              }}
            />
          </div>

          {/* Selo litúrgico */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "4px 12px",
              borderRadius: "999px",
              background: "rgba(230, 199, 134, 0.14)",
              border: "1px solid rgba(230, 199, 134, 0.42)",
              color: "#F3D99B",
              fontSize: "0.66rem",
              fontWeight: 800,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              marginBottom: "10px",
            }}
          >
            <span>✦ Solenidade do Natal do Senhor ✦</span>
          </div>

          {/* Título principal */}
          <h2
            id="christmas-modal-title"
            style={{
              margin: "0 0 6px",
              fontFamily: "'Cinzel', Georgia, serif",
              fontSize: "1.65rem",
              fontWeight: 800,
              lineHeight: 1.2,
              color: "#FFF8E7",
              textShadow: "0 2px 12px rgba(0, 0, 0, 0.4)",
            }}
          >
            Feliz e Santo Natal!
          </h2>

          <p
            style={{
              margin: "0 0 16px",
              fontSize: "0.92rem",
              fontWeight: 700,
              color: "#E6C786",
            }}
          >
            Que a paz de Cristo esteja com você, {displayName}
          </p>

          {/* Versículo bíblico em destaque */}
          <div
            style={{
              background: "linear-gradient(180deg, #FAF6EE 0%, #F3EAD8 100%)",
              color: "#3A2416",
              borderRadius: "14px",
              padding: "14px 16px",
              marginBottom: "16px",
              border: "1.5px solid #D4AF72",
              boxShadow: "0 8px 22px rgba(0, 0, 0, 0.24)",
            }}
          >
            <p
              style={{
                margin: "0 0 6px",
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontStyle: "italic",
                fontSize: "0.94rem",
                lineHeight: 1.5,
                color: "#2C1A10",
                fontWeight: 600,
              }}
            >
              “Porque hoje, na cidade de Davi, nasceu para vós um Salvador, que é o Cristo Senhor.”
            </p>
            <span
              style={{
                display: "block",
                fontSize: "0.73rem",
                fontWeight: 800,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "#8C6530",
              }}
            >
              — Evangelho segundo São Lucas 2, 11
            </span>
          </div>

          {/* Mensagem religiosa */}
          <div
            style={{
              textAlign: "left",
              fontSize: "0.87rem",
              lineHeight: 1.62,
              color: "#F4E9D8",
              display: "flex",
              flexDirection: "column",
              gap: "11px",
              marginBottom: "16px",
            }}
          >
            <p style={{ margin: 0 }}>
              Nesta <strong>Noite Santa</strong>, o Verbo se fez carne e habitou entre nós. Que o{" "}
              <strong style={{ color: "#FDE68A" }}>Menino Jesus</strong>, nascido na humildade da
              manjedoura de Belém, renasça em seu coração e derrame sobre o seu lar bênçãos de
              paz, fé, saúde e esperança.
            </p>
            <p style={{ margin: 0 }}>
              Louvamos a Deus pela sua vocação e por cada <em>sim</em> generoso diante do Altar ao
              longo deste ano. Que <strong>Nossa Senhora da Natividade</strong> e{" "}
              <strong>São José</strong> cubram você e toda a sua família com seu manto de amor e
              proteção.
            </p>
          </div>

          {/* Aclamação litúrgica */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "12px",
              background: "rgba(255, 248, 231, 0.07)",
              border: "1px dashed rgba(230, 199, 134, 0.4)",
              marginBottom: "18px",
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: "0.8rem",
                fontStyle: "italic",
                color: "#F3D99B",
                lineHeight: 1.45,
                fontWeight: 600,
              }}
            >
              “Glória a Deus nas alturas, e paz na terra aos homens por Ele amados!”
            </p>
          </div>

          {/* Botão de confirmação */}
          <button
            type="button"
            onClick={onClose}
            style={{
              width: "100%",
              padding: "13px 16px",
              borderRadius: "12px",
              border: "1.5px solid #F3D99B",
              background: "linear-gradient(135deg, #D4AF72 0%, #B8925A 55%, #8C6530 100%)",
              color: "#1F120A",
              fontWeight: 900,
              fontSize: "0.9rem",
              letterSpacing: "0.02em",
              cursor: "pointer",
              boxShadow: "0 8px 22px rgba(0, 0, 0, 0.35)",
              marginBottom: "14px",
            }}
          >
            Amém! Que o Menino Jesus nos abençoe ✦
          </button>

          {/* Assinatura do Santuário */}
          <div style={{ fontSize: "0.7rem", color: "#D9C3A3", lineHeight: 1.4 }}>
            <div style={{ fontWeight: 700, color: "#E6C786" }}>
              Grupo de Servos e Servas do Altar
            </div>
            <div>Santuário Diocesano Nossa Senhora da Natividade</div>
          </div>
        </div>

        <style>{`
          @keyframes christmasFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes christmasPopIn {
            0% { transform: scale(0.9) translateY(10px); opacity: 0; }
            100% { transform: scale(1) translateY(0); opacity: 1; }
          }
          @keyframes christmasTwinkle {
            0%, 100% { opacity: 0.35; transform: scale(0.92); }
            50% { opacity: 0.95; transform: scale(1.18); }
          }
        `}</style>
      </div>
    </div>
  );
}
