"use client";

import { useState } from "react";

const ASSESSMENT_ENGINE_URL = process.env.NEXT_PUBLIC_ASSESSMENT_ENGINE_URL || "http://localhost:4002";

export default function DashboardPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function startAssessment() {
    setLoading(true);
    setError("");

    const res = await fetch("/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId: "00000000-0000-0000-0000-000000000001" }),
    });

    const data = await res.json().catch(() => ({ error: "Failed to start assessment" }));
    if (!res.ok) {
      setError(data.error || "Failed to start assessment");
      setLoading(false);
      return;
    }

    window.location.href = `${ASSESSMENT_ENGINE_URL}/?token=${encodeURIComponent(data.token)}`;
  }

  return (
    <main style={{ maxWidth: 600, margin: "4rem auto", padding: "0 1rem" }}>
      <h1>Welcome</h1>
      <p>Your assessment is ready. Click the button below to begin.</p>
      {error && <p style={{ color: "red" }}>{error}</p>}
      <button
        onClick={startAssessment}
        disabled={loading}
        style={{ padding: "0.75rem 1.5rem", fontSize: "1rem" }}
      >
        {loading ? "Starting..." : "Start Assessment"}
      </button>
    </main>
  );
}
