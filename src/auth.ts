import { createClient } from "@supabase/supabase-js";
import { url, key } from "./config";
export const client = createClient(url, key);
