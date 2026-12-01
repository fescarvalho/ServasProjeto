import { useEffect, useMemo, useState } from "react";
import { X, Camera, Download, Trash2, Loader2, Calendar, MapPin, Users, Maximize2 } from "lucide-react";
import { Mass, MassPhotoData } from "../types/types";
import { deleteMassPhoto, downloadMassPhotoFile, getMassPhoto } from "../services/api/mass.service";
import { formatServoName, registerUsersFromMasses } from "../utils/format.utils";
import { theme } from "../theme/theme";

interface TeamPhotosModalProps {
  masses: Mass[];
  currentUserId: string;
  isAdmin?: boolean;
  onClose: () => void;
  onPhotoDeleted?: () => void;
}

export function TeamPhotosModal({
  masses,
  currentUserId,
  isAdmin = false,
  onClose,
  onPhotoDeleted,
}: TeamPhotosModalProps) {
  registerUsersFromMasses(masses);

  const massesWithPhotos = useMemo(() => {
    return masses
      .filter((m) => m.hasPhoto)
      .slice()
      .sort((a, b) => {
        const ta = a.photoUploadedAt ? new Date(a.photoUploadedAt).getTime() : new Date(a.date).getTime();
        const tb = b.photoUploadedAt ? new Date(b.photoUploadedAt).getTime() : new Date(b.date).getTime();
        return tb - ta;
      });
  }, [masses]);

  const [photosByMassId, setPhotosByMassId] = useState<Record<string, MassPhotoData | null>>({});
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [zoomedItem, setZoomedItem] = useState<{ mass: Mass; photo: MassPhotoData } | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadAllPhotos() {
      if (massesWithPhotos.length === 0) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const entries = await Promise.all(
          massesWithPhotos.map(async (m) => {
            try {
              const data = await getMassPhoto(m.id);
              return [m.id, data] as const;
            } catch {
              return [m.id, null] as const;
            }
          })
        );
        if (!cancelled) {
          const map: Record<string, MassPhotoData | null> = {};
          for (const [mId, data] of entries) {
            map[mId] = data;
          }
          setPhotosByMassId(map);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAllPhotos();
    return () => {
      cancelled = true;
    };
  }, [massesWithPhotos]);

  const handleDelete = async (massId: string) => {
    if (!isAdmin) return;
    if (!window.confirm("Deseja remover esta foto do mural?")) return;
    try {
      setDeletingId(massId);
      await deleteMassPhoto(massId);
      setPhotosByMassId((prev) => {
        const next = { ...prev };
        delete next[massId];
        return next;
      });
      if (zoomedItem?.mass.id === massId) {
        setZoomedItem(null);
      }
      onPhotoDeleted?.();
    } catch {
      alert("Erro ao remover a foto.");
    } finally {
      setDeletingId(null);
    }
  };

  const validCards = massesWithPhotos.filter((m) => photosByMassId[m.id] !== null);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.68)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 10025,
        padding: "12px",
        backdropFilter: "blur(3px)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#FAF8F5",
          width: "100%",
          maxWidth: "740px",
          maxHeight: "88vh",
          borderRadius: "18px",
          overflowY: "auto",
          overflowX: "hidden",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
          boxSizing: "border-box",
          boxShadow: "0 24px 60px rgba(0,0,0,0.38)",
          border: `1px solid ${theme.colors.border}`,
          animation: "muralModalIn 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* HEADER STICKY */}
        <div
          style={{
            position: "sticky",
            top: 0,
            zIndex: 20,
            background: theme.colors.primaryGradient,
            color: "#FFFFFF",
            padding: "14px 16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                background: "rgba(255,255,255,0.18)",
                padding: "8px",
                borderRadius: "10px",
                display: "flex",
              }}
            >
              <Camera size={20} color="#FFFFFF" />
            </div>
            <div>
              <div style={{ fontSize: "1.02rem", fontWeight: 800, color: "#FFFFFF", lineHeight: 1.2 }}>
                Mural de Fotos da Equipe
              </div>
              <span style={{ fontSize: "0.74rem", color: "rgba(255,255,255,0.88)" }}>
                Registros das celebrações dos últimos 7 dias
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.2)",
              border: "none",
              borderRadius: "50%",
              width: 30,
              height: 30,
              color: "#FFFFFF",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* CONTEÚDO */}
        <div style={{ padding: "16px" }}>
          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                  padding: "10px 14px",
                  background: "#FFFFFF",
                  borderRadius: "12px",
                  border: `1px solid ${theme.colors.borderLight}`,
                  color: theme.colors.primary,
                }}
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    background: "#FEF3C7",
                    color: "#B45309",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    animation: "muralPulse 1.3s ease-in-out infinite",
                  }}
                >
                  <Camera size={16} />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "0.84rem", fontWeight: 800 }}>
                  <Loader2 size={16} className="animate-spin" color={theme.colors.secondary} />
                  <span>Revelando fotos do mural...</span>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: "14px",
                }}
              >
                {Array.from({ length: Math.min(Math.max(massesWithPhotos.length, 2), 4) }).map((_, skIdx) => (
                  <div
                    key={skIdx}
                    style={{
                      background: "#FFFFFF",
                      borderRadius: "16px",
                      border: `1px solid ${theme.colors.borderLight}`,
                      overflow: "hidden",
                      boxShadow: "0 4px 12px rgba(44, 26, 16, 0.04)",
                    }}
                  >
                    <div
                      className="mural-shimmer"
                      style={{
                        width: "100%",
                        aspectRatio: "4 / 3",
                      }}
                    />
                    <div style={{ padding: "12px 13px", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <div className="mural-shimmer" style={{ height: "14px", width: "55%", borderRadius: "6px" }} />
                      <div className="mural-shimmer" style={{ height: "12px", width: "85%", borderRadius: "6px" }} />
                      <div className="mural-shimmer" style={{ height: "10px", width: "45%", borderRadius: "6px", marginTop: "4px" }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : validCards.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "40px 20px",
                background: "#FFFFFF",
                borderRadius: "16px",
                border: `1px dashed ${theme.colors.border}`,
              }}
            >
              <Camera size={40} color={theme.colors.secondary} style={{ opacity: 0.55, marginBottom: "10px" }} />
              <div style={{ fontWeight: 800, fontSize: "0.95rem", color: theme.colors.primary }}>
                Nenhuma foto enviada nos últimos 7 dias
              </div>
              <p style={{ margin: "6px auto 0", maxWidth: "360px", fontSize: "0.82rem", color: theme.colors.textSecondary, lineHeight: 1.45 }}>
                No dia da sua próxima missa, toque em <strong>Enviar Foto da Equipe</strong> no card da escala para eternizar o momento no mural!
              </p>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "14px",
              }}
            >
              {validCards.map((mass, cardIdx) => {
                const photo = photosByMassId[mass.id];
                if (!photo) return null;

                const d = new Date(mass.date);
                const dateStr = d.toLocaleDateString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                  weekday: "short",
                  day: "2-digit",
                  month: "2-digit",
                });
                const timeStr = d.toLocaleTimeString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const teamNames = (mass.signups || [])
                  .filter((s: any) => s.status !== "RESERVA")
                  .map((s) => formatServoName(s.user?.name, s.userId))
                  .filter(Boolean);

                const canDownload = isAdmin || photo.uploadedById === currentUserId;

                return (
                  <div
                    key={mass.id}
                    style={{
                      background: "#FFFFFF",
                      borderRadius: "16px",
                      border: `1px solid ${theme.colors.border}`,
                      overflow: "hidden",
                      boxShadow: "0 4px 14px rgba(44, 26, 16, 0.06)",
                      display: "flex",
                      flexDirection: "column",
                      animation: `muralCardReveal 0.42s cubic-bezier(0.22, 1, 0.36, 1) ${Math.min(cardIdx * 75, 360)}ms both`,
                    }}
                  >
                    {/* IMAGEM CLICÁVEL PARA AMPLIAR */}
                    <div
                      onClick={() => setZoomedItem({ mass, photo })}
                      style={{
                        position: "relative",
                        width: "100%",
                        aspectRatio: "4 / 3",
                        background: "#23170F",
                        cursor: "pointer",
                        overflow: "hidden",
                      }}
                    >
                      <img
                        src={photo.imageDataUrl}
                        alt={`Equipe ${dateStr}`}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                      <span
                        style={{
                          position: "absolute",
                          top: 8,
                          right: 8,
                          background: "rgba(35, 23, 15, 0.72)",
                          color: "#FFFFFF",
                          borderRadius: "8px",
                          padding: "4px 7px",
                          fontSize: "0.68rem",
                          fontWeight: 800,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <Maximize2 size={11} /> Ampliar
                      </span>
                    </div>

                    {/* LEGENDA POLAROID CARMELITA */}
                    <div style={{ padding: "12px 13px", display: "flex", flexDirection: "column", gap: "7px", flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", flexWrap: "wrap" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            fontSize: "0.78rem",
                            fontWeight: 800,
                            color: theme.colors.primary,
                            textTransform: "capitalize",
                          }}
                        >
                          <Calendar size={13} /> {dateStr} • {timeStr}
                        </span>
                        {mass.local && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "3px",
                              fontSize: "0.7rem",
                              fontWeight: 700,
                              color: "#785A3C",
                              background: "#FAF8F5",
                              border: `1px solid ${theme.colors.borderLight}`,
                              padding: "2px 7px",
                              borderRadius: "6px",
                            }}
                          >
                            <MapPin size={10} /> {mass.local}
                          </span>
                        )}
                      </div>

                      {mass.name && (
                        <div style={{ fontSize: "0.82rem", fontWeight: 700, color: theme.colors.textMain, lineHeight: 1.25 }}>
                          {mass.name}
                        </div>
                      )}

                      {teamNames.length > 0 && (
                        <div style={{ display: "flex", alignItems: "flex-start", gap: "5px", fontSize: "0.74rem", color: "#5A4332", lineHeight: 1.35 }}>
                          <Users size={13} style={{ flexShrink: 0, marginTop: "2px", color: theme.colors.secondary }} />
                          <span>{teamNames.join(", ")}</span>
                        </div>
                      )}

                      <div
                        style={{
                          marginTop: "auto",
                          paddingTop: "8px",
                          borderTop: `1px solid ${theme.colors.borderLight}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <span style={{ fontSize: "0.7rem", color: "#8C7360", fontWeight: 600 }}>
                          📸 Por {formatServoName(photo.uploadedByName, photo.uploadedById)}
                        </span>

                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          {canDownload && (
                            <button
                              type="button"
                              onClick={() => downloadMassPhotoFile(photo.imageDataUrl, mass.date)}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "4px",
                                padding: "4px 9px",
                                borderRadius: "7px",
                                border: `1px solid ${theme.colors.border}`,
                                background: "#FAF8F5",
                                color: theme.colors.primary,
                                fontSize: "0.72rem",
                                fontWeight: 800,
                                cursor: "pointer",
                              }}
                            >
                              <Download size={12} /> Baixar
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={deletingId === mass.id}
                              onClick={() => handleDelete(mass.id)}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                padding: "4px 7px",
                                borderRadius: "7px",
                                border: "1px solid #FECACA",
                                background: "#FEF2F2",
                                color: "#B91C1C",
                                cursor: "pointer",
                              }}
                              title="Excluir foto"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* LIGHTBOX FULLSCREEN */}
      {zoomedItem && (
        <div
          onClick={() => setZoomedItem(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.88)",
            zIndex: 10040,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <button
            type="button"
            onClick={() => setZoomedItem(null)}
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              background: "rgba(255,255,255,0.18)",
              border: "none",
              borderRadius: "50%",
              width: 36,
              height: 36,
              color: "#FFFFFF",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={20} />
          </button>
          <img
            src={zoomedItem.photo.imageDataUrl}
            alt="Foto ampliada da equipe"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "96vw",
              maxHeight: "82vh",
              borderRadius: "12px",
              boxShadow: "0 16px 48px rgba(0,0,0,0.5)",
              objectFit: "contain",
              animation: "muralZoomIn 0.24s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
          <div style={{ marginTop: "10px", color: "#FDFBF7", fontSize: "0.82rem", fontWeight: 700, textAlign: "center" }}>
            📸 Enviada por {formatServoName(zoomedItem.photo.uploadedByName, zoomedItem.photo.uploadedById)}
          </div>
        </div>
      )}

      <style>{`
        @keyframes muralModalIn {
          from { opacity: 0; transform: translateY(14px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes muralCardReveal {
          from { opacity: 0; transform: translateY(16px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes muralZoomIn {
          from { opacity: 0; transform: scale(0.92); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes muralPulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.1); opacity: 0.75; }
        }
        @keyframes muralShimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        .mural-shimmer {
          background: linear-gradient(90deg, #EFE9DE 25%, #FAF6EE 50%, #EFE9DE 75%);
          background-size: 200% 100%;
          animation: muralShimmer 1.35s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}
