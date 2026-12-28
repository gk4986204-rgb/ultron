import type { ToolDecl } from "@/lib/gemini";

export type ToolContext = {
  accessToken: string | null;
  newFacts: string[];
};

export const toolDeclarations: ToolDecl[] = [
  {
    name: "remember_fact",
    description:
      "Save a durable fact about the user in long-term memory (name, business, channel, preferences, deadlines). Call this when the user shares something worth remembering.",
    parameters: {
      type: "OBJECT",
      properties: {
        fact: { type: "STRING", description: "One short standalone fact, e.g. 'Gorav runs a coffee brand called KAAL'." },
      },
      required: ["fact"],
    },
  },
  {
    name: "calendar_list_events",
    description: "List the user's upcoming Google Calendar events between two times.",
    parameters: {
      type: "OBJECT",
      properties: {
        timeMin: { type: "STRING", description: "ISO 8601 start time. Default: now." },
        timeMax: { type: "STRING", description: "ISO 8601 end time. Default: 7 days from now." },
      },
    },
  },
  {
    name: "calendar_create_event",
    description: "Create a Google Calendar event (meeting, reminder, call).",
    parameters: {
      type: "OBJECT",
      properties: {
        summary: { type: "STRING", description: "Event title." },
        start: { type: "STRING", description: "ISO 8601 datetime, or YYYY-MM-DD for an all-day event." },
        end: { type: "STRING", description: "ISO 8601 datetime, or YYYY-MM-DD for an all-day event." },
        description: { type: "STRING", description: "Optional details." },
        timeZone: { type: "STRING", description: "IANA timezone, default Asia/Kolkata." },
      },
      required: ["summary", "start", "end"],
    },
  },
  {
    name: "youtube_channel_stats",
    description: "Get the user's YouTube channel name, subscriber count, views and video count.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "youtube_latest_comments",
    description: "Get the latest comments on the user's recent YouTube videos.",
    parameters: {
      type: "OBJECT",
      properties: {
        maxResults: { type: "INTEGER", description: "How many comments to return (1-20). Default 10." },
      },
    },
  },
  {
    name: "stock_quote",
    description:
      "Get a stock quote and 5-day price move. Information only, never financial advice. Indian symbols get .NS appended automatically (e.g. RELIANCE -> RELIANCE.NS).",
    parameters: {
      type: "OBJECT",
      properties: {
        symbol: { type: "STRING", description: "Ticker symbol, e.g. RELIANCE, TCS, AAPL." },
      },
      required: ["symbol"],
    },
  },
  {
    name: "news_headlines",
    description:
      "Get the latest news headlines from Google News (India). Use when the user asks for news, today's headlines, or news about a topic.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "Optional topic or keywords, e.g. 'cricket', 'stock market', 'Delhi'. Leave empty for top headlines.",
        },
        count: { type: "INTEGER", description: "How many headlines (1-10). Default 8." },
      },
    },
  },
  {
    name: "web_search",
    description:
      "Search the web for current information, tips, trends and ideas — e.g. how to make videos viral, best captions, trending topics, product info. Use whenever the answer needs fresh info from the internet.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Search query, e.g. 'best instagram reel captions 2026'." },
        count: { type: "INTEGER", description: "How many results (1-8). Default 5." },
      },
      required: ["query"],
    },
  },
];

export async function runTool(name: string, args: any, ctx: ToolContext): Promise<unknown> {
  try {
    switch (name) {
      case "remember_fact": {
        const fact = String(args?.fact ?? "").trim();
        if (!fact) return { error: "empty fact" };
        ctx.newFacts.push(fact);
        return { ok: true, saved: fact };
      }
      case "calendar_list_events":
        return await calendarList(ctx, args ?? {});
      case "calendar_create_event":
        return await calendarCreate(ctx, args ?? {});
      case "youtube_channel_stats":
        return await youtubeStats(ctx);
      case "youtube_latest_comments":
        return await youtubeComments(ctx, args ?? {});
      case "stock_quote":
        return await stockQuote(String(args?.symbol ?? ""));
      case "news_headlines":
        return await newsHeadlines(args ?? {});
      case "web_search":
        return await webSearch(args ?? {});
      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err: any) {
    return { error: err?.message ?? "Tool failed" };
  }
}

const NO_GOOGLE = {
  error:
    "Google account connected nahi hai. User ko bolo app me 'Connect Google' button dabaye, phir dobara poochhe.",
};

async function calendarList(ctx: ToolContext, args: any) {
  if (!ctx.accessToken) return NO_GOOGLE;

  const timeMin = args.timeMin || new Date().toISOString();
  const timeMax = args.timeMax || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "10");

  const res = await fetch(url, { headers: { Authorization: `Bearer ${ctx.accessToken}` } });
  const data = await res.json();
  if (!res.ok) {
    return { error: `Google Calendar ${res.status}: ${data?.error?.message ?? "request failed"}` };
  }

  return {
    events: (data.items ?? []).map((e: any) => ({
      id: e.id,
      summary: e.summary ?? "(no title)",
      start: e.start?.dateTime ?? e.start?.date ?? null,
      end: e.end?.dateTime ?? e.end?.date ?? null,
      link: e.htmlLink ?? null,
    })),
  };
}

async function calendarCreate(ctx: ToolContext, args: any) {
  if (!ctx.accessToken) return NO_GOOGLE;

  const summary = String(args.summary ?? "").trim();
  const start = String(args.start ?? "").trim();
  const end = String(args.end ?? "").trim();
  if (!summary || !start || !end) {
    return { error: "summary, start aur end teeno chahiye." };
  }

  const isDateOnly = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  const tz = args.timeZone || "Asia/Kolkata";

  const body: any = { summary };
  if (args.description) body.description = String(args.description);

  if (isDateOnly(start) && isDateOnly(end)) {
    body.start = { date: start };
    body.end = { date: end };
  } else {
    body.start = { dateTime: start, timeZone: tz };
    body.end = { dateTime: end, timeZone: tz };
  }

  const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ctx.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    return { error: `Google Calendar ${res.status}: ${data?.error?.message ?? "create failed"}` };
  }

  return { ok: true, id: data.id, summary: data.summary, link: data.htmlLink ?? null };
}

async function youtubeStats(ctx: ToolContext) {
  if (!ctx.accessToken) return NO_GOOGLE;

  const url = new URL("https://www.googleapis.com/youtube/v3/channels");
  url.searchParams.set("part", "snippet,statistics");
  url.searchParams.set("mine", "true");

  const res = await fetch(url, { headers: { Authorization: `Bearer ${ctx.accessToken}` } });
  const data = await res.json();
  if (!res.ok) {
    return { error: `YouTube ${res.status}: ${data?.error?.message ?? "request failed"}` };
  }

  const ch = data.items?.[0];
  if (!ch) return { error: "Is Google account par koi YouTube channel nahi mila." };

  return {
    title: ch.snippet?.title ?? null,
    subscribers: ch.statistics?.subscriberCount ?? null,
    views: ch.statistics?.viewCount ?? null,
    videos: ch.statistics?.videoCount ?? null,
  };
}

async function youtubeComments(ctx: ToolContext, args: any) {
  if (!ctx.accessToken) return NO_GOOGLE;

  const max = Math.min(20, Math.max(1, Number(args.maxResults) || 10));

  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "id");
  searchUrl.searchParams.set("forMine", "true");
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("order", "date");
  searchUrl.searchParams.set("maxResults", "3");

  const sres = await fetch(searchUrl, { headers: { Authorization: `Bearer ${ctx.accessToken}` } });
  const sdata = await sres.json();
  if (!sres.ok) {
    return { error: `YouTube ${sres.status}: ${sdata?.error?.message ?? "search failed"}` };
  }

  const videoIds: string[] = (sdata.items ?? [])
    .map((i: any) => i.id?.videoId)
    .filter(Boolean);

  if (!videoIds.length) return { comments: [], note: "Koi video nahi mila." };

  const comments: any[] = [];
  for (const videoId of videoIds) {
    if (comments.length >= max) break;
    const curl = new URL("https://www.googleapis.com/youtube/v3/commentThreads");
    curl.searchParams.set("part", "snippet");
    curl.searchParams.set("videoId", videoId);
    curl.searchParams.set("order", "time");
    curl.searchParams.set("maxResults", String(max - comments.length));

    const cres = await fetch(curl, { headers: { Authorization: `Bearer ${ctx.accessToken}` } });
    if (!cres.ok) continue;
    const cdata = await cres.json();
    for (const item of cdata.items ?? []) {
      const s = item.snippet?.topLevelComment?.snippet;
      if (!s) continue;
      comments.push({
        videoId,
        author: s.authorDisplayName,
        text: s.textDisplay,
        publishedAt: s.publishedAt,
      });
    }
  }

  return { comments };
}

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRss(xml: string, limit: number) {
  const items: any[] = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m: RegExpExecArray | null;

  while ((m = re.exec(xml)) !== null && items.length < limit) {
    const block = m[1];
    const pick = (tag: string) => {
      const r = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`).exec(block);
      return r ? decodeXml(r[1]) : "";
    };

    const title = pick("title");
    if (!title) continue;

    items.push({
      title,
      source: pick("source") || null,
      publishedAt: pick("pubDate") || null,
      link: pick("link") || null,
    });
  }

  return items;
}

function stripTags(s: string): string {
  return decodeXml(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function ddgLink(href: string): string {
  const m = /uddg=([^&]+)/.exec(href);
  if (m) {
    try {
      return decodeURIComponent(m[1]);
    } catch {
      return href;
    }
  }
  return href.startsWith("//") ? "https:" + href : href;
}

async function webSearch(args: any) {
  const query = String(args.query ?? "").trim();
  if (!query) return { error: "query chahiye." };

  const count = Math.min(8, Math.max(1, Number(args.count) || 5));

  const res = await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(query), {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
  });

  if (!res.ok) return { error: `Web search ${res.status} — results nahi mile.` };

  const html = await res.text();

  const titleMatches = [
    ...html.matchAll(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
  ];
  const snippetMatches = [...html.matchAll(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)];

  const results = titleMatches.slice(0, count).map((m, i) => ({
    title: stripTags(m[2]),
    url: ddgLink(m[1]),
    snippet: snippetMatches[i] ? stripTags(snippetMatches[i][1]) : "",
  }));

  if (!results.length) return { error: "Koi result nahi mila." };

  return { query, results };
}

async function newsHeadlines(args: any) {
  const count = Math.min(10, Math.max(1, Number(args.count) || 8));
  const query = String(args.query ?? "").trim();

  const url = query
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=hi-IN&gl=IN&ceid=IN:hi`
    : "https://news.google.com/rss?hl=hi-IN&gl=IN&ceid=IN:hi";

  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) return { error: `Google News ${res.status} — headlines nahi mile.` };

  const xml = await res.text();
  const headlines = parseRss(xml, count);
  if (!headlines.length) return { error: "Koi headline nahi mila." };

  return { topic: query || "top headlines (India)", headlines };
}

async function stockQuote(symbol: string) {
  const clean = symbol.trim().toUpperCase();
  if (!clean) return { error: "Symbol chahiye, e.g. RELIANCE." };

  const ticker = /\.(NS|BO)$/.test(clean) ? clean : `${clean}.NS`;

  const res = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=5d&interval=1d`,
    { headers: { "User-Agent": "Mozilla/5.0" } },
  );

  if (!res.ok) {
    return { error: `Stock data ${res.status} — symbol "${ticker}" nahi mila ya source block kar raha hai.` };
  }

  const data = await res.json();
  const meta = data?.chart?.result?.[0]?.meta;
  if (!meta) return { error: `Stock data nahi mila for ${ticker}.` };

  const closes: number[] = (data.chart.result[0].indicators?.quote?.[0]?.close ?? []).filter(
    (n: any) => typeof n === "number",
  );

  return {
    symbol: ticker,
    currency: meta.currency ?? null,
    price: meta.regularMarketPrice ?? null,
    previousClose: meta.chartPreviousClose ?? null,
    last5DayCloses: closes,
    note: "Ye sirf information hai, financial advice nahi.",
  };
}
