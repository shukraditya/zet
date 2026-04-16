import { NextResponse } from "next/server";
import { prisma } from "@zet/shared-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const questions = await prisma.question.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      text: true,
      options: true,
    },
  });

  return NextResponse.json({ questions });
}
