import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  getCatalogTopic,
  listCatalog,
} from "../catalog/algorithmCatalog.js";
import {
  generateVisualizerConfig,
  GeneratorValidationError,
  type GeneratorDependencies,
} from "../generator/traceGenerator.js";

const GenerateBodySchema = z.object({
  language: z.enum(["python", "javascript"]).optional(),
  instructions: z.string().max(300).optional(),
  code: z.string().max(20000).optional(),
});

export interface CatalogRouterDeps {
  generateVisualizerConfig?: typeof generateVisualizerConfig;
  generatorDeps?: GeneratorDependencies;
}

export function createCatalogRouter(deps: CatalogRouterDeps = {}): Router {
  const router = Router();
  const runGenerate = deps.generateVisualizerConfig ?? generateVisualizerConfig;

  router.get("/", (req: Request, res: Response) => {
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const pattern = typeof req.query.pattern === "string" ? req.query.pattern : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const difficulty =
      typeof req.query.difficulty === "string" ? req.query.difficulty : undefined;

    const catalog = listCatalog({ category, pattern, search, difficulty });
    return res.status(200).json(catalog);
  });

  router.get("/:slug", (req: Request, res: Response) => {
    const rawSlug = req.params.slug;
    const slug = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug;
    const topic = slug ? getCatalogTopic(slug) : null;

    if (!topic) {
      return res.status(404).json({
        error: "Not Found",
        message: `Catalog topic "${slug ?? ""}" was not found.`,
      });
    }

    return res.status(200).json({ topic });
  });

  router.post("/:slug/generate", async (req: Request, res: Response) => {
    const rawSlug = req.params.slug;
    const slug = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug;
    const topic = slug ? getCatalogTopic(slug) : null;

    if (!topic) {
      return res.status(404).json({
        error: "Not Found",
        message: `Catalog topic "${slug ?? ""}" was not found.`,
      });
    }

    const parsedBody = GenerateBodySchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Invalid catalog generate request body.",
      });
    }

    const language = parsedBody.data.language ?? "python";
    const code = parsedBody.data.code?.trim() || topic.sampleCode[language];
    const instructions = parsedBody.data.instructions ?? topic.instructions;

    try {
      const result = await runGenerate(
        {
          code,
          language,
          ...(instructions ? { instructions } : {}),
        },
        deps.generatorDeps
      );
      return res.status(200).json({
        topic: {
          slug: topic.slug,
          title: topic.title,
          category: topic.category,
          pattern: topic.pattern,
        },
        config: result.config,
        mode: result.mode,
      });
    } catch (err) {
      if (err instanceof GeneratorValidationError) {
        return res.status(err.statusCode).json({
          error: "Validation Error",
          message: err.message,
        });
      }
      console.error(`Failed generating visualizer for catalog slug "${slug}":`, err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to generate visualizer for catalog topic.",
      });
    }
  });

  return router;
}
