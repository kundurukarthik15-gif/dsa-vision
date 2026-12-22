import { Router, Request, Response } from "express";
import { z } from "zod";
import { AnalysisSchema, SupportedCodeLanguageSchema } from "../../../shared/analysisSchema.js";
import { chatWithCoDeveloper } from "../assistant/coDeveloper.js";
import type { GeneratorDependencies } from "../generator/traceGenerator.js";

const AssistantRequestSchema = z.object({
  code: z.string().trim().min(1, "Code snippet is required.").max(20000),
  language: SupportedCodeLanguageSchema,
  question: z.string().trim().min(1, "Question is required.").max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional(),
  analysis: AnalysisSchema.optional(),
  currentStep: z
    .object({
      index: z.number().int().min(0),
      totalSteps: z.number().int().positive(),
      line: z.number().int().positive(),
      title: z.string().max(120),
      explanation: z.string().max(800),
      vars: z.record(z.string(), z.union([z.number(), z.null()])),
    })
    .optional(),
});

export interface AssistantRouterDeps {
  chatWithCoDeveloper?: typeof chatWithCoDeveloper;
  generatorDeps?: GeneratorDependencies;
}

export function createAssistantRouter(deps: AssistantRouterDeps = {}): Router {
  const router = Router();
  const runChat = deps.chatWithCoDeveloper ?? chatWithCoDeveloper;

  router.post("/chat", async (req: Request, res: Response) => {
    const parsed = AssistantRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Request must include code, valid language, and question.",
        details: parsed.error.flatten(),
      });
    }

    try {
      const result = await runChat(parsed.data, deps.generatorDeps);
      return res.status(200).json(result);
    } catch (err) {
      console.error("Failed to process assistant chat:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to answer co-developer question.",
      });
    }
  });

  return router;
}
