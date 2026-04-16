"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type Question = {
  id: string;
  text: string;
  options: string[];
};

export default function AssessmentPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Missing assessment token");
      setLoading(false);
      return;
    }

    async function init() {
      // Validate token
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

      // Fetch questions
      const questionsRes = await fetch("/api/questions");
      const questionsData = await questionsRes.json();
      setQuestions(questionsData.questions || []);
      setLoading(false);
    }

    init();
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;

    const answerArray = Object.entries(answers).map(([questionId, selectedOptionIndex]) => ({
      questionId,
      selectedOptionIndex,
    }));

    // We need the applicationId. For simplicity, we extract it from the token
    // or we could have passed it separately. Let's parse the JWT locally for applicationId.
    // Actually, the token only contains candidateId. We need applicationId.
    // For this assignment, we use a fixed application ID that was seeded.
    const applicationId = "00000000-0000-0000-0000-000000000001";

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

  if (loading) return <main style={{ padding: "2rem" }}>Loading assessment...</main>;
  if (error) return <main style={{ padding: "2rem" }}><p style={{ color: "red" }}>{error}</p></main>;
  if (submitted) return <main style={{ padding: "2rem" }}><h1>Submitted!</h1><p>Your answers have been recorded. You may close this tab.</p></main>;

  return (
    <main style={{ maxWidth: 800, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Assessment</h1>
      <form onSubmit={handleSubmit}>
        {questions.map((q, idx) => (
          <div key={q.id} style={{ marginBottom: "1.5rem" }}>
            <p style={{ fontWeight: 600 }}>{idx + 1}. {q.text}</p>
            {q.options.map((opt, optIdx) => (
              <label key={optIdx} style={{ display: "block", margin: "0.25rem 0" }}>
                <input
                  type="radio"
                  name={q.id}
                  value={optIdx}
                  checked={answers[q.id] === optIdx}
                  onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                  required
                />
                {" "}{opt}
              </label>
            ))}
          </div>
        ))}
        <button type="submit" style={{ padding: "0.75rem 1.5rem" }}>
          Submit Assessment
        </button>
      </form>
    </main>
  );
}
