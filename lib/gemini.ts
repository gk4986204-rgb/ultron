// Gemini REST helper — koi SDK nahi, seedha fetch.

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const BASE = "https://generativelanguage.googleapis.com/v1beta";

export type ChatTurn = { role: "user" | "model"; parts: unknown[] };

export type ToolDecl = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export async function geminiGenerate(
  contents: ChatTurn[],
  systemInstruction: string,
  tools: ToolDecl[],
): Promise<any> {
  const key = process.env.GEMINI_KEY;
  if (!key) {
    throw new Error("GEMINI_KEY env me nahi hai. Google AI Studio se key banao aur Vercel env me daalo.");
  }

  const res = await fetch(`${BASE}/models/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify({
      contents,
      systemInstruction: { parts: [{ text: systemInstruction }] },
      tools: [{ functionDeclarations: tools }],
      generationConfig: { temperature: 0.7 },
    }),
  });

  const raw = await res.text();

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        `Gemini 404: model "${GEMINI_MODEL}" is key ke liye nahi mila. ` +
          `Apni key ke models dekho: ${BASE}/models?pageSize=1000 (header x-goog-api-key) ` +
          `aur jo naam mile use GEMINI_MODEL env me daalo. Google ka jawab: ${raw.slice(0, 300)}`,
      );
    }
    throw new Error(`Gemini ${res.status}: ${raw.slice(0, 400)}`);
  }

  return JSON.parse(raw);
}
