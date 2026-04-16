import { NextResponse } from "next/server";
import { prisma } from "@zet/shared-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const applications = await prisma.application.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      candidate: {
        select: { id: true, email: true },
      },
      scores: {
        orderBy: { evaluatedAt: "desc" },
        take: 1,
        select: { scorePercent: true, evaluatedAt: true },
      },
    },
  });

  const candidates = applications.map((app: typeof applications[number]) => ({
    id: app.candidate.id,
    email: app.candidate.email,
    applicationId: app.id,
    status: app.status,
    scorePercent: app.scores[0]?.scorePercent ?? null,
    evaluatedAt: app.scores[0]?.evaluatedAt?.toISOString() ?? null,
    createdAt: app.createdAt.toISOString(),
  }));

  const counts = {
    applied: applications.filter((a: typeof applications[number]) => a.status === "APPLIED").length,
    attempted: applications.filter((a: typeof applications[number]) => a.status === "ATTEMPTED").length,
    evaluated: applications.filter((a: typeof applications[number]) => a.status === "EVALUATED").length,
  };

  return NextResponse.json({ candidates, counts });
}
