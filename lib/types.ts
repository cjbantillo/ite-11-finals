export type Role = "student" | "admin";
export type Me = { username: string; full_name: string; role: Role; must_change_password: boolean };
export type TopicScores = Record<string, { score: number; total: number }>;

export type Attempt = {
  id: number; score: number; total: number; started_at: string; submitted_at: string;
  late: boolean; left_page?: boolean; topic_scores: TopicScores;
};
/** One exam in the picker, with this student's progress in it. */
export type ExamInfo = {
  id: string; title: string; subtitle: string; exam_open: boolean; time_limit_minutes: number; pass_percent: number;
  lock_tab: boolean; max_attempts: number; question_count: number; total_points: number; attempts_used: number;
  best: number | null; in_progress: boolean;
};
export type ExamStatus = {
  id: string; title: string; subtitle: string; lock_tab: boolean;
  exam_open: boolean; time_limit_minutes: number; max_attempts: number; attempts_left: number;
  question_count: number; total_points: number; pass_percent: number; in_progress: boolean; attempts: Attempt[];
  topic_counts: Record<string, number>;
};
export type Question = { id: number; topic: number; prompt: string; choices: string[]; points?: number };
export type StartedExam = { attempt_id: number; questions: Question[]; answers: Record<string, number> | null; seconds_left: number };
export type ReviewItem = Question & { answer: number; chosen: number | null; explanation: string | null };
export type ExamResult = {
  score: number; total: number; late?: boolean; left_page?: boolean; submitted_at?: string; pass_percent?: number; exam_title?: string;
  topic_scores: TopicScores; items?: ReviewItem[] | null;
};

export type HistoryRow = {
  id: number; score: number | null; total: number | null; started_at: string; submitted_at: string | null;
  late: boolean; left_page?: boolean; topic_scores: TopicScores | null;
};
export type StudentRow = {
  username: string; full_name: string; role: Role; must_change_password: boolean; locked: boolean;
  in_progress: boolean; left_page?: boolean; attempts: number; best: number | null; last_score: number | null; last_submitted: string | null;
  history: HistoryRow[];
};
export type ExamSettings = {
  id: string; title: string; subtitle: string;
  exam_open: boolean; time_limit_minutes: number; max_attempts: number; show_review: boolean; pass_percent: number; lock_tab: boolean;
};
export type Overview = {
  settings: ExamSettings;
  exams: { id: string; title: string; subtitle: string; exam_open: boolean }[];
  question_count: number;
  total_points: number;
  students: StudentRow[];
  question_stats: { id: number; topic: number; prompt: string; answered: number; correct: number }[];
};
