"use client";

import { useEffect, useState } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle, Spinner } from "@zet/ui";

const ASSESSMENT_ENGINE_URL = process.env.NEXT_PUBLIC_ASSESSMENT_ENGINE_URL || "http://localhost:4002";

type Application = {
  id: string;
  status: string;
  createdAt: string;
};

export default function DashboardPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/applications")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load applications");
        const data = await res.json();
        setApplications(data.applications || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingApps(false));
  }, []);

  async function startAssessment() {
    const application = applications[0];
    if (!application) {
      setError("No assessment available");
      return;
    }

    setStarting(true);
    setError("");

    const res = await fetch("/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId: application.id }),
    });

    const data = await res.json().catch(() => ({ error: "Failed to start assessment" }));
    if (!res.ok) {
      setError(data.error || "Failed to start assessment");
      setStarting(false);
      return;
    }

    window.location.href = `${ASSESSMENT_ENGINE_URL}/?token=${encodeURIComponent(data.token)}&applicationId=${encodeURIComponent(application.id)}`;
  }

  if (loadingApps) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner size="lg" />
      </main>
    );
  }

  const application = applications[0];
  const alreadyEvaluated = application?.status === "EVALUATED";

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Welcome back</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-slate-600">
            {alreadyEvaluated
              ? "You have already completed your assessment."
              : "Your assessment is ready. Click the button below to begin."}
          </p>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <Button
            onClick={startAssessment}
            isLoading={starting}
            disabled={starting || alreadyEvaluated || !application}
            className="w-full"
            size="lg"
          >
            {alreadyEvaluated ? "Assessment Completed" : "Start Assessment"}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
