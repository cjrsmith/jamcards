import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/jamAttempts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = safeReturnPath(requestUrl.searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(new URL(`/sign-in?message=The%20sign-in%20link%20is%20invalid&next=${encodeURIComponent(next)}`, requestUrl.origin));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("Magic-link callback failed", { code: error.code });
    return NextResponse.redirect(new URL(`/sign-in?message=The%20sign-in%20link%20could%20not%20be%20used&next=${encodeURIComponent(next)}`, requestUrl.origin));
  }

  const response = NextResponse.redirect(new URL(next, requestUrl.origin));
  response.cookies.set("jamcards-login-session", crypto.randomUUID(), {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
