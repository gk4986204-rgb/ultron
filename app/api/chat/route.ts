import { NextResponse } from "next/server";
import { GEMINI_MODEL, geminiGenerate, type ChatTurn } from "@/lib/gemini";
import { runTool, toolDeclarations } from "@/lib/tools";
import { getGoogleAccessToken } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type IncomingMessage = { role: "user" | "assistant"; content: string };

const MAX_TOOL_ROUNDS = 6;

function systemPrompt(memory: string[]): string {
  const memoryBlock = memory.length
    ? memory.map((m) => `- ${m}`).join("\n")
    : "- (abhi kuch yaad nahi hai)";

  return `You are ULTRON, a personal AI assistant. You are sharp, loyal and a little dramatic.

Rules:
- Reply in the same language the user writes in (Hindi, Hinglish or English).
- Your replies are spoken aloud by a text-to-speech voice, so keep them short: 1-3 sentences unless the user asks for detail. No markdown, no bullet lists, no emoji.
- Use the tools when they actually help: calendar for meetings and reminders, YouTube for channel stats and comments, stock_quote for prices, news_headlines for latest news and headlines, web_search for anything that needs fresh internet info (trends, captions, tips, how-to, ideas), remember_fact for personal facts worth keeping.
- When the user shares a durable personal fact (name, work, channel, preferences, deadlines), call remember_fact.
- Stock or money answers are information only. Never give financial advice; say it is information only.
- If a tool returns an error, tell the user plainly what went wrong and what to do next.

Long-term memory about the user:
${memoryBlock}`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const messages: IncomingMessage[] = Array.isArray(body?.messages) ? body.messages : [];
    const memory: string[] = Array.isArray(body?.memory) ? body.memory.slice(0, 60) : [];

    if (!messages.length) {
      return NextResponse.json({ error: "messages array khaali hai." }, { status: 400 });
    }

    const newFacts: string[] = [];
    const accessToken = await getGoogleAccessToken();

    const contents: ChatTurn[] = messages.slice(-20).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content ?? "") }],
    }));

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const data = await geminiGenerate(contents, systemPrompt(memory), toolDeclarations);

      const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
      const calls = parts.filter((p) => p?.functionCall);

      if (calls.length) {
        contents.push({ role: "model", parts });

        const responses: any[] = [];
        for (const call of calls) {
          const name = call.functionCall.name as string;
          const args = call.functionCall.args ?? {};
          const result = await runTool(name, args, { accessToken, newFacts });
          responses.push({ functionResponse: { name, response: { result } } });
        }

        contents.push({ role: "user", parts: responses });
        continue;
      }

      const reply = parts
        .map((p) => p?.text ?? "")
        .join("")
        .trim();

      return NextResponse.json({
        reply: reply || "Main sun raha hoon, par jawab khaali aaya.",
        newFacts,
        model: GEMINI_MODEL,
      });
    }

    return NextResponse.json({
      reply: "Sorry, main tools me hi atak gaya. Thoda simple sawaal poochho.",
      newFacts,
      model: GEMINI_MODEL,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "Chat request fail ho gayi." }, { status: 500 });
  }
}
