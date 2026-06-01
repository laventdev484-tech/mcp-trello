import { config as loadDotenv } from "dotenv";

loadDotenv();

export type AppConfig = {
  openAiApiKey: string;
  openAiModel: string;
  trelloApiKey: string;
  trelloToken: string;
  boardId: string;
  sourceListName: string;
  targetListName?: string;
  mcpCommand: string;
  mcpArgs: string[];
};

function required(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  }

  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

function readMcpArgs(): string[] {
  const args = optional("MCP_TRELLO_ARGS");

  if (!args) {
    return ["-y", "@delorenj/mcp-server-trello"];
  }

  return args.split(" ").filter(Boolean);
}

export function getConfig(): AppConfig {
  return {
    openAiApiKey: required("OPENAI_API_KEY"),
    openAiModel: optional("OPENAI_MODEL") ?? "gpt-4.1-mini",
    trelloApiKey: required("TRELLO_API_KEY"),
    trelloToken: required("TRELLO_TOKEN"),
    boardId: required("TRELLO_BOARD_ID"),
    sourceListName: optional("SOURCE_LIST_NAME") ?? "Entrada",
    targetListName: optional("TARGET_LIST_NAME"),
    mcpCommand: optional("MCP_TRELLO_COMMAND") ?? "npx",
    mcpArgs: readMcpArgs()
  };
}
