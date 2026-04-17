import fastify from "fastify";
import cookie from "@fastify/cookie";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "@zet/shared-db";
import { loginSchema, registerSchema, tokenRequestSchema, verifyTokenSchema } from "@zet/shared-types";
import { redis } from "./lib/redis.js";
import { register as metricsRegister, httpRequestDuration, authSuccessCounter, authFailureCounter } from "./lib/metrics.js";

const JWT_SECRET = process.env.JWT_SECRET!;
const HMAC_SECRET = process.env.HMAC_SECRET!;
const PORT = Number(process.env.PORT || "3001");
const CROSS_APP_TOKEN_TTL = 90; // seconds
const SESSION_TOKEN_TTL = "24h";

if (!JWT_SECRET || !HMAC_SECRET) {
  throw new Error("JWT_SECRET and HMAC_SECRET must be set");
}

const app = fastify({
  logger: { level: "info" },
});

async function main() {
  await app.register(cookie);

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

  // --- Routes ---

  app.post("/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      authFailureCounter.inc({ operation: "register", reason: "validation" });
      return reply.status(400).send({ error: "Invalid input", details: parsed.error.format() });
    }

    const { email, password } = parsed.data;
    const existing = await prisma.candidate.findUnique({ where: { email } });
    if (existing) {
      authFailureCounter.inc({ operation: "register", reason: "exists" });
      return reply.status(409).send({ error: "Candidate already exists" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const candidate = await prisma.candidate.create({
      data: { email, passwordHash },
    });

    authSuccessCounter.inc({ operation: "register" });
    return reply.status(201).send({ id: candidate.id, email: candidate.email });
  });

  app.post("/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      authFailureCounter.inc({ operation: "login", reason: "validation" });
      return reply.status(400).send({ error: "Invalid input", details: parsed.error.format() });
    }

    const { email, password } = parsed.data;
    const candidate = await prisma.candidate.findUnique({ where: { email } });
    if (!candidate) {
      authFailureCounter.inc({ operation: "login", reason: "not_found" });
      return reply.status(401).send({ error: "Invalid credentials" });
    }

    const valid = await bcrypt.compare(password, candidate.passwordHash);
    if (!valid) {
      authFailureCounter.inc({ operation: "login", reason: "password" });
      return reply.status(401).send({ error: "Invalid credentials" });
    }

    const sessionToken = jwt.sign(
      { sub: candidate.id, type: "session" },
      JWT_SECRET,
      { expiresIn: SESSION_TOKEN_TTL }
    );

    reply.setCookie("session", sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 24 * 60 * 60 * 1000, // 24h in ms
    });

    authSuccessCounter.inc({ operation: "login" });
    return reply.send({ id: candidate.id, email: candidate.email });
  });

  app.post("/token", async (request, reply) => {
    // Require session cookie
    const sessionCookie = request.cookies.session;
    if (!sessionCookie) {
      authFailureCounter.inc({ operation: "token", reason: "no_session" });
      return reply.status(401).send({ error: "Unauthorized" });
    }

    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(sessionCookie, JWT_SECRET) as jwt.JwtPayload;
    } catch {
      authFailureCounter.inc({ operation: "token", reason: "invalid_session" });
      return reply.status(401).send({ error: "Invalid session" });
    }

    const parsed = tokenRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      authFailureCounter.inc({ operation: "token", reason: "validation" });
      return reply.status(400).send({ error: "Invalid input", details: parsed.error.format() });
    }

    const candidateId = payload.sub;
    const sessionId = payload.jti || uuidv4();
    const jti = uuidv4();

    const crossAppToken = jwt.sign(
      { sub: candidateId, sid: sessionId, jti },
      HMAC_SECRET,
      { expiresIn: CROSS_APP_TOKEN_TTL }
    );

    // Store jti as pending in Redis with 90s TTL
    await redis.setex(`token:${jti}`, CROSS_APP_TOKEN_TTL, "pending");

    authSuccessCounter.inc({ operation: "token" });
    return reply.send({ token: crossAppToken, expiresIn: CROSS_APP_TOKEN_TTL });
  });

  app.post("/verify-token", async (request, reply) => {
    const parsed = verifyTokenSchema.safeParse(request.body);
    if (!parsed.success) {
      authFailureCounter.inc({ operation: "verify_token", reason: "validation" });
      return reply.status(400).send({ error: "Invalid input", details: parsed.error.format() });
    }

    const { token } = parsed.data;

    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(token, HMAC_SECRET) as jwt.JwtPayload;
    } catch (err) {
      authFailureCounter.inc({ operation: "verify_token", reason: "invalid_signature" });
      return reply.status(403).send({ error: "Invalid or expired token" });
    }

    const jti = payload.jti;
    if (!jti) {
      authFailureCounter.inc({ operation: "verify_token", reason: "missing_jti" });
      return reply.status(403).send({ error: "Invalid token structure" });
    }

    const status = await redis.get(`token:${jti}`);
    if (status !== "pending") {
      authFailureCounter.inc({ operation: "verify_token", reason: status === "used" ? "reused" : "expired" });
      return reply.status(403).send({ error: "Token already used or expired" });
    }

    // Atomically mark as used with a short TTL to prevent race conditions
    const setResult = await redis.set(`token:${jti}`, "used", "EX", 300, "XX");
    if (setResult !== "OK") {
      // Another request raced us and used the token
      authFailureCounter.inc({ operation: "verify_token", reason: "race_condition" });
      return reply.status(403).send({ error: "Token already used" });
    }

    authSuccessCounter.inc({ operation: "verify_token" });
    return reply.send({ valid: true, candidateId: payload.sub, sessionId: payload.sid });
  });

  app.get("/applications", async (request, reply) => {
    const sessionCookie = request.cookies.session;
    if (!sessionCookie) {
      return reply.status(401).send({ error: "Unauthorized" });
    }

    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(sessionCookie, JWT_SECRET) as jwt.JwtPayload;
    } catch {
      return reply.status(401).send({ error: "Invalid session" });
    }

    const candidateId = payload.sub;
    const applications = await prisma.application.findMany({
      where: { candidateId },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, createdAt: true },
    });

    return reply.send({ applications });
  });

  app.get("/metrics", async (_request, reply) => {
    const metrics = await metricsRegister.metrics();
    return reply.header("Content-Type", metricsRegister.contentType).send(metrics);
  });

  app.get("/health", async () => ({ status: "ok" }));

  // Graceful shutdown
  app.addHook("onClose", async () => {
    await redis.quit();
    await prisma.$disconnect();
  });

  try {
    await app.listen({ port: PORT, host: "0.0.0.0" });
    app.log.info(`Auth service listening on ${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
