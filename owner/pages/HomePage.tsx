import { Link, Navigate, useOutletContext } from "react-router-dom";
import type { OwnerLayoutContext } from "../layouts/OwnerLayout";

export default function HomePage() {
    const { selectedStoreId, isLoadingStores, storesError, retryStores } = useOutletContext<OwnerLayoutContext>();

    if (selectedStoreId) return <Navigate to={`/store/${selectedStoreId}`} replace />;

    return (
        <main className="owner-page">
            <header className="owner-page-heading"><h1>Dashboard</h1></header>
            {isLoadingStores ? (
                <p className="dashboard-panel text-muted" role="status">Загружаем магазины…</p>
            ) : storesError ? (
                <section className="dashboard-panel">
                    <p className="ui-error" role="alert">{storesError}</p>
                    <button type="button" className="ui-button mt-3" onClick={retryStores}>Повторить</button>
                </section>
            ) : (
                <section className="dashboard-panel grid justify-items-start gap-3">
                    <h2 className="text-lg font-semibold">Создайте первый магазин</h2>
                    <Link to="/store/new" className="ui-button-base button-link-primary">Создать магазин</Link>
                </section>
            )}
        </main>
    );
}
