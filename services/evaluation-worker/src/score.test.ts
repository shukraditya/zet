import { describe, it, expect } from "vitest";

type Answer = { questionId: string; selectedOptionIndex: number };
type Question = { id: string; correctOptionIndex: number };

function computeScore(answers: Answer[], questions: Question[]): number {
  let correctCount = 0;
  for (const answer of answers) {
    const question = questions.find((q) => q.id === answer.questionId);
    if (question && question.correctOptionIndex === answer.selectedOptionIndex) {
      correctCount++;
    }
  }
  return questions.length > 0 ? (correctCount / questions.length) * 100 : 0;
}

describe("computeScore", () => {
  const questions: Question[] = [
    { id: "q1", correctOptionIndex: 1 },
    { id: "q2", correctOptionIndex: 0 },
    { id: "q3", correctOptionIndex: 2 },
    { id: "q4", correctOptionIndex: 1 },
  ];

  it("returns 100 for all correct answers", () => {
    const answers: Answer[] = [
      { questionId: "q1", selectedOptionIndex: 1 },
      { questionId: "q2", selectedOptionIndex: 0 },
      { questionId: "q3", selectedOptionIndex: 2 },
      { questionId: "q4", selectedOptionIndex: 1 },
    ];
    expect(computeScore(answers, questions)).toBe(100);
  });

  it("returns 50 for half correct answers", () => {
    const answers: Answer[] = [
      { questionId: "q1", selectedOptionIndex: 1 },
      { questionId: "q2", selectedOptionIndex: 1 },
      { questionId: "q3", selectedOptionIndex: 2 },
      { questionId: "q4", selectedOptionIndex: 0 },
    ];
    expect(computeScore(answers, questions)).toBe(50);
  });

  it("returns 0 for no correct answers", () => {
    const answers: Answer[] = [
      { questionId: "q1", selectedOptionIndex: 0 },
      { questionId: "q2", selectedOptionIndex: 1 },
      { questionId: "q3", selectedOptionIndex: 0 },
      { questionId: "q4", selectedOptionIndex: 2 },
    ];
    expect(computeScore(answers, questions)).toBe(0);
  });

  it("returns 0 when questions array is empty", () => {
    expect(computeScore([], [])).toBe(0);
  });

  it("ignores answers for unknown questions", () => {
    const answers: Answer[] = [
      { questionId: "q1", selectedOptionIndex: 1 },
      { questionId: "unknown", selectedOptionIndex: 99 },
    ];
    expect(computeScore(answers, questions)).toBe(25);
  });
});
