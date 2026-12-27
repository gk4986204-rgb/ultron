"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };

const MEM_KEY = "ultron_memory_v1";
const CHAT_KEY = "ultron_chat_v1";
const BUILD_STAMP = "v1.0.0 · 2026-12-27";

type AnySpeechRecognition = any;

function getRecognition(): AnySpeechRecognition | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export default function UltronApp() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [memory, setMemory] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [wakeOn, setWakeOn] = useState(false);
  const [error, setError] = useState("");
  const [google, setGoogle] = useState<{ configured: boolean; connected: boolean } | null>(null);
  const [showMemory, setShowMemory] = useState(false);

  const loadedRef = useRef(false);
  const recogRef = useRef<AnySpeechRecognition | null>(null);
  const wakeRef = useRef<AnySpeechRecognition | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // ---- load / save local state ----
  useEffect(() => {
    try {
      const m = JSON.parse(localStorage.getItem(MEM_KEY) || "[]");
      if (Array.isArray(m)) setMemory(m.filter((x) => typeof x === "string"));
      const c = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]");
      if (Array.isArray(c)) setMessages(c);
    } catch {
      // kharab data ho to ignore
    }
    loadedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const g = params.get("google");
    if (g === "connected") setError("");
    if (g === "error") setError(`Google connect nahi hua: ${params.get("msg") ?? "unknown error"}`);
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    try {
      localStorage.setItem(MEM_KEY, JSON.stringify(memory));
    } catch {}
  }, [memory]);

  useEffect(() => {
    if (!loadedRef.current) return;
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-40)));
    } catch {}
  }, [messages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    fetch("/api/google/status")
      .then((r) => r.json())
      .then((d) => setGoogle(d))
      .catch(() => setGoogle({ configured: false, connected: false }));
  }, []);

  // ---- voice out ----
  const fallbackSpeak = useCallback((text: string) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-IN";
    setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  }, []);

  const speak = useCallback(
    async (text: string) => {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!res.ok) {
          fallbackSpeak(text);
          return;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        setSpeaking(true);
        audio.onended = () => {
          setSpeaking(false);
          URL.revokeObjectURL(url);
        };
        audio.onerror = () => {
          setSpeaking(false);
          fallbackSpeak(text);
        };
        await audio.play();
      } catch {
        fallbackSpeak(text);
      }
    },
    [fallbackSpeak],
  );

  // ---- chat ----
  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;

      setError("");
      setInput("");

      const next: Msg[] = [...messages, { role: "user", content: text }];
      setMessages(next);
      setBusy(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: next.slice(-20), memory }),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data?.error || `Server error ${res.status}`);
        }

        setMessages([...next, { role: "assistant", content: data.reply }]);

        if (Array.isArray(data.newFacts) && data.newFacts.length) {
          setMemory((m) => Array.from(new Set([...m, ...data.newFacts])).slice(-60));
        }

        speak(data.reply);
      } catch (e: any) {
        setError(e?.message || "Kuch galat ho gaya.");
      } finally {
        setBusy(false);
      }
    },
    [busy, messages, memory, speak],
  );

  // ---- voice in ----
  const startListening = useCallback(() => {
    const SR = getRecognition();
    if (!SR) {
      setError("Is browser me speech recognition nahi hai. Type karke baat karo.");
      return;
    }

    try {
      recogRef.current?.stop?.();
    } catch {}

    const r = new SR();
    r.lang = "en-IN";
    r.interimResults = false;
    r.maxAlternatives = 1;

    r.onresult = (e: any) => {
      const text = e.results?.[0]?.[0]?.transcript ?? "";
      setListening(false);
      if (text) send(text);
    };
    r.onerror = (e: any) => {
      setListening(false);
      setError(`Mic error: ${e?.error ?? "unknown"}`);
    };
    r.onend = () => setListening(false);

    recogRef.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [send]);

  // ---- "Hey Ultron" wake word ----
  useEffect(() => {
    if (!wakeOn) {
      try {
        wakeRef.current?.stop?.();
      } catch {}
      wakeRef.current = null;
      return;
    }

    const SR = getRecognition();
    if (!SR) {
      setError("Wake word ke liye browser speech recognition chahiye.");
      setWakeOn(false);
      return;
    }

    let stopped = false;
    const r = new SR();
    r.lang = "en-IN";
    r.continuous = true;
    r.interimResults = true;

    r.onresult = (e: any) => {
      const last = e.results?.[e.results.length - 1]?.[0]?.transcript?.toLowerCase?.() ?? "";
      if (last.includes("hey ultron") || last.includes("ultron")) {
        try {
          r.stop();
        } catch {}
        startListening();
      }
    };
    r.onend = () => {
      if (!stopped) {
        try {
          r.start();
        } catch {}
      }
    };
    r.onerror = () => {
      // "no-speech" aam hai, chalta rahe
    };

    wakeRef.current = r;
    try {
      r.start();
    } catch {}

    return () => {
      stopped = true;
      try {
        r.stop();
      } catch {}
    };
  }, [wakeOn, startListening]);

  useEffect(() => {
    return () => {
      try {
        audioRef.current?.pause();
      } catch {}
    };
  }, []);

  const state = speaking ? "speaking" : listening ? "listening" : busy ? "thinking" : "ready";

  return (
    <div className="wrap">
      <div className="topbar">
        <span className="brand">ULTRON</span>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className={`ghost${wakeOn ? " on" : ""}`}
            onClick={() => setWakeOn((v) => !v)}
            title="Hey Ultron wake word"
          >
            {wakeOn ? "Hey Ultron ON" : "Hey Ultron OFF"}
          </button>
          <a
            className="ghost"
            href="/api/google/auth"
            style={{ textDecoration: "none" }}
          >
            {google?.connected ? "Google ✓" : "Connect Google"}
          </a>
        </div>
      </div>

      <div className="core-wrap">
        <div className={`core ${speaking ? "speaking" : ""} ${listening ? "listening" : ""}`} />
        <div className="state">{state}</div>
      </div>

      <div className="chat">
        {messages.length === 0 && (
          <div className="msg assistant">
            Ultron online. Bolo &ldquo;Hey Ultron&rdquo; ya mic dabao — ya type karo.
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.content}
          </div>
        ))}
        {busy && <div className="msg assistant">…</div>}
        <div ref={chatEndRef} />
      </div>

      {error && <div className="err">{error}</div>}

      <div className="input-row">
        <button
          className={`mic${listening ? " on" : ""}`}
          onClick={startListening}
          disabled={listening || busy}
          title="Push to talk"
          aria-label="Push to talk"
        >
          TALK
        </button>
        <input
          type="text"
          value={input}
          placeholder="Type karo…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send(input);
          }}
        />
        <button className="primary" onClick={() => send(input)} disabled={busy || !input.trim()}>
          Send
        </button>
      </div>

      <div className="mem">
        <button
          className="ghost"
          onClick={() => setShowMemory((v) => !v)}
          style={{ marginBottom: 8 }}
        >
          Memory ({memory.length})
        </button>
        {showMemory && (
          <div>
            {memory.length === 0 && <div>Abhi kuch yaad nahi.</div>}
            {memory.map((f, i) => (
              <div key={i} className="mem-item">
                <span>{f}</span>
                <button onClick={() => setMemory((m) => m.filter((_, j) => j !== i))}>hatao</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="foot">{BUILD_STAMP}</div>
    </div>
  );
}
