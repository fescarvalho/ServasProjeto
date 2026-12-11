import api from "./api";
import { Quiz, QuizQuestion, QuizResult } from "../types/types";

export interface StartQuizResponse {
  alreadyCompleted?: boolean;
  sessionToken?: string;
  startedAt?: string;
  timeLimitMinutes?: number;
  remainingSeconds?: number;
  questions?: QuizQuestion[];
  score?: number;
  answers?: Record<string, any>;
}

export interface MonthlyQuizBonusItem {
  quizId: string;
  title: string;
  points: number;
  completedAt: string;
}

export interface MonthlyQuizPointsEntry {
  userId: string;
  userName: string;
  totalPoints: number;
  items: MonthlyQuizBonusItem[];
}

export const quizService = {
  getAvailableQuizzes: async (): Promise<Quiz[]> => {
    const response = await api.get("/quizzes");
    return response.data;
  },

  getMonthlyQuizPoints: async (month: number, year: number): Promise<MonthlyQuizPointsEntry[]> => {
    const response = await api.get("/quizzes/ranking-points", {
      params: { month, year },
    });
    return response.data;
  },

  getQuizPoints: async (params: {
    month?: number;
    year?: number;
    all?: boolean;
  }): Promise<MonthlyQuizPointsEntry[]> => {
    const response = await api.get("/quizzes/ranking-points", { params });
    return response.data;
  },

  startQuiz: async (
    id: string,
    responderName?: string,
    resumeSessionToken?: string
  ): Promise<StartQuizResponse> => {
    const response = await api.post(`/quizzes/${id}/start`, { responderName, resumeSessionToken });
    return response.data;
  },

  checkResult: async (
    id: string,
    responderName: string
  ): Promise<{
    isAnswered: boolean;
    inProgressOnServer?: boolean;
    score?: number;
    answers?: Record<string, any>;
    questions?: QuizQuestion[];
  }> => {
    const response = await api.get(`/quizzes/${id}/result`, {
      params: { responderName },
    });
    return response.data;
  },

  submitQuiz: async (
    id: string,
    timeSpentSeconds: number,
    answers: Record<string, any>,
    responderName: string,
    autoClosedOnLeave = false,
    sessionToken?: string
  ): Promise<QuizResult & { questions?: QuizQuestion[]; pointsValue?: number; pointsEarned?: number }> => {
    const response = await api.post(`/quizzes/${id}/submit`, {
      timeSpentSeconds,
      answers,
      responderName,
      autoClosedOnLeave,
      sessionToken,
    });
    return response.data;
  },
};
