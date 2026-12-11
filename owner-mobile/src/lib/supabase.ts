import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

function parseOrigin(value: string | undefined) {
    try {
        const url = new URL(value?.trim() ?? "");
        if (["https:", "http:"].includes(url.protocol) && url.href === url.origin + "/") return url.origin;
    } catch {
        return null;
    }
    return null;
}

const supabaseUrl = parseOrigin(process.env.EXPO_PUBLIC_SUPABASE_URL);
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
export const ownerOrigin = parseOrigin(process.env.EXPO_PUBLIC_OWNER_APP_URL);
export const isConfigured = !!(supabaseUrl && supabaseKey && supabaseKey !== "your-publishable-key");

export const supabase = createClient(supabaseUrl ?? "https://example.invalid", supabaseKey || "unconfigured", {
    auth: {
        storage: AsyncStorage,
        detectSessionInUrl: false,
        persistSession: isConfigured,
        autoRefreshToken: false,
    },
});
