declare const process: {
  env: Record<string, string | undefined>;
  argv: string[];
  cwd(): string;
  stderr: { write(chunk: string): void };
  exitCode?: number;
};

declare module "node:child_process" {
  export function spawn(command: string, args: string[], options: Record<string, unknown>): import("node:child_process").McpProcess;
  export interface McpProcess {
    stdin: { write(chunk: string): void };
    stdout: {
      setEncoding(encoding: string): void;
      on(event: "data", listener: (chunk: string) => void): void;
    };
    stderr: {
      setEncoding(encoding: string): void;
      on(event: "data", listener: (chunk: string) => void): void;
    };
    on(event: "exit", listener: (code: number | null) => void): void;
    kill(): void;
  }
}

declare type McpProcess = import("node:child_process").McpProcess;

declare module "node:fs/promises" {
  export function readFile(path: string, encoding: string): Promise<string>;
}

declare module "node:path" {
  export function join(...paths: string[]): string;
}
