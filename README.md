# Trello MCP Agent

MVP em Node.js + TypeScript para refinar cards técnicos do Trello usando um servidor MCP do Trello e uma LLM.

O projeto é propositalmente simples: não possui frontend, banco, filas, autenticação própria, arquitetura enterprise ou padrões desnecessários.

## O que o agente faz

Ao executar `npm run refine`, o fluxo é:

1. Conecta no Trello via MCP usando `@delorenj/mcp-server-trello`.
2. Lê as listas do board configurado.
3. Busca os cards da lista `Entrada` ou da lista definida em `SOURCE_LIST_NAME`.
4. Envia título e descrição de cada card para a LLM.
5. Atualiza a descrição do próprio card com um refinamento técnico.
6. Se `TARGET_LIST_NAME` estiver definido, move o card para essa lista.

A descrição refinada segue este formato:

```md
# Contexto

# Objetivo

# Escopo

# Checklist

# Critérios de aceite

# Riscos
```

## Requisitos

- Node.js 22+
- npm
- Credenciais do Trello
- Chave de API da OpenAI

## Instalação

```bash
npm install
cp .env.example .env
```

Edite o arquivo `.env` com suas credenciais.

## Configuração do `.env`

```env
# OpenAI
OPENAI_API_KEY=sk-your-openai-api-key
OPENAI_MODEL=gpt-4.1-mini

# Trello
TRELLO_API_KEY=your-trello-api-key
TRELLO_TOKEN=your-trello-token
TRELLO_BOARD_ID=your-board-id

# Listas
SOURCE_LIST_NAME=Entrada
# TARGET_LIST_NAME=Refinado

# MCP Trello Server (@delorenj/mcp-server-trello)
MCP_TRELLO_COMMAND=npx
MCP_TRELLO_ARGS=-y @delorenj/mcp-server-trello
```

### Variáveis obrigatórias

| Variável | Descrição |
| --- | --- |
| `OPENAI_API_KEY` | Chave usada para chamar a LLM. |
| `TRELLO_API_KEY` | API key do Trello. |
| `TRELLO_TOKEN` | Token do Trello. |
| `TRELLO_BOARD_ID` | ID do board onde estão as listas e cards. |

### Variáveis opcionais

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `OPENAI_MODEL` | `gpt-4.1-mini` | Modelo usado no refinamento. |
| `SOURCE_LIST_NAME` | `Entrada` | Nome da lista de origem dos cards. |
| `TARGET_LIST_NAME` | vazio | Nome da lista para onde o card será movido após o refinamento. |
| `MCP_TRELLO_COMMAND` | `npx` | Comando usado para iniciar o Trello MCP Server. |
| `MCP_TRELLO_ARGS` | `-y @delorenj/mcp-server-trello` | Argumentos do comando MCP. |

## Configuração do MCP

O arquivo `mcp.json` configura o servidor Trello MCP:

```json
{
  "mcpServers": {
    "trello": {
      "command": "npx",
      "args": ["-y", "@delorenj/mcp-server-trello"],
      "env": {
        "TRELLO_API_KEY": "${TRELLO_API_KEY}",
        "TRELLO_TOKEN": "${TRELLO_TOKEN}",
        "TRELLO_BOARD_ID": "${TRELLO_BOARD_ID}"
      }
    }
  }
}
```

O agente também inicia esse mesmo servidor programaticamente via stdio, usando as variáveis `MCP_TRELLO_COMMAND` e `MCP_TRELLO_ARGS`.

## Comandos disponíveis

### Validar conexão com Trello

```bash
npm run validate:trello
```

Esse comando valida a etapa operacional mínima:

- listar boards;
- listar listas do board;
- listar cards da lista de entrada.

### Refinar cards

```bash
npm run refine
```

Esse comando lê os cards da lista de origem, gera a descrição refinada via LLM, atualiza os cards no Trello e opcionalmente move os cards para a lista destino.

## Prompt de refinamento

O prompt usado pela LLM fica em:

```text
src/prompts/refine-task.md
```

Edite esse arquivo se quiser ajustar o formato ou o nível de detalhe do refinamento.

## Estrutura

```text
trello-mcp-agent/
├─ src/
│  ├─ prompts/
│  │  └─ refine-task.md
│  ├─ services/
│  │  └─ card-refiner.ts
│  ├─ index.ts
│  └─ config.ts
├─ .env.example
├─ README.md
├─ package.json
└─ mcp.json
```

## Observações

- O refinamento sobrescreve a descrição atual do card.
- Teste primeiro com um board/lista de baixa criticidade.
- Se `TARGET_LIST_NAME` estiver preenchido, a lista precisa existir no mesmo board.
