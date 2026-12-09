/** The three exam pages. The ids match the rows in the database's `exams` table. */
export const EXAMS = [
  { id: "final", title: "Final Mock Exam", short: "Mock Exam", href: "/exam", blurb: "100 multiple-choice questions from Topics 5–8 · 200 points" },
  { id: "worded", title: "Word Problems Mock Exam", short: "Word Problems", href: "/exam/worded", blurb: "20 word problems from Topics 5–8 · 100 points" },
  { id: "quiz8", title: "Summative Quiz: Topic 8", short: "Topic 8 Quiz", href: "/exam/quiz8", blurb: "25 questions on limits and derivatives · 100 points" },
] as const;

export const examHref = (id: string) => EXAMS.find((e) => e.id === id)?.href ?? "/exam";
export const isExamPath = (v: unknown): v is string => EXAMS.some((e) => e.href === v);
