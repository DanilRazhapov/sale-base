import { supabase } from "./supabase";
import { collectStoreRows, readStoreCatalog as readCatalog } from "../../shared/owner/catalog";
export { storeErrorMessage } from "../../shared/owner/catalog";

export function isStoreId(value: string | undefined): value is string {
    return !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function requireStoreOwner(storeId: string, signal: AbortSignal) {
    const {
        data: { user },
        error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Войдите в аккаунт снова.");

    const { data: membership, error } = await supabase
        .from("store_members")
        .select("id")
        .eq("store_id", storeId)
        .eq("user_id", user.id)
        .eq("role", "owner")
        .eq("is_active", true)
        .abortSignal(signal).maybeSingle();
    if (error) throw error;
    if (!membership) throw new Error("Магазин не найден или у вас нет прав владельца.");
}

export function readAllStoreRows<T>(table: string, columns: string, storeId: string, signal: AbortSignal) {
    return collectStoreRows<T>((from, to) => supabase.from(table).select(columns)
        .eq("store_id", storeId).order("id").range(from, to).abortSignal(signal));
}

export function readStoreCatalog(storeId: string, signal: AbortSignal) {
    return readCatalog(
        supabase.from("stores").select("id, name, address").eq("id", storeId).abortSignal(signal).single(),
        <T>(table: string, columns: string) => readAllStoreRows<T>(table, columns, storeId, signal),
    );
}
