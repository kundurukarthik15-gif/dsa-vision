import { Router, Request, Response } from "express";
import { z } from "zod";
import {
  detectLlmProvider,
  GeneratorValidationError,
  generateVisualizerConfig,
  listConfiguredLlmProviders,
  TraceInvariantError,
  type GeneratorDependencies,
} from "../generator/traceGenerator.js";

const GenerateRequestSchema = z.object({
  code: z.string().trim().min(1, "Code snippet is required.").max(20000),
  language: z.enum(["python", "javascript"]),
  provider: z
    .enum(["gemini", "openai", "anthropic", "grok", "groq", "deepseek", "fallback"])
    .optional(),
  instructions: z.string().trim().max(300).optional(),
});

const SUPPORTED_FALLBACKS = [
  "kadane",
  "max-element",
  "running-sum",
  "bubble-sort",
  "binary-search",
  "two-sum",
] as const;

export interface GeneratorRouterDeps {
  generateVisualizerConfig?: typeof generateVisualizerConfig;
  generatorDeps?: GeneratorDependencies;
}

export function createGeneratorRouter(deps: GeneratorRouterDeps = {}): Router {
  const router = Router();
  const generate = deps.generateVisualizerConfig ?? generateVisualizerConfig;

  router.get("/status", (_req: Request, res: Response) => {
    const env = deps.generatorDeps?.env ?? process.env;
    const availableProviders = listConfiguredLlmProviders(env);
    let activeProvider = null;
    try {
      activeProvider = detectLlmProvider(env)?.provider ?? null;
    } catch {
      activeProvider = null;
    }

    return res.status(200).json({
      llmEnabled: activeProvider !== null,
      provider: activeProvider,
      availableProviders,
      fallbacks: [...SUPPORTED_FALLBACKS],
    });
  });

  router.post("/generate", async (req: Request, res: Response) => {
    const parsedBody = GenerateRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Request must include non-empty 'code' and 'language' ('python' | 'javascript').",
        details: parsedBody.error.flatten(),
      });
    }

    try {
      const result = await generate(parsedBody.data, deps.generatorDeps);
      return res.status(200).json({ config: result.config });
    } catch (error) {
      if (error instanceof GeneratorValidationError) {
        const status = error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 400;
        return res.status(status).json({
          error: status === 422 ? "Unprocessable Entity" : "Bad Request",
          message: error.message,
          ...(error instanceof TraceInvariantError && error.errors.length > 0
            ? { details: error.errors }
            : {}),
        });
      }

      console.error("Failed to generate visualizer config:", error);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to generate visualizer configuration.",
      });
    }
  });

  return router;
}
