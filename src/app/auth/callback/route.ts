import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(new URL("/sign-in?message=The%20sign-in%20link%20is%20invalid", requestUrl.origin));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("Magic-link callback failed", { code: error.code });
    return NextResponse.redirect(new URL("/sign-in?message=The%20sign-in%20link%20could%20not%20be%20used", requestUrl.origin));
  }

  const response = NextResponse.redirect(new URL("/", requestUrl.origin));
  response.cookies.set("jamcards-login-session", crypto.randomUUID(), {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
