import { cookies } from "next/headers";

export const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/youtube.readonly",
];

const ACCESS_COOKIE = "ultron_gtoken";
const REFRESH_COOKIE = "ultron_grefresh";

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function redirectUri(req: Request): string {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  return new URL("/api/google/callback", req.url).toString();
}

/**
 * Cookie se Google access token nikalta hai. Expire ho gaya ho aur refresh token
 * ho to naya token le leta hai.
 */
export async function getGoogleAccessToken(): Promise<string | null> {
  const store = await cookies();

  const token = store.get(ACCESS_COOKIE)?.value;
  if (token) return token;

  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh || !googleConfigured()) return null;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID as string,
      client_secret: process.env.GOOGLE_CLIENT_SECRET as string,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) return null;

  const data = await res.json();
  if (!data.access_token) return null;

  try {
    store.set(ACCESS_COOKIE, data.access_token, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: Math.max(60, (data.expires_in ?? 3600) - 60),
    });
  } catch {
    // cookie set na ho paye to bhi token is request me kaam karega
  }

  return data.access_token as string;
}

export const GOOGLE_COOKIES = { ACCESS_COOKIE, REFRESH_COOKIE };
