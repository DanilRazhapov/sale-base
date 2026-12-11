import { FunctionsHttpError } from "@supabase/supabase-js";
import { fetch as expoFetch } from "expo/fetch";
import { File } from "expo-file-system";
import type { ImagePickerAsset } from "expo-image-picker";
import { collectStoreRows, readStoreCatalog, type Product, type Store } from "../../../shared/owner/catalog";
import type { DashboardData } from "../../../shared/owner/dashboard";
import { ownerOrigin, supabase } from "./supabase";

export const ownerKeys = {
    account: (userId: string) => ["owner", userId] as const,
    stores: (userId: string) => ["owner", userId, "stores"] as const,
    store: (userId: string, storeId: string) => ["owner", userId, "store", storeId] as const,
};

function readAllStoreRows<T>(table: string, columns: string, storeId: string, signal: AbortSignal) {
    return collectStoreRows<T>((from, to) => supabase.from(table).select(columns)
        .eq("store_id", storeId).order("id").range(from, to).abortSignal(signal));
}

export function readCatalog(storeId: string, signal: AbortSignal) {
    return readStoreCatalog(
        supabase.from("stores").select("id, name, address").eq("id", storeId).abortSignal(signal).single(),
        <T>(table: string, columns: string) => readAllStoreRows<T>(table, columns, storeId, signal),
        true,
    );
}

export async function readStores(userId: string, signal: AbortSignal) {
    const { data, error } = await supabase.from("store_members").select("stores!inner(id, name, address, is_active)")
        .eq("user_id", userId).eq("role", "owner").eq("is_active", true).eq("stores.is_active", true).abortSignal(signal);
    if (error) throw error;
    return data.map((row) => row.stores as unknown as Store)
        .sort((a, b) => a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id));
}

export async function readDashboard(storeId: string, days: number, signal: AbortSignal) {
    const { data, error } = await supabase.rpc("get_owner_dashboard", {
        p_store_id: storeId, p_days: days,
    }).abortSignal(signal);
    if (error || !data) throw error ?? new Error("Не удалось загрузить аналитику.");
    return data as DashboardData;
}

export async function readShiftStatus(storeId: string, signal: AbortSignal) {
    const { data, error } = await supabase.from("cashier_shifts").select("id")
        .eq("store_id", storeId).is("closed_at", null).limit(1).abortSignal(signal).maybeSingle();
    if (error) throw error;
    return data !== null;
}

export type Cashier = { id: string; name: string; is_active: boolean };
type Shift = {
    id: string; cashier_id: string; opened_at: string; closed_at: string | null;
    opening_cash: number; closing_cash: number | null; expected_cash: number | null;
};
type Movement = {
    id: string; product_id: string; quantity: number; direction: number; movement_type: string;
    note: string | null; created_at: string; price_at_time: number | null;
    cashier_id: string | null; created_by: string | null;
    sold_at_previous_price: boolean; catalog_price_at_sync: number | null;
};
export type Device = { id: string; name: string; revoked_at: string | null; created_at: string };

export async function readOperations(storeId: string, signal: AbortSignal) {
    const [cashiers, shiftsResult, movementsResult] = await Promise.all([
        readAllStoreRows<Cashier>("cashiers", "id, name, is_active", storeId, signal),
        supabase.from("cashier_shifts").select("id, cashier_id, opened_at, closed_at, opening_cash, closing_cash, expected_cash")
            .eq("store_id", storeId).order("opened_at", { ascending: false }).limit(10).abortSignal(signal),
        supabase.from("stock_movements")
            .select("id, product_id, quantity, direction, movement_type, note, created_at, price_at_time, cashier_id, created_by, sold_at_previous_price, catalog_price_at_sync")
            .eq("store_id", storeId).order("created_at", { ascending: false }).limit(30).abortSignal(signal),
    ]);
    if (shiftsResult.error) throw shiftsResult.error;
    if (movementsResult.error) throw movementsResult.error;
    const shifts = shiftsResult.data as Shift[];
    const activeShift = shifts.find((shift) => !shift.closed_at);
    let revenue = 0;
    if (activeShift) {
        const { data, error } = await supabase.rpc("store_shift_revenue", { p_shift_id: activeShift.id }).abortSignal(signal);
        if (error) throw error;
        revenue = Number(data);
    }
    return { cashiers, shifts, movements: movementsResult.data as Movement[], revenue };
}

export async function readDevices(storeId: string, signal: AbortSignal) {
    const { data, error } = await supabase.from("terminal_devices").select("id, name, created_at, revoked_at")
        .eq("store_id", storeId).order("created_at", { ascending: false }).abortSignal(signal);
    if (error) throw error;
    return data as Device[];
}

export async function invokeOwner<T>(name: string, body: Record<string, string>) {
    const { data, error } = await supabase.functions.invoke<T>(name, { body });
    if (error instanceof FunctionsHttpError) {
        const details = await error.context.json().catch(() => null);
        if (typeof details?.error === "string") throw new Error(details.error);
    }
    if (error) throw error;
    return data;
}

export async function ownerRpc(name: string, args: Record<string, unknown>) {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    return data;
}

export function productImageUrl(key: Product["image_key"]) {
    return ownerOrigin && key ? ownerOrigin + "/api/product-image?key=" + encodeURIComponent(key) : null;
}

const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export function productPhoto(asset: ImagePickerAsset) {
    const file = new File(asset.uri);
    const type = asset.mimeType || file.type;
    if (!imageTypes.includes(type) || file.size <= 0 || file.size > 3 * 1024 * 1024) {
        throw new Error("Выберите JPEG, PNG или WebP размером до 3 МБ.");
    }
    return { file, type };
}

export async function uploadPhoto(storeId: string, productId: string, asset: ImagePickerAsset) {
    if (!ownerOrigin) throw new Error("Укажите адрес веб-кабинета с API фотографий.");
    const { file, type } = productPhoto(asset);
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) throw new Error("Войдите в аккаунт владельца снова.");
    const form = new FormData();
    form.append("storeId", storeId);
    form.append("productId", productId);
    form.append("image", file.slice(0, file.size, type), asset.fileName ?? file.name);
    const response = await expoFetch(ownerOrigin + "/api/product-image", {
        method: "POST",
        headers: { Authorization: "Bearer " + data.session.access_token },
        body: form,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || typeof result?.image_key !== "string") {
        throw new Error(typeof result?.error === "string" ? result.error : "Сервис не подтвердил загрузку фотографии.");
    }
}
