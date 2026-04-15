import { Queue } from "bullmq";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

export const evaluationQueue = new Queue("evaluation", {
  connection: {
    url: redisUrl,
  },
});

export async function enqueueEvaluation(responseId: string, applicationId: string) {
  await evaluationQueue.add(
    "evaluate",
    { responseId, applicationId },
    {
      jobId: responseId, // idempotency key
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
    }
  );
}
