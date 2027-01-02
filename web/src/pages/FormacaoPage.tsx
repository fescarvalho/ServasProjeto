import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Camera, Cross, CalendarDays, BookOpenText, LogOut, Shield, ShieldAlert } from 'lucide-react';
import { UserData } from '../types/types';
import { ThemeToggle } from '../components/ThemeToggle';
import { ImageConsentModal } from '../components/ImageConsentModal';
import { getUserMetadata, ImageConsentRecord } from '../services/api/user.service';
import { theme } from '../theme/theme';
import './FormacaoPage.css';

interface Module {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  color: string;
  emoji: string;
}

const MODULES: Module[] = [
  {
    id: '1',
    title: 'Identidade e Missão do Servidor',
    description: 'O que significa servir, a origem histórica do ministério e as diferenças entre Coroinha, Servo e Acólito.',
    icon: Shield,
    color: '#5b2d8e',
    emoji: '🕊️',
  },
  {
    id: '2',
    title: 'Estrutura da Igreja',
    description: 'Nave, Presbitério, Altar, Ambão, Sacrário e os demais espaços sagrados.',
    icon: Building2,
    color: '#4a2c6e',
    emoji: '⛪',
  },
  {
    id: '3',
    title: 'A Santa Missa Parte por Parte',
    description: 'Ritos Iniciais, Liturgia da Palavra, Liturgia Eucarística e Ritos Finais.',
    icon: Cross,
    color: '#7c3f20',
    emoji: '✝️',
  },
  {
    id: '4',
    title: 'Liturgia – Tempos e Cores',
    description: 'O Ano Litúrgico, as cores dos paramentos e os tempos da Igreja.',
    icon: CalendarDays,
    color: '#1a5c3a',
    emoji: '🗓️',
  },
  {
    id: '5',
    title: 'Livros, Objetos e Paramentos',
    description: 'Missal Romano, Lecionários, alfaias e os paramentos do sacerdote.',
    icon: BookOpenText,
    color: '#8a6900',
    emoji: '📖',
  },
];

interface FormacaoPageProps {
  user: UserData | null;
  onLogout: () => void;
}

export function FormacaoPage({ user, onLogout }: FormacaoPageProps) {
  const navigate = useNavigate();
  const [myImageConsent, setMyImageConsent] = useState<ImageConsentRecord | null | undefined>(undefined);
  const [showImageConsentModal, setShowImageConsentModal] = useState(false);
  const hasAutoOpenedConsentRef = useRef(false);

  useEffect(() => {
    if (!user || user.role === 'ADMIN') {
      setMyImageConsent(undefined);
      return;
    }
    let cancelled = false;
    hasAutoOpenedConsentRef.current = false;

    getUserMetadata()
      .then((meta) => {
        if (cancelled) return;
        if (meta && 'myImageConsent' in meta) {
          const consent = meta.myImageConsent || null;
          setMyImageConsent(consent);
          if (!consent && !hasAutoOpenedConsentRef.current) {
            hasAutoOpenedConsentRef.current = true;
            setShowImageConsentModal(true);
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role]);

  return (
    <div className="formacao-container">
      {user && showImageConsentModal && (
        <ImageConsentModal
          userName={user.name}
          initialConsent={myImageConsent ?? null}
          onSaved={(saved) => {
            setMyImageConsent(saved);
            setShowImageConsentModal(false);
          }}
          onLater={() => setShowImageConsentModal(false)}
        />
      )}

      <div className="formacao-topbar">
        <div className="formacao-brand">
          <Cross size={22} color="var(--color-primary)" />
          <span>Servos do Altar</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ThemeToggle variant="surface" />
          {user && (
            <button className="btn-logout-formacao" onClick={onLogout}>
              <LogOut size={18} />
              <span>Sair</span>
            </button>
          )}
        </div>
      </div>

      {user && user.role !== 'ADMIN' && myImageConsent === null && !showImageConsentModal && (
        <div
          onClick={() => setShowImageConsentModal(true)}
          style={{
            margin: '0 0 14px 0',
            padding: '12px 14px',
            borderRadius: '12px',
            background: theme.colors.surfaceSubtle,
            border: `1.5px solid ${theme.colors.borderDark}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
            <Camera size={18} color={theme.colors.secondary} style={{ flexShrink: 0 }} />
            <div style={{ fontSize: '0.8rem', color: theme.colors.textMain, lineHeight: 1.35 }}>
              <strong>Autorização de Uso de Imagem pendente</strong>
              <div style={{ fontSize: '0.73rem', color: theme.colors.textSecondary }}>
                Peça ao seu responsável para responder o termo do Instagram e aplicativo.
              </div>
            </div>
          </div>
          <span
            style={{
              background: theme.colors.primaryFill,
              color: '#FDFBF7',
              padding: '5px 10px',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            Responder
          </span>
        </div>
      )}

      <div className="formacao-header">
        <h1 className="formacao-title">{user ? `Olá, ${user.name?.split(' ')[0]}` : 'Formação'}</h1>
        <p className="formacao-subtitle">Sua jornada de preparação para servir ao Altar do Senhor.</p>
      </div>

      <div className="modules-grid">
        {MODULES.map((mod) => (
          <div
            key={mod.id}
            className="module-card accessible"
            onClick={() => navigate(`/formacao/modulo/${mod.id}`)}
            style={{ borderTop: `4px solid ${mod.color}` }}
          >
            <div className="module-icon-wrapper">
              <mod.icon size={28} className="module-icon-active" style={{ color: mod.color }} />
            </div>

            <div className="module-content">
              <h3>{mod.emoji} {mod.title}</h3>
              <p>{mod.description}</p>
              <div className="module-open-hint" style={{ color: mod.color }}>Toque para estudar →</div>
            </div>
          </div>
        ))}

        {/* Card Adicional de AVA */}
        <div 
          className="module-card accessible" 
          onClick={() => navigate("/formacao/quizzes")}
          style={{ 
            borderTop: `4px solid var(--color-danger)`,
            marginTop: "10px"
          }}
        >
          <div className="module-icon-wrapper">
            <ShieldAlert size={28} style={{ color: 'var(--color-danger)' }} />
          </div>
          <div className="module-content">
            <h3>📝 AVA</h3>
            <p>Ambiente Virtual de Aprendizagem e testes rápidos.</p>
            <div className="module-open-hint" style={{ color: 'var(--color-danger)' }}>Acessar Provas →</div>
          </div>
        </div>
      </div>

      <footer className="app-footer" style={{ width: "100%", boxSizing: "border-box" }}>
        <p>
          Desenvolvido por <a href="https://fescarvpage.vercel.app/" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-danger)", textDecoration: "none", fontWeight: "bold" }}>Fernando Carvalho</a>
        </p>
        <p style={{ marginTop: "5px", opacity: 0.7 }}>
          &copy; {new Date().getFullYear()} Santuário Diocesano Nossa Senhora da Natividade - v17.0 (30/11/2026)
        </p>
      </footer>
    </div>
  );
}
