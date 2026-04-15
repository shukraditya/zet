import { Registry, Histogram, Counter } from "prom-client";

export const register = new Registry();

export const httpRequestDuration = new Histogram({
  name: "auth_http_request_duration_ms",
  help: "Duration of HTTP requests in ms",
  labelNames: ["method", "route", "status_code"],
  buckets: [10, 50, 100, 200, 500, 1000],
  registers: [register],
});

export const authSuccessCounter = new Counter({
  name: "auth_success_total",
  help: "Total successful auth operations",
  labelNames: ["operation"],
  registers: [register],
});

export const authFailureCounter = new Counter({
  name: "auth_failure_total",
  help: "Total failed auth operations",
  labelNames: ["operation", "reason"],
  registers: [register],
});
