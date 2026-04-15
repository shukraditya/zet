"use client";

import { useEffect, useState } from "react";

type Candidate = {
  id: string;
  email: string;
  applicationId: string;
  status: string;
  scorePercent: number | null;
  evaluatedAt: string | null;
  createdAt: string;
};

type Counts = {
  applied: number;
  attempted: number;
  evaluated: number;
};

const API_GATEWAY_URL = process.env.NEXT_PUBLIC_API_GATEWAY_URL || "http://localhost:3000";

export default function DashboardPage() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [counts, setCounts] = useState<Counts>({ applied: 0, attempted: 0, evaluated: 0 });
  const [filter, setFilter] = useState("ALL");
  const [connected, setConnected] = useState(false);

  async function fetchData() {
    const res = await fetch("/api/candidates");
    const data = await res.json();
    setCandidates(data.candidates || []);
    setCounts(data.counts || { applied: 0, attempted: 0, evaluated: 0 });
  }

  useEffect(() => {
    fetchData();

    const es = new EventSource(`${API_GATEWAY_URL}/api/sse`);

    es.onopen = () => {
      setConnected(true);
    };

    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "EVALUATION_COMPLETE") {
          fetchData();
        }
      } catch {
        // ignore malformed messages
      }
    };

    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      es.close();
    };
  }, []);

  const filtered =
    filter === "ALL" ? candidates : candidates.filter((c) => c.status === filter);

  return (
    <main style={{ maxWidth: 1000, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Employer Dashboard</h1>

      <div style={{ marginBottom: "1rem", color: connected ? "green" : "red" }}>
        {connected ? "● Live updates connected" : "● Reconnecting..."}
      </div>

      <div
        style={{
          display: "flex",
          gap: "1rem",
          marginBottom: "2rem",
        }}
      >
        <div style={{ flex: 1, padding: "1rem", border: "1px solid #ccc", borderRadius: 8 }}>
          <div style={{ fontSize: "2rem", fontWeight: 700 }}>{counts.applied}</div>
          <div>Applied</div>
        </div>
        <div style={{ flex: 1, padding: "1rem", border: "1px solid #ccc", borderRadius: 8 }}>
          <div style={{ fontSize: "2rem", fontWeight: 700 }}>{counts.attempted}</div>
          <div>Attempted</div>
        </div>
        <div style={{ flex: 1, padding: "1rem", border: "1px solid #ccc", borderRadius: 8 }}>
          <div style={{ fontSize: "2rem", fontWeight: 700 }}>{counts.evaluated}</div>
          <div>Evaluated</div>
        </div>
      </div>

      <div style={{ marginBottom: "1rem" }}>
        <label style={{ marginRight: "0.5rem" }}>Filter:</label>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="ALL">All</option>
          <option value="APPLIED">Applied</option>
          <option value="ATTEMPTED">Attempted</option>
          <option value="EVALUATED">Evaluated</option>
        </select>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ background: "#f5f5f5" }}>
            <th style={{ textAlign: "left", padding: "0.75rem" }}>Email</th>
            <th style={{ textAlign: "left", padding: "0.75rem" }}>Status</th>
            <th style={{ textAlign: "left", padding: "0.75rem" }}>Score</th>
            <th style={{ textAlign: "left", padding: "0.75rem" }}>Evaluated At</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((c) => (
            <tr key={c.applicationId} style={{ borderBottom: "1px solid #eee" }}>
              <td style={{ padding: "0.75rem" }}>{c.email}</td>
              <td style={{ padding: "0.75rem" }}>{c.status}</td>
              <td style={{ padding: "0.75rem" }}>
                {c.scorePercent !== null ? `${c.scorePercent.toFixed(1)}%` : "—"}
              </td>
              <td style={{ padding: "0.75rem" }}>
                {c.evaluatedAt ? new Date(c.evaluatedAt).toLocaleString() : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
