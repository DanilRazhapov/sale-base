type ReadResult = PromiseLike<{ data: unknown; error: unknown }>;
type StoreRows = <T>(table: string, columns: string) => Promise<T[]>;

export type Store = { id: string; name: string; address: string | null };
export type Category = { id: number; name: string };
export type Product = {
    id: string;
    name: string;
    category_id: number | null;
    unit: string | null;
    price: number | null;
    stock: number | null;
    is_active?: boolean;
    updated_at: string | null;
    image_key?: string | null;
};

export function storeErrorMessage(error: unknown) {
    return error && typeof error === "object" && "message" in error
        ? String(error.message)
        : "Не удалось выполнить запрос. Проверьте подключение.";
}

export async function collectStoreRows<T>(readPage: (from: number, to: number) => ReadResult): Promise<T[]> {
    const rows: T[] = [];
    for (let from = 0; ; from += 500) {
        const { data, error } = await readPage(from, from + 499);
        if (error) throw error;
        const page = data as T[];
        rows.push(...page);
        if (page.length < 500) return rows;
    }
}

export async function readStoreCatalog(store: ReadResult, readRows: StoreRows, includeImages = false) {
    const columns = "id, name, category_id, unit, price, stock, updated_at, is_active";
    const [storeResult, categories, products] = await Promise.all([
        store,
        readRows<Category>("categories", "id, name"),
        readRows<Product>("products", includeImages ? columns + ", image_key" : columns),
    ]);
    if (storeResult.error) throw storeResult.error;
    return {
        store: storeResult.data as Store,
        categories: categories.sort((a, b) => a.name.localeCompare(b.name)),
        products: products.filter((product) => product.is_active !== false).sort((a, b) => a.name.localeCompare(b.name)),
    };
}

export function stockStatus({ stock, unit }: Pick<Product, "stock" | "unit">): "empty" | "critical" | "low" | "normal" {
    const quantity = Number(stock ?? 0);
    const critical = unit === "кг" ? 0.5 : unit === "л" ? 10 : 2;
    const low = unit === "кг" ? 1 : unit === "л" ? 15 : 5;
    if (quantity <= 0) return "empty";
    if (quantity <= critical) return "critical";
    if (quantity <= low) return "low";
    return "normal";
}
