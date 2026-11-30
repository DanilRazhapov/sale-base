import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ui } from "../../../shared/lib/ui";
import { stockStatus } from "../../lib/stock";
import type { Product, Category } from "./types";

const filters = [
    { id: "", label: "Все" },
    { id: "critical", label: "Критические" },
    { id: "low", label: "Мало" },
] as const;

const statusLabels = { empty: "Нет в наличии", critical: "Критический остаток", low: "Мало", normal: "" };

export function ProductStockSection({ products, categories, storeId }: {
    products: Product[];
    categories: Category[];
    storeId: string;
}) {
    const [search, setSearch] = useState("");
    const [categoryId, setCategoryId] = useState("");
    const [params, setParams] = useSearchParams();
    const statusFilter = filters.find(({ id }) => id === params.get("status"))?.id ?? "";
    const query = search.trim().toLocaleLowerCase();
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const visibleProducts = products
        .map((product) => ({ ...product, status: stockStatus(product) }))
        .filter((product) =>
            product.name.toLocaleLowerCase().includes(query) &&
            (!categoryId || String(product.category_id) === categoryId) &&
            (!statusFilter || statusFilter === product.status || (statusFilter === "critical" && product.status === "empty")),
        );

    return (
        <section className="catalog-panel" aria-label="Остатки товаров">
            <div className="stock-search">
                <label className={ui.label}>
                    Поиск товара
                    <input className={ui.input} type="search" value={search}
                        onChange={(event) => setSearch(event.target.value)} placeholder="Название товара" />
                </label>
                {!!categories.length && (
                    <label className={ui.label}>
                        Категория
                        <select className={ui.input} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                            <option value="">Все категории</option>
                            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                        </select>
                    </label>
                )}
            </div>
            <div className="stock-status-filters" role="group" aria-label="Фильтр по остатку">
                {filters.map(({ id, label }) => (
                    <button key={id} type="button" aria-pressed={id === statusFilter}
                        onClick={() => setParams(id ? { status: id } : {}, { replace: true })}>{label}</button>
                ))}
            </div>
            {visibleProducts.length ? (
                <ul className="catalog-list">
                    {visibleProducts.map((product) => (
                        <li key={product.id}>
                            <Link className="catalog-row" to={`/store/${storeId}/inventory?product=${encodeURIComponent(product.id)}`}>
                                <span className="min-w-0 flex-1 wrap-anywhere">
                                    <strong className="block">{product.name}</strong>
                                    <span className="block text-sm text-muted">
                                        {product.category_id !== null && categoryNames.get(product.category_id) || "Без категории"}
                                    </span>
                                    {statusLabels[product.status] && (
                                        <span className={`stock-badge stock-badge-${product.status}`}>{statusLabels[product.status]}</span>
                                    )}
                                </span>
                                <span className="stock-quantity">{Number(product.stock ?? 0).toLocaleString("ru-RU")} {product.unit ?? "шт"}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="catalog-empty">{products.length ? "По этим фильтрам товаров нет." : "В магазине пока нет товаров."}</p>
            )}
        </section>
    );
}
