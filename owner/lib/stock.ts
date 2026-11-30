import type { Product } from "../components/store/types";

export function stockStatus({ stock, unit }: Pick<Product, "stock" | "unit">): "empty" | "critical" | "low" | "normal" {
    const quantity = Number(stock ?? 0);
    const critical = unit === "кг" ? 0.5 : unit === "л" ? 10 : 2;
    const low = unit === "кг" ? 1 : unit === "л" ? 15 : 5;
    if (quantity <= 0) return "empty";
    if (quantity <= critical) return "critical";
    if (quantity <= low) return "low";
    return "normal";
}
