"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Spinner } from "@zet/ui";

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

type SortKey = "email" | "status" | "score" | "evaluatedAt";
type SortDir = "asc" | "desc";

export default function DashboardPage() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [counts, setCounts] = useState<Counts>({ applied: 0, attempted: 0, evaluated: 0 });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [connected, setConnected] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("evaluatedAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  async function fetchData() {
    try {
      const res = await fetch("/api/candidates");
      if (!res.ok) throw new Error("Failed to load candidates");
      const data = await res.json();
      setCandidates(data.candidates || []);
      setCounts(data.counts || { applied: 0, attempted: 0, evaluated: 0 });
      setFetchError("");
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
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

  const filtered = useMemo(() => {
    let rows = candidates;
    if (filter !== "ALL") {
      rows = rows.filter((c) => c.status === filter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((c) => c.email.toLowerCase().includes(q));
    }
    rows = [...rows].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "email":
          cmp = a.email.localeCompare(b.email);
          break;
        case "status":
          cmp = a.status.localeCompare(b.status);
          break;
        case "score":
          cmp = (a.scorePercent ?? -1) - (b.scorePercent ?? -1);
          break;
        case "evaluatedAt":
          cmp =
            new Date(a.evaluatedAt || a.createdAt).getTime() -
            new Date(b.evaluatedAt || b.createdAt).getTime();
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return rows;
  }, [candidates, filter, search, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  function scoreVariant(score: number | null): BadgeProps["variant"] {
    if (score === null) return "default";
    if (score >= 70) return "success";
    if (score >= 40) return "warning";
    return "danger";
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <Spinner size="lg" />
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Employer Dashboard</h1>
          <Badge variant={connected ? "success" : "danger"}>
            {connected ? "Live" : "Reconnecting"}
          </Badge>
        </div>

        {fetchError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {fetchError}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="pt-6">
              <div className="text-3xl font-bold text-slate-900">{counts.applied}</div>
              <div className="text-sm text-slate-500">Applied</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-3xl font-bold text-slate-900">{counts.attempted}</div>
              <div className="text-sm text-slate-500">Attempted</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-3xl font-bold text-slate-900">{counts.evaluated}</div>
              <div className="text-sm text-slate-500">Evaluated</div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by email..."
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:max-w-xs"
          />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <option value="ALL">All statuses</option>
            <option value="APPLIED">Applied</option>
            <option value="ATTEMPTED">Attempted</option>
            <option value="EVALUATED">Evaluated</option>
          </select>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className="px-4 py-3 font-medium">
                    <button
                      onClick={() => toggleSort("email")}
                      className="flex items-center gap-1 hover:text-slate-900"
                    >
                      Email
                      {sortKey === "email" && (sortDir === "asc" ? "↑" : "↓")}
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      onClick={() => toggleSort("status")}
                      className="flex items-center gap-1 hover:text-slate-900"
                    >
                      Status
                      {sortKey === "status" && (sortDir === "asc" ? "↑" : "↓")}
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      onClick={() => toggleSort("score")}
                      className="flex items-center gap-1 hover:text-slate-900"
                    >
                      Score
                      {sortKey === "score" && (sortDir === "asc" ? "↑" : "↓")}
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      onClick={() => toggleSort("evaluatedAt")}
                      className="flex items-center gap-1 hover:text-slate-900"
                    >
                      Evaluated At
                      {sortKey === "evaluatedAt" && (sortDir === "asc" ? "↑" : "↓")}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No candidates match your filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr key={c.applicationId} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{c.email}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            c.status === "EVALUATED"
                              ? "success"
                              : c.status === "ATTEMPTED"
                              ? "warning"
                              : "default"
                          }
                        >
                          {c.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={scoreVariant(c.scorePercent)}>
                          {c.scorePercent !== null ? `${c.scorePercent.toFixed(1)}%` : "—"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {c.evaluatedAt ? new Date(c.evaluatedAt).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}

type BadgeProps = {
  variant?: "default" | "secondary" | "success" | "warning" | "danger";
};
