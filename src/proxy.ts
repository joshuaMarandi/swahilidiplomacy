import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { hasDatabase, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

const open = ["/staff/login", "/staff/welcome"];

/** Keeps staff sessions fresh. Access itself is checked by each page and the database. */
export async function proxy(request: NextRequest) {
  if (!hasDatabase) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims && !open.includes(request.nextUrl.pathname)) {
    const login = new URL("/staff/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = { matcher: ["/staff", "/staff/:path*"] };
