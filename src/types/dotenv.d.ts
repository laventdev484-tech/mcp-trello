declare module "dotenv" {
  export interface DotenvConfigOutput {
    parsed?: Record<string, string>;
    error?: Error;
  }

  export function config(options?: { path?: string; override?: boolean }): DotenvConfigOutput;
}
