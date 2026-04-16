import fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import proxy from "@fastify/http-proxy";
import { prisma } from "@zet/shared-db";
import { redis, redisSub } from "./lib/redis.js";
import {
  register as metricsRegister,
  httpRequestDuration,
  sseConnectionsCounter,
  sseMessagesCounter,
} from "./lib/metrics.js";

const PORT = Number(process.env.PORT || "3000");
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:3001";

const app = fastify({
  logger: { level: "info" },
  genReqId: () => `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
});

async function main() {
  await app.register(cors, {
    origin: [
      "http://localhost:4001",
      "http://localhost:4002",
      "http://localhost:4003",
    ],
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
    redis: redis,
  });

  // Request timing hook
  app.addHook("onResponse", async (request, reply) => {
    const duration = reply.elapsedTime;
    httpRequestDuration.observe(
      {
        method: request.method,
        route: request.routeOptions.url || "unknown",
        status_code: reply.statusCode.toString(),
      },
      duration
    );
  });

  // --- Proxy: Auth Service ---
  await app.register(proxy, {
    upstream: AUTH_SERVICE_URL,
    prefix: "/auth",
    rewritePrefix: "/",
  });

// --- SSE Endpoint ---
const clients = new Set<import("fastify").FastifyReply>();

redisSub.subscribe("channel:evaluations").catch((err) => {
  app.log.error("Failed to subscribe to Redis channel:", err);
});

redisSub.on("message", (_channel, message) => {
  const data = `data: ${message}\n\n`;
  for (const client of clients) {
    try {
      client.raw.write(data);
      sseMessagesCounter.inc();
    } catch (err) {
      app.log.error({ err }, "Failed to write to SSE client");
      clients.delete(client);
    }
  }
});

app.get("/api/sse", async (request, reply) => {
  const origin = request.headers.origin || "";
  const allowedOrigins = ["http://localhost:4001", "http://localhost:4002", "http://localhost:4003"];
  const corsOrigin = allowedOrigins.includes(origin) ? origin : "";

  reply.hijack();
  reply.raw.writeHead(200, {
    ...(corsOrigin ? { "Access-Control-Allow-Origin": corsOrigin, "Access-Control-Allow-Credentials": "true" } : {}),
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  reply.raw.write(`data: ${JSON.stringify({ type: "CONNECTED" })}\n\n`);

  clients.add(reply);
  sseConnectionsCounter.inc();

  const cleanup = () => {
    clients.delete(reply);
  };

  request.raw.on("close", cleanup);
  request.socket.on("end", cleanup);
  request.socket.on("error", cleanup);
});

// --- Candidates API ---
app.get("/api/candidates", async (_request, reply) => {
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

  const candidates = applications.map((app) => ({
    id: app.candidate.id,
    email: app.candidate.email,
    applicationId: app.id,
    status: app.status,
    scorePercent: app.scores[0]?.scorePercent ?? null,
    evaluatedAt: app.scores[0]?.evaluatedAt?.toISOString() ?? null,
    createdAt: app.createdAt.toISOString(),
  }));

  const counts = {
    applied: applications.filter((a) => a.status === "APPLIED").length,
    attempted: applications.filter((a) => a.status === "ATTEMPTED").length,
    evaluated: applications.filter((a) => a.status === "EVALUATED").length,
  };

  return reply.send({ candidates, counts });
});

// --- Metrics & Health ---
app.get("/metrics", async (_request, reply) => {
  const metrics = await metricsRegister.metrics();
  return reply.header("Content-Type", metricsRegister.contentType).send(metrics);
});

app.get("/health", async () => ({ status: "ok" }));

// Graceful shutdown
app.addHook("onClose", async () => {
  await redisSub.quit();
  await prisma.$disconnect();
});

try {
  await app.listen({ port: PORT, host: "0.0.0.0" });
  app.log.info(`API Gateway listening on ${PORT}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
}

main();
