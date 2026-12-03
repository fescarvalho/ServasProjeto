export interface LiturgicalColorVisual {
  label: string;
  dotColor: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
}

const COLOR_STYLES: Record<string, LiturgicalColorVisual> = {
  VERDE: {
    label: "Verde",
    dotColor: "#16A34A",
    bgColor: "#DCFCE7",
    borderColor: "#86EFAC",
    textColor: "#14532D",
  },
  BRANCO: {
    label: "Branco",
    dotColor: "#EAB308",
    bgColor: "#FEF9C3",
    borderColor: "#FDE047",
    textColor: "#713F12",
  },
  DOURADO: {
    label: "Branco / Dourado",
    dotColor: "#D97706",
    bgColor: "#FEF3C7",
    borderColor: "#FCD34D",
    textColor: "#78350F",
  },
  ROXO: {
    label: "Roxo",
    dotColor: "#9333EA",
    bgColor: "#F3E8FF",
    borderColor: "#D8B4FE",
    textColor: "#581C87",
  },
  VERMELHO: {
    label: "Vermelho",
    dotColor: "#DC2626",
    bgColor: "#FEE2E2",
    borderColor: "#FCA5A5",
    textColor: "#7F1D1D",
  },
  ROSA: {
    label: "Rosa",
    dotColor: "#EC4899",
    bgColor: "#FCE7F3",
    borderColor: "#F9A8D4",
    textColor: "#831843",
  },
};

/**
 * Algoritmo de Computus (Meeus/Jones/Butcher) para calcular o Domingo de Páscoa
 */
function getEasterDate(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day, 12, 0, 0);
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Resolve a cor litúrgica do dia usando o retorno da API quando disponível,
 * ou calculando instantaneamente pelo calendário litúrgico católico como fallback offline.
 */
export function resolveLiturgicalColorInfo(
  dateInput: Date | string,
  isSolemnity?: boolean,
  massName?: string | null,
  apiColor?: string | null
): LiturgicalColorVisual {
  if (apiColor && apiColor.trim()) {
    const norm = apiColor
      .trim()
      .toUpperCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (norm.includes("ROSA")) return COLOR_STYLES.ROSA;
    if (norm.includes("ROXO") || norm.includes("VIOLETA")) return COLOR_STYLES.ROXO;
    if (norm.includes("VERMELH")) return COLOR_STYLES.VERMELHO;
    if (norm.includes("BRANC") || norm.includes("DOURAD")) {
      return isSolemnity ? COLOR_STYLES.DOURADO : COLOR_STYLES.BRANCO;
    }
    if (norm.includes("VERDE")) return COLOR_STYLES.VERDE;
  }

  const nameNorm = (massName || "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (nameNorm.includes("RAMOS") || nameNorm.includes("PAIXAO") || nameNorm.includes("PENTECOSTES")) {
    return COLOR_STYLES.VERMELHO;
  }
  if (nameNorm.includes("FINADOS")) {
    return COLOR_STYLES.ROXO;
  }
  if (isSolemnity) {
    return COLOR_STYLES.DOURADO;
  }

  const raw = new Date(dateInput);
  const br = new Date(raw.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const y = br.getFullYear();
  const m = br.getMonth(); // 0..11
  const d = br.getDate();
  const target = new Date(y, m, d, 12, 0, 0);

  // Solenidades fixas principais no Brasil
  if (
    (m === 0 && d === 1) || // Santa Maria Mãe de Deus
    (m === 7 && d === 15) || // Assunção
    (m === 8 && d === 8) || // Natividade de N. Sra. / Padroeira
    (m === 9 && d === 12) || // N. Sra. Aparecida
    (m === 10 && d === 1) || // Todos os Santos
    (m === 11 && d === 8) || // Imaculada Conceição
    (m === 11 && d >= 25) || // Natal e Oitava
    (m === 0 && d <= 6) // Tempo do Natal até Epifania
  ) {
    return COLOR_STYLES.BRANCO;
  }
  if (m === 10 && d === 2) {
    return COLOR_STYLES.ROXO; // Finados
  }

  const easter = getEasterDate(y);
  const ashWednesday = addDays(easter, -46);
  const laetareSunday = addDays(easter, -21);
  const palmSunday = addDays(easter, -7);
  const holyThursday = addDays(easter, -3);
  const goodFriday = addDays(easter, -2);
  const pentecost = addDays(easter, 49);

  if (sameDay(target, palmSunday) || sameDay(target, goodFriday) || sameDay(target, pentecost)) {
    return COLOR_STYLES.VERMELHO;
  }
  if (sameDay(target, holyThursday)) {
    return COLOR_STYLES.BRANCO;
  }
  if (sameDay(target, laetareSunday)) {
    return COLOR_STYLES.ROSA;
  }
  if (target >= ashWednesday && target < easter) {
    return COLOR_STYLES.ROXO; // Quaresma
  }
  if (target >= easter && target < pentecost) {
    return COLOR_STYLES.BRANCO; // Tempo Pascal
  }

  // Advento: 4 domingos antes do Natal (25/12)
  const christmas = new Date(y, 11, 25, 12, 0, 0);
  const christmasDow = christmas.getDay(); // 0 = Domingo
  const fourthAdvent = addDays(christmas, -(christmasDow === 0 ? 7 : christmasDow));
  const thirdAdventGaudete = addDays(fourthAdvent, -7);
  const firstAdvent = addDays(fourthAdvent, -21);

  if (sameDay(target, thirdAdventGaudete)) {
    return COLOR_STYLES.ROSA;
  }
  if (target >= firstAdvent && target < christmas) {
    return COLOR_STYLES.ROXO;
  }

  return COLOR_STYLES.VERDE;
}

/**
 * Retorna uma orientação rápida e prática de sacristia conforme a função do servo na missa.
 */
export function getSacristyRoleTip(roleLabel?: string | null, isPublished?: boolean): string {
  if (!isPublished || !roleLabel) {
    return "Chegue pelo menos 20 min antes da Santa Missa para se paramentar com calma e rezar com a equipe.";
  }

  const norm = roleLabel
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (norm.includes("turifer")) {
    return "Chegue 25 a 30 min antes para acender o carvão com segurança e preparar o turíbulo na sacristia.";
  }
  if (norm.includes("navet")) {
    return "Chegue 25 min antes para abastecer a naveta com incenso, conferir a colherinha e alinhar com o Turiferário.";
  }
  if (norm.includes("librifer")) {
    return "Chegue 20 min antes para conferir as fitas do Missal Romano e combinar as orações com o presidente.";
  }
  if (norm.includes("cerimonia")) {
    return "Chegue 25 min antes para acolher a equipe, revisar os objetos litúrgicos e organizar a procissão.";
  }
  if (norm.includes("leit")) {
    return "Chegue 20 min antes para revisar a leitura no Lecionário e ajustar a altura do microfone no ambão.";
  }
  return "Chegue 20 min antes para se paramentar e conferir galhetas, cálice, patena, sanguíneo e velas da credência.";
}

