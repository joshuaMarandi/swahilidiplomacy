import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "./env";

/** Acts as the signed-in person, so Row Level Security decides what they get. */
export async function sessionClient() {
  const store = await cookies();
  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Pages cannot set cookies. src/proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

export const hasServiceKey = Boolean(supabaseUrl && process.env.SUPABASE_SECRET_KEY);

/** Bypasses Row Level Security. Only for public forms, private files and invitations. */
export function serviceClient() {
  if (!hasServiceKey) throw new Error("SUPABASE_SECRET_KEY is not set.");
  return createClient(supabaseUrl, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
