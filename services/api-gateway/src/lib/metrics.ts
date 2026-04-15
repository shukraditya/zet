import { Registry, Histogram, Counter } from "prom-client";

export const register = new Registry();

export const httpRequestDuration = new Histogram({
  name: "gateway_http_request_duration_ms",
  help: "Duration of HTTP requests in ms",
  labelNames: ["method", "route", "status_code"],
  buckets: [10, 50, 100, 200, 500, 1000],
  registers: [register],
});

export const sseConnectionsCounter = new Counter({
  name: "gateway_sse_connections_total",
  help: "Total SSE connections established",
  registers: [register],
});

export const sseMessagesCounter = new Counter({
  name: "gateway_sse_messages_total",
  help: "Total SSE messages broadcast",
  registers: [register],
});
