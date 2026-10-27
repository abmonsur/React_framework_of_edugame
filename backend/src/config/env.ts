import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8000),
  PERSISTENCE_DRIVER: z.enum(["json", "postgres"]).default("json"),
  DATABASE_URL: z.string().min(1).optional(),
  FRONTEND_ORIGIN: z.string().default("http://localhost:5173"),
  IMPORT_LEGACY_STORE: z.string().default("true").transform((value) => value === "true"),
  LEGACY_STORE_PATH: z.string().optional(),
  LOCAL_STORE_PATH: z.string().optional(),
});

export type Environment = z.infer<typeof schema>;
export function readEnvironment(source: NodeJS.ProcessEnv = process.env): Environment {
  return schema.parse(source);
}
