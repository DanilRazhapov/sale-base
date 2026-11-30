import { useLayoutEffect, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { CategoryForm } from "../components/store/CategoryForm";
import { ProductForm } from "../components/store/ProductForm";
import { ui } from "../../shared/lib/ui";
import { money } from "../../shared/lib/formatters";
import type { StoreLayoutContext } from "../layouts/StoreLayout";
import { useStoreAction } from "../lib/useStoreAction";

export default function StoreInventoryPage() {
    const { store, categories, products, catalogError, reloadCatalog } = useOutletContext<StoreLayoutContext>();
    const { busy, error, notice, run, clearFeedback } = useStoreAction(reloadCatalog);
    const [search, setSearch] = useState("");
    const [params, setParams] = useSearchParams();
    const productId = params.get("product");
    const editing = products.find((product) => product.id === productId) ?? null;
    const showCategories = productId === null && params.has("categories");
    const showEditor = productId !== null || params.has("new");
    const heading = useRef<HTMLHeadingElement>(null);
    const screen = productId ?? (showCategories ? "categories" : showEditor ? "new" : "list");
    const previousScreen = useRef(screen);
    const query = search.trim().toLocaleLowerCase();
    const visibleProducts = products.filter((product) => product.name.toLocaleLowerCase().includes(query));

    useLayoutEffect(() => {
        if (previousScreen.current === screen) return;
        previousScreen.current = screen;
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView({ block: "start" });
    }, [screen]);

    function open(params: Record<string, string>) {
        clearFeedback();
        setParams(params);
    }

    return (
        <main className="owner-page">
            <header className="owner-page-heading">
                <h1 ref={heading} tabIndex={-1}>{showCategories ? "Категории" : "Товары"}</h1>
                {showEditor || showCategories ? (
                    <button type="button" className={ui.button} disabled={busy} onClick={() => open({})}>К товарам</button>
                ) : (
                    <button type="button" className="ui-button-base button-link-primary" disabled={busy}
                        onClick={() => open({ new: "" })}>Добавить товар</button>
                )}
            </header>
            {(error || catalogError) && <p className="ui-error m-0" role="alert">{error || catalogError}</p>}
            {notice && <p className="ui-notice m-0" role="status">{notice}</p>}
            {showCategories ? (
                <CategoryForm storeId={store.id} categories={categories} busy={busy} runAction={run} />
            ) : showEditor ? (
                productId !== null && !editing ? (
                    <section className="catalog-panel">
                        <p role="alert">Товар не найден в этом магазине.</p>
                    </section>
                ) : (
                    <ProductForm key={screen} storeId={store.id} categories={categories} editing={editing}
                        busy={busy} runAction={run} onClose={() => setParams({}, { replace: true })} />
                )
            ) : (
                <section className="catalog-panel" aria-label="Каталог товаров">
                    <label className={ui.label}>
                        Поиск товара
                        <input className={ui.input} type="search" value={search}
                            onChange={(event) => setSearch(event.target.value)} placeholder="Название товара" />
                    </label>
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-muted">Товаров: {visibleProducts.length}</p>
                        <button type="button" className={ui.button + " text-sm"} disabled={busy}
                            onClick={() => open({ categories: "" })}>Категории</button>
                    </div>
                    {visibleProducts.length ? (
                        <ul className="catalog-list">
                            {visibleProducts.map((product) => (
                                <li key={product.id}>
                                    <button type="button" className="catalog-row" disabled={busy}
                                        onClick={() => open({ product: product.id })}>
                                        <span className="min-w-0 flex-1 wrap-anywhere">
                                            <strong className="block">{product.name}</strong>
                                            <span className="text-sm text-muted">{money(Number(product.price ?? 0))} / {product.unit ?? "шт"}</span>
                                        </span>
                                        <span aria-hidden="true">›</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="catalog-empty">{products.length ? "Товары не найдены." : "В магазине пока нет товаров."}</p>
                    )}
                </section>
            )}
        </main>
    );
}
