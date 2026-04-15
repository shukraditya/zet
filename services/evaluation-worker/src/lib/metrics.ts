import { Registry, Histogram, Counter } from "prom-client";

export const register = new Registry();

export const jobProcessingDuration = new Histogram({
  name: "evaluation_job_duration_ms",
  help: "Duration of evaluation job processing in ms",
  buckets: [10, 50, 100, 200, 500, 1000],
  registers: [register],
});

export const jobSuccessCounter = new Counter({
  name: "evaluation_job_success_total",
  help: "Total successful evaluation jobs",
  registers: [register],
});

export const jobFailureCounter = new Counter({
  name: "evaluation_job_failure_total",
  help: "Total failed evaluation jobs",
  registers: [register],
});
