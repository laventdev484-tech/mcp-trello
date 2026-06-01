export type CardInput = {
  name: string;
  desc?: string;
};

export type RefineCardOptions = {
  apiKey: string;
  model: string;
  prompt: string;
};

type OpenAiTextContent = {
  type?: string;
  text?: string;
};

type OpenAiOutputItem = {
  content?: OpenAiTextContent[];
};

type OpenAiResponse = {
  output_text?: string;
  output?: OpenAiOutputItem[];
};

export async function refineCard(card: CardInput, options: RefineCardOptions): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: options.model,
      temperature: 0.2,
      input: [
        {
          role: "system",
          content: options.prompt
        },
        {
          role: "user",
          content: buildCardPrompt(card)
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`Falha ao refinar card via LLM: ${response.status} ${await response.text()}`);
  }

  const data = (await response.json()) as OpenAiResponse;
  const text = extractText(data).trim();

  if (!text) {
    throw new Error("A LLM retornou uma resposta vazia.");
  }

  return text;
}

function buildCardPrompt(card: CardInput): string {
  return [
    "Refine o card abaixo mantendo o idioma original quando possível.",
    "",
    `Título: ${card.name}`,
    "",
    "Descrição atual:",
    card.desc?.trim() || "(sem descrição)"
  ].join("\n");
}

function extractText(data: OpenAiResponse): string {
  if (data.output_text) {
    return data.output_text;
  }

  return (data.output ?? [])
    .flatMap((item) => item.content ?? [])
    .map((content) => content.text ?? "")
    .join("\n");
}
