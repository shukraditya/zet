import { Queue } from "bullmq";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

let evaluationQueue: Queue | null = null;

function getQueue() {
  if (!evaluationQueue) {
    evaluationQueue = new Queue("evaluation", {
      connection: {
        url: redisUrl,
      },
    });
  }
  return evaluationQueue;
}

export async function enqueueEvaluation(responseId: string, applicationId: string) {
  const queue = getQueue();
  await queue.add(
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
