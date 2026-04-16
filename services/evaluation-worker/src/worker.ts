import { Worker, Queue } from "bullmq";
import { prisma, Prisma, Question } from "@zet/shared-db";
import { redis, redisPub } from "./lib/redis.js";
import {
  register as metricsRegister,
  jobProcessingDuration,
  jobSuccessCounter,
  jobFailureCounter,
} from "./lib/metrics.js";
import { createServer } from "http";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const METRICS_PORT = Number(process.env.METRICS_PORT || "3004");

const evaluationQueue = new Queue("evaluation", {
  connection: { url: redisUrl },
});

const worker = new Worker(
  "evaluation",
  async (job) => {
    const start = Date.now();
    const { responseId, applicationId } = job.data as {
      responseId: string;
      applicationId: string;
    };

    try {
      const response = await prisma.response.findUnique({
        where: { id: responseId },
      });

      if (!response) {
        throw new Error(`Response not found: ${responseId}`);
      }

      const questions = await prisma.question.findMany({
        orderBy: { createdAt: "asc" },
      });

      const answers = response.answersJson as Array<{
        questionId: string;
        selectedOptionIndex: number;
      }>;

      let correctCount = 0;
      for (const answer of answers) {
        const question = questions.find((q: Question) => q.id === answer.questionId);
        if (question && question.correctOptionIndex === answer.selectedOptionIndex) {
          correctCount++;
        }
      }

      const scorePercent = questions.length > 0 ? (correctCount / questions.length) * 100 : 0;

      await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.score.upsert({
          where: { responseId },
          update: {},
          create: {
            responseId,
            applicationId,
            candidateId: response.candidateId,
            scorePercent,
          },
        });

        await tx.application.update({
          where: { id: applicationId },
          data: { status: "EVALUATED" },
        });

        await tx.response.update({
          where: { id: responseId },
          data: { evaluationStatus: "COMPLETED" },
        });
      });

      // Publish real-time event
      const event = JSON.stringify({
        type: "EVALUATION_COMPLETE",
        applicationId,
      });
      await redisPub.publish("channel:evaluations", event);

      const duration = Date.now() - start;
      jobProcessingDuration.observe(duration);
      jobSuccessCounter.inc();

      console.log(
        JSON.stringify({
          level: "info",
          msg: "Evaluation completed",
          jobId: job.id,
          responseId,
          candidateId: response.candidateId,
          scorePercent,
          durationMs: duration,
        })
      );
    } catch (err) {
      const duration = Date.now() - start;
      jobProcessingDuration.observe(duration);
      jobFailureCounter.inc();

      console.error(
        JSON.stringify({
          level: "error",
          msg: "Evaluation failed",
          jobId: job.id,
          responseId,
          error: err instanceof Error ? err.message : String(err),
          durationMs: duration,
        })
      );

      throw err; // Let BullMQ retry
    }
  },
  {
    connection: { url: redisUrl },
    concurrency: 5,
  }
);

// Reconciler: scan for PENDING rows every 30 seconds
setInterval(async () => {
  try {
    const pending = await prisma.response.findMany({
      where: { evaluationStatus: "PENDING" },
      select: { id: true, applicationId: true },
    });

    for (const row of pending) {
      try {
        await evaluationQueue.add(
          "evaluate",
          { responseId: row.id, applicationId: row.applicationId },
          { jobId: row.id }
        );
        await prisma.response.update({
          where: { id: row.id },
          data: { evaluationStatus: "QUEUED" },
        });
      } catch (err) {
        console.error("Reconciler failed to enqueue row:", row.id, err);
      }
    }
  } catch (err) {
    console.error("Reconciler scan failed:", err);
  }
}, 30000);

// Metrics HTTP server
createServer(async (req, res) => {
  if (req.url === "/metrics") {
    const metrics = await metricsRegister.metrics();
    res.writeHead(200, { "Content-Type": metricsRegister.contentType });
    res.end(metrics);
  } else if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok" }));
  } else {
    res.writeHead(404);
    res.end();
  }
}).listen(METRICS_PORT, () => {
  console.log(`Evaluation worker metrics listening on ${METRICS_PORT}`);
});

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("Shutting down worker...");
  await worker.close();
  await evaluationQueue.close();
  await redis.quit();
  await redisPub.quit();
  await prisma.$disconnect();
  process.exit(0);
});

process.on("SIGINT", async () => {
  console.log("Shutting down worker...");
  await worker.close();
  await evaluationQueue.close();
  await redis.quit();
  await redisPub.quit();
  await prisma.$disconnect();
  process.exit(0);
});
