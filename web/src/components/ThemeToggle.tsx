import { Moon, Sun } from "lucide-react";
import { useThemeMode } from "../hooks/useThemeMode";

interface ThemeToggleProps {
  /** "hero" para fundos escuros (cabeçalhos carmelitas); "surface" para fundos claros/adaptáveis (login e formação) */
  variant?: "hero" | "surface";
  /** Exibe rótulos "Claro" / "Noturno" ao lado dos ícones */
  showLabels?: boolean;
}

export function ThemeToggle({ variant = "hero", showLabels = false }: ThemeToggleProps) {
  const { isDark, setThemeMode } = useThemeMode();

  return (
    <div
      role="group"
      aria-label="Escolher tema claro ou noturno"
      className={`theme-toggle theme-toggle--${variant} no-print`}
    >
      <button
        type="button"
        onClick={() => setThemeMode("light")}
        aria-pressed={!isDark}
        title="Modo Claro"
        className={`theme-toggle-btn${!isDark ? " is-active" : ""}${showLabels ? " has-label" : ""}`}
      >
        <Sun size={14} strokeWidth={2.3} />
        {showLabels && <span>Claro</span>}
      </button>
      <button
        type="button"
        onClick={() => setThemeMode("dark")}
        aria-pressed={isDark}
        title="Modo Noturno"
        className={`theme-toggle-btn${isDark ? " is-active" : ""}${showLabels ? " has-label" : ""}`}
      >
        <Moon size={14} strokeWidth={2.3} />
        {showLabels && <span>Noturno</span>}
      </button>
    </div>
  );
}
