import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { GOOGLE_COOKIES, redirectUri } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return NextResponse.redirect(new URL(`/?google=error&msg=${encodeURIComponent(oauthError)}`, origin));
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/?google=error&msg=no_code", origin));
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID as string,
      client_secret: process.env.GOOGLE_CLIENT_SECRET as string,
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
    }),
  });

  const data = await res.json();

  if (!res.ok || !data.access_token) {
    const msg = data?.error_description || data?.error || `token exchange failed (${res.status})`;
    return NextResponse.redirect(new URL(`/?google=error&msg=${encodeURIComponent(msg)}`, origin));
  }

  const store = await cookies();

  store.set(GOOGLE_COOKIES.ACCESS_COOKIE, data.access_token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(60, (data.expires_in ?? 3600) - 60),
  });

  if (data.refresh_token) {
    store.set(GOOGLE_COOKIES.REFRESH_COOKIE, data.refresh_token, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
  }

  return NextResponse.redirect(new URL("/?google=connected", origin));
}
