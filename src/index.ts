import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getConfig, type AppConfig } from "./config.js";
import { refineCard } from "./services/card-refiner.js";

type JsonRpcResponse = {
  id?: number;
  result?: unknown;
  error?: { message?: string; code?: number; data?: unknown };
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

type TrelloList = {
  id: string;
  name: string;
};

type TrelloCard = {
  id: string;
  name: string;
  desc?: string;
  description?: string;
};

class McpClient {
  private nextId = 1;
  private buffer = "";
  private readonly pending = new Map<number, PendingRequest>();
  private readonly child: McpProcess;

  constructor(config: AppConfig) {
    this.child = spawn(config.mcpCommand, config.mcpArgs, {
      env: {
        ...process.env,
        TRELLO_API_KEY: config.trelloApiKey,
        TRELLO_TOKEN: config.trelloToken,
        TRELLO_BOARD_ID: config.boardId
      },
      stdio: ["pipe", "pipe", "pipe"]
    });

    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk: string) => this.onData(chunk));
    this.child.stderr.setEncoding("utf8");
    this.child.stderr.on("data", (chunk: string) => process.stderr.write(`[trello-mcp] ${chunk}`));
    this.child.on("exit", (code: number | null) => this.rejectAll(new Error(`Servidor MCP Trello finalizado com código ${code}`)));
  }

  async start(): Promise<void> {
    await this.request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: {
        name: "trello-mcp-agent",
        version: "0.1.0"
      }
    });

    this.notify("notifications/initialized", {});
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    return this.request("tools/call", {
      name,
      arguments: args
    });
  }

  close(): void {
    this.child.kill();
  }

  private request(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = this.nextId++;
    const payload = { jsonrpc: "2.0", id, method, params };

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.child.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  }

  private notify(method: string, params: Record<string, unknown>): void {
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
  }

  private onData(chunk: string): void {
    this.buffer += chunk;

    for (;;) {
      const lineBreak = this.buffer.indexOf("\n");

      if (lineBreak === -1) {
        return;
      }

      const line = this.buffer.slice(0, lineBreak).trim();
      this.buffer = this.buffer.slice(lineBreak + 1);

      if (line) {
        this.handleLine(line);
      }
    }
  }

  private handleLine(line: string): void {
    const message = JSON.parse(line) as JsonRpcResponse;

    if (message.id === undefined) {
      return;
    }

    const pending = this.pending.get(message.id);

    if (!pending) {
      return;
    }

    this.pending.delete(message.id);

    if (message.error) {
      pending.reject(new Error(message.error.message ?? `Erro MCP ${message.error.code}`));
      return;
    }

    pending.resolve(message.result);
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }

    this.pending.clear();
  }
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? "refine";
  const config = getConfig();
  const client = new McpClient(config);

  await client.start();

  try {
    if (command === "validate") {
      await validateTrello(client, config);
      return;
    }

    if (command !== "refine") {
      throw new Error(`Comando desconhecido: ${command}`);
    }

    await runRefinement(client, config);
  } finally {
    client.close();
  }
}

async function validateTrello(client: McpClient, config: AppConfig): Promise<void> {
  const boards = await client.callTool("list_boards");
  const lists = await getLists(client, config.boardId);
  const sourceList = findListByName(lists, config.sourceListName);
  const cards = await getCards(client, config.boardId, sourceList.id);

  console.log(`Boards encontrados: ${countItems(readToolData(boards))}`);
  console.log(`Listas encontradas no board: ${lists.length}`);
  console.log(`Cards encontrados em "${sourceList.name}": ${cards.length}`);
}

async function runRefinement(client: McpClient, config: AppConfig): Promise<void> {
  const prompt = await readPrompt();
  const lists = await getLists(client, config.boardId);
  const sourceList = findListByName(lists, config.sourceListName);
  const targetList = config.targetListName ? findListByName(lists, config.targetListName) : undefined;
  const cards = await getCards(client, config.boardId, sourceList.id);

  console.log(`Refinando ${cards.length} card(s) da lista "${sourceList.name}".`);

  for (const card of cards) {
    console.log(`- Refinando: ${card.name}`);
    const description = await refineCard(
      { name: card.name, desc: card.desc ?? card.description },
      { apiKey: config.openAiApiKey, model: config.openAiModel, prompt }
    );

    await client.callTool("update_card_details", {
      boardId: config.boardId,
      cardId: card.id,
      description
    });

    if (targetList) {
      await client.callTool("move_card", {
        boardId: config.boardId,
        cardId: card.id,
        listId: targetList.id
      });
    }
  }

  console.log("Refinamento concluído.");
}

async function getLists(client: McpClient, boardId: string): Promise<TrelloList[]> {
  const result = await client.callTool("get_lists", { boardId });
  return readToolData(result) as TrelloList[];
}

async function getCards(client: McpClient, boardId: string, listId: string): Promise<TrelloCard[]> {
  const result = await client.callTool("get_cards_by_list_id", { boardId, listId });
  return readToolData(result) as TrelloCard[];
}

function findListByName(lists: TrelloList[], name: string): TrelloList {
  const list = lists.find((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase());

  if (!list) {
    throw new Error(`Lista "${name}" não encontrada.`);
  }

  return list;
}

function readToolData(result: unknown): unknown {
  const content = (result as { content?: Array<{ type?: string; text?: string }> }).content;

  if (!content?.length) {
    return result;
  }

  const text = content.map((item) => item.text ?? "").join("\n").trim();

  if (!text) {
    return [];
  }

  return parseMaybeJson(text);
}

function parseMaybeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function countItems(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

async function readPrompt(): Promise<string> {
  return readFile(join(process.cwd(), "src", "prompts", "refine-task.md"), "utf8");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
