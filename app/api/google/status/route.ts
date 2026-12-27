import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { GOOGLE_COOKIES, googleConfigured } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await cookies();
  const connected = Boolean(
    store.get(GOOGLE_COOKIES.ACCESS_COOKIE)?.value || store.get(GOOGLE_COOKIES.REFRESH_COOKIE)?.value,
  );

  return NextResponse.json({ configured: googleConfigured(), connected });
}
