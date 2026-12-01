export const FUNCOES = [
  "Cerimoniária",
  "Librífera",
  "Turiferário",
  "Naveteiro",
  "Auxiliar",
  "Lava-pés",
  "Leituras",
  "Matraca",
];

export interface Signup {
  id: string;
  userId: string;
  massId: string;
  role: string | null;
  present: boolean;
  status: "CONFIRMADO" | "RESERVA";
  isSubstitution: boolean; // <-- Adicionar este
  substitutedName?: string; // <-- Adicionar este
  user: {
    name: string;
  };
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface UserData {
  id: string;
  name: string;
  email: string;
  role: string;
  token?: string;
}

export interface Mass {
  id: string;
  date: string;
  time?: string;
  name?: string;
  local?: string;
  maxServers: number;
  deadline?: string;
  published: boolean;
  open: boolean;
  scheduledOpenAt?: string | null;
  weekCycleKey?: string;
  limitExemptReason?: string | null;
  isSolemnity?: boolean;
  points?: number; // <-- Adicionado para override manual
  hasPhoto?: boolean;
  photoUploadedBy?: string | null;
  photoUploadedAt?: string | null;
  signups: Signup[];
  _count?: {
    signups: number;
  };
}

export interface MassPhotoData {
  massId: string;
  uploadedById: string;
  uploadedByName: string;
  uploadedAt: string;
  imageDataUrl: string;
}

export interface Notice {
  id: string;
  text: string;
  active: boolean;
  createdAt: string;
  isBirthday?: boolean;
  birthdayPeople?: { id: string; name: string; fullName?: string; age?: number | null }[];
}

export interface SwapRequest {
  id: string;
  signupId: string;
  requesterId: string;
  status: "PENDING" | "ACCEPTED" | "CANCELLED";
  createdAt: string;
  requester: { id: string; name: string };
  signup: {
    id: string;
    role: string | null;
    mass: { id: string; date: string; name?: string };
    user: { id: string; name: string };
  };
}

export interface QuizQuestionOption {
  text: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  id: string;
  type?: "MULTIPLE_CHOICE" | "OPEN_ENDED";
  text: string;
  rationale?: string;
  expectedAnswer?: string;
  options: QuizQuestionOption[];
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  timeLimitMinutes: number;
  status?: "RASCUNHO" | "PUBLICADO" | "INATIVO";
  availableUntil?: string | null;
  pointsValue?: number;
  pointsEarned?: number;
  isExpired?: boolean;
  questionCount?: number;
  questions: QuizQuestion[];
  isAnswered?: boolean;
  inProgressOnServer?: boolean;
  score?: number;
  answers?: Record<string, any>;
  timeSpentSeconds?: number;
  results?: QuizResult[];
}

export interface QuizResult {
  id: string;
  quizId: string;
  userId: string;
  responderName: string;
  totalScore: number;
  timeSpentSeconds: number;
  answers?: Record<string, any>;
  createdAt?: string;
}
