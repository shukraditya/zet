"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

const PORTAL_URL = process.env.NEXT_PUBLIC_PORTAL_URL || "http://localhost:4001";

type Question = {
  id: string;
  text: string;
  options: string[];
};

export default function AssessmentPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const applicationId = searchParams.get("applicationId");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!token || !applicationId) {
      setError(token ? "Missing assessment link" : "Missing assessment token");
      setLoading(false);
      return;
    }

    async function init() {
      const validateRes = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      if (!validateRes.ok) {
        const data = await validateRes.json().catch(() => ({ error: "Invalid token" }));
        setError(data.error || "Invalid or expired token");
        setLoading(false);
        return;
      }

      const questionsRes = await fetch("/api/questions");
      const questionsData = await questionsRes.json();
      setQuestions(questionsData.questions || []);
      setLoading(false);
    }

    init();
  }, [token, applicationId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !applicationId) return;

    const answerArray = Object.entries(answers).map(([questionId, selectedOptionIndex]) => ({
      questionId,
      selectedOptionIndex,
    }));

    const res = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId, answers: answerArray }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Submission failed" }));
      setError(data.error || "Submission failed");
      return;
    }

    setSubmitted(true);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <p className="text-slate-600">Loading assessment...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Unable to start assessment</h1>
        <p className="mt-2 text-slate-600">{error}</p>
        <a
          href={PORTAL_URL}
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Return to Portal
        </a>
      </main>
    );
  }

  if (submitted) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <div className="rounded-full bg-emerald-100 p-4">
          <svg className="h-8 w-8 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="mt-6 text-2xl font-bold text-slate-900">Submitted!</h1>
        <p className="mt-2 text-slate-600">Your answers have been recorded.</p>
        <a
          href={PORTAL_URL}
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Return to Portal
        </a>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold text-slate-900">Assessment</h1>
        <p className="mt-1 text-sm text-slate-500">
          Answer all {questions.length} questions and submit when ready.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-8">
          {questions.map((q, idx) => {
            const answered = answers[q.id] !== undefined;
            return (
              <fieldset key={q.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <legend className="mb-3 text-sm font-semibold text-slate-900">
                  <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                    {idx + 1}
                  </span>
                  {q.text}
                </legend>
                <div className="mt-2 space-y-2">
                  {q.options.map((opt, optIdx) => (
                    <label
                      key={optIdx}
                      className={`flex cursor-pointer items-center rounded-lg border px-4 py-3 transition-colors ${
                        answers[q.id] === optIdx
                          ? "border-indigo-600 bg-indigo-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        value={optIdx}
                        checked={answers[q.id] === optIdx}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className="h-4 w-4 border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        required
                      />
                      <span className="ml-3 text-sm text-slate-700">{opt}</span>
                    </label>
                  ))}
                </div>
                {!answered && (
                  <p className="mt-2 text-xs text-slate-400">Please select an answer</p>
                )}
              </fieldset>
            );
          })}

          <div className="flex items-center justify-between pt-4">
            <p className="text-sm text-slate-500">
              {Object.keys(answers).length} of {questions.length} answered
            </p>
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-3 text-base font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              Submit Assessment
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
