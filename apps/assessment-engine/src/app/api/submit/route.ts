import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@zet/shared-db";
import { submitAssessmentSchema } from "@zet/shared-types";
import { enqueueEvaluation } from "@/lib/queue";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = submitAssessmentSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.format() },
      { status: 400 }
    );
  }

  const { applicationId, answers } = parsed.data;

  // Update application status to ATTEMPTED
  await prisma.application.update({
    where: { id: applicationId },
    data: { status: "ATTEMPTED" },
  });

  const candidate = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { candidateId: true },
  });

  if (!candidate) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  // Check for existing response
  const existingResponse = await prisma.response.findUnique({
    where: { applicationId },
  });

  if (existingResponse) {
    return NextResponse.json({ error: "Assessment already submitted" }, { status: 409 });
  }

  // Save response
  const response = await prisma.response.create({
    data: {
      applicationId,
      candidateId: candidate.candidateId,
      answersJson: answers,
      evaluationStatus: "PENDING",
    },
  });

  // Try to enqueue evaluation job
  let evaluationStatus: "QUEUED" | "PENDING" = "QUEUED";
  try {
    await enqueueEvaluation(response.id, applicationId);
  } catch (err) {
    console.error("Failed to enqueue evaluation:", err);
    evaluationStatus = "PENDING"; // Will be reconciled later
  }

  if (evaluationStatus === "QUEUED") {
    await prisma.response.update({
      where: { id: response.id },
      data: { evaluationStatus: "QUEUED" },
    });
  }

  return NextResponse.json(
    { message: "Submission accepted", responseId: response.id },
    { status: 202 }
  );
}
