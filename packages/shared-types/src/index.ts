import { z } from "zod";

// Auth schemas
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const tokenRequestSchema = z.object({
  applicationId: z.string().uuid(),
});

export const verifyTokenSchema = z.object({
  token: z.string(),
});

// Assessment schemas
export const answerSchema = z.object({
  questionId: z.string().uuid(),
  selectedOptionIndex: z.number().int().min(0),
});

export const submitAssessmentSchema = z.object({
  applicationId: z.string().uuid(),
  answers: z.array(answerSchema),
});

// SSE event schema
export const sseEventSchema = z.object({
  type: z.literal("EVALUATION_COMPLETE"),
  applicationId: z.string().uuid(),
});

// Types
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type TokenRequestInput = z.infer<typeof tokenRequestSchema>;
export type VerifyTokenInput = z.infer<typeof verifyTokenSchema>;
export type AnswerInput = z.infer<typeof answerSchema>;
export type SubmitAssessmentInput = z.infer<typeof submitAssessmentSchema>;
export type SSEEvent = z.infer<typeof sseEventSchema>;
