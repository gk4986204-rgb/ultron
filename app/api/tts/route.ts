import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const text = String(body?.text ?? "").trim();

    if (!text) {
      return NextResponse.json({ error: "text khaali hai." }, { status: 400 });
    }

    const key = process.env.ELEVENLABS_KEY;
    const voiceId = process.env.VOICE_ID;

    if (!key || !voiceId) {
      return NextResponse.json(
        { error: "ELEVENLABS_KEY ya VOICE_ID env me nahi hai." },
        { status: 503 },
      );
    }

    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2",
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      return NextResponse.json(
        { error: `ElevenLabs ${res.status}: ${detail.slice(0, 300)}` },
        { status: 502 },
      );
    }

    const audio = await res.arrayBuffer();
    return new Response(audio, {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "TTS fail ho gaya." }, { status: 500 });
  }
}
