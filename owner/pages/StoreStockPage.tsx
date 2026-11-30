import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { OwnerMovementForm } from "../components/store/OwnerMovementForm";
import { ProductStockSection } from "../components/store/ProductStockSection";
import type { StoreLayoutContext } from "../layouts/StoreLayout";
import { useStoreAction } from "../lib/useStoreAction";

export default function StoreStockPage() {
    const { store, products, categories, catalogError, reloadCatalog } = useOutletContext<StoreLayoutContext>();
    const { busy, error, notice, clearFeedback, run } = useStoreAction(reloadCatalog);
    const [showMovement, setShowMovement] = useState(false);

    return (
        <main className="owner-page">
            <header className="owner-page-heading">
                <h1>Остатки</h1>
                <button className="ui-button" type="button" disabled={busy || (!showMovement && !products.length)}
                    aria-expanded={showMovement} aria-controls="owner-stock-movement"
                    onClick={() => {
                        clearFeedback();
                        setShowMovement(!showMovement);
                    }}>{showMovement ? "Закрыть" : "Приход / списание"}</button>
            </header>
            {(error || catalogError) && <p className="ui-error m-0" role="alert">{error || catalogError}</p>}
            {notice && <p className="ui-notice m-0" role="status">{notice}</p>}
            <div id="owner-stock-movement" hidden={!showMovement}>
                {showMovement && <OwnerMovementForm storeId={store.id} products={products} busy={busy} runAction={run} />}
            </div>
            <ProductStockSection products={products} categories={categories} storeId={store.id} />
        </main>
    );
}
