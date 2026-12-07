import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Browser Supabase client (from the Supabase Next.js guide).
// The mock exam doesn't use it: its pages call Supabase from the server only (see lib/session.ts).
export const createClient = () => createBrowserClient(supabaseUrl!, supabaseKey!);
