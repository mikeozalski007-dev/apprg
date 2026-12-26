import type {} from "../_shared/ai-gateway/models.d.ts";
import { streamResponse } from "npm:@lovable.dev/ai-gateway@0.4.1";
import { cleanText, normalizeBirthDate } from "./helpers.ts";

export interface ExtractedData {
  full_name: string | null;
  birth_date: string | null;
  mother_name: string | null;
  birthplace: string | null;
}

export type DocSource = { kind: "pdf" | "image"; mime: string; bytes: Uint8Array };

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["full_name", "birth_date", "mother_name", "birthplace"],
  properties: {
    full_name: { type: ["string", "null"], description: "Nome completo do titular, exatamente como no documento." },
    birth_date: { type: ["string", "null"], description: "Data de nascimento no formato AAAA-MM-DD." },
    mother_name: { type: ["string", "null"], description: "Nome da mãe (filiação), exatamente como no documento." },
    birthplace: { type: ["string", "null"], description: "Naturalidade no formato CIDADE/UF, por exemplo SAO JOSE DO RIO PRETO/SP." },
  },
} as const;

const INSTRUCTIONS =
  "Você lê documentos brasileiros de identificação (RG digital ou CNH Náutica) e devolve apenas os dados que estão escritos neles. " +
  "Nunca invente: se um dado não aparece com clareza, devolva null. O nome do titular não é o nome da mãe nem o do pai. " +
  "A data de nascimento não é a data de emissão nem a de validade. Em \"Filiação\" aparecem pai e mãe: devolva só a mãe. " +
  "O documento pode estar torto, cortado, em foto de tela ou com mais de uma página; leia todas as páginas e imagens antes de responder. " +
  "Corrija apenas erros evidentes de leitura (letras trocadas); não complete nomes que estão incompletos.";

/** Reads the personal data printed on the document. Returns null when nothing could be read. */
export async function extractDocumentData(sources: DocSource[]): Promise<ExtractedData | null> {
  if (sources.length === 0) return null;

  const content = sources.map((s) =>
    s.kind === "pdf"
      ? { type: "input_file" as const, filename: "documento.pdf", file_data: `data:${s.mime};base64,${toBase64(s.bytes)}` }
      : { type: "input_image" as const, image_url: `data:${s.mime};base64,${toBase64(s.bytes)}`, detail: "high" as const }
  );

  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: INSTRUCTIONS,
    reasoning: { effort: "medium" },
    input: [{
      role: "user",
      content: [
        { type: "input_text", text: "Extraia nome completo, data de nascimento, nome da mãe e naturalidade deste documento." },
        ...content,
      ],
    }],
    text: { format: { type: "json_schema", name: "dados_documento", schema: SCHEMA as unknown as Record<string, unknown>, strict: true } },
  });

  let output = "";
  for await (const event of stream) {
    const e = event as { type: string; delta?: string; response?: { status?: string; output_text?: string } };
    if (e.type === "response.output_text.delta" && typeof e.delta === "string") output += e.delta;
    if (e.type === "response.completed" && typeof e.response?.output_text === "string" && e.response.output_text) {
      output = e.response.output_text;
    }
  }
  let parsed: Record<string, unknown> | null = null;
  try { parsed = JSON.parse(output); } catch {
    const m = output.match(/\{[\s\S]*\}/);
    if (m) { try { parsed = JSON.parse(m[0]); } catch { parsed = null; } }
  }
  if (!parsed) return null;

  return {
    full_name: cleanText(parsed.full_name),
    birth_date: normalizeBirthDate(parsed.birth_date),
    mother_name: cleanText(parsed.mother_name),
    birthplace: cleanText(parsed.birthplace),
  };
}
