import { Link } from "react-router-dom";
import type { Product, Store } from "../store/types";
import { stockStatus } from "../../lib/stock";

const dateTime = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short", timeStyle: "short", timeZone: "Asia/Bishkek",
});

export function DashboardStatus({ store, products, catalogError, catalogLoading, online, pending, failed, updatedAt }: {
    store: Store;
    products: Product[];
    catalogError: string;
    catalogLoading: boolean;
    online: boolean;
    pending: boolean;
    failed: boolean;
    updatedAt: string | undefined;
}) {
    const emptyCount = products.filter((product) => stockStatus(product) === "empty").length;
    const criticalCount = products.filter((product) => stockStatus(product) === "critical").length;
    const hasWarnings = emptyCount + criticalCount > 0;
    const unavailable = !online || failed || Boolean(catalogError);
    const status = !online ? "Нет подключения"
        : failed || catalogError ? "Не удалось обновить данные"
        : pending || catalogLoading ? "Обновляем данные"
        : "Данные получены от сервера";

    return (
        <div className="dashboard-status-grid">
            <section className="dashboard-panel dashboard-status" aria-labelledby="dashboard-freshness">
                <div className="dashboard-status-heading">
                    <span className={unavailable ? "bg-danger" : pending || catalogLoading ? "bg-line-strong" : "bg-success"} aria-hidden="true" />
                    <h2 id="dashboard-freshness">Актуальность данных</h2>
                </div>
                <div role="status">
                    <p className="font-semibold">{status}</p>
                    {updatedAt && <p className="text-sm text-muted">
                        Аналитика на <time dateTime={updatedAt}>{dateTime.format(new Date(updatedAt))}</time> по Бишкеку
                    </p>}
                </div>
                <p className="text-sm text-muted">Продажи появятся после синхронизации кассы с сервером.</p>
            </section>
            <section className={`dashboard-panel dashboard-status ${hasWarnings ? "dashboard-critical" : ""}`}
                aria-labelledby="dashboard-critical">
                <h2 id="dashboard-critical" className="text-sm font-semibold">Критические предупреждения</h2>
                {catalogError && <p className="text-sm text-danger" role="alert">Не удалось обновить остатки.</p>}
                {hasWarnings ? (
                    <>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                            {emptyCount > 0 && <p>Нет в наличии: <strong>{emptyCount}</strong></p>}
                            {criticalCount > 0 && <p>Критический остаток: <strong>{criticalCount}</strong></p>}
                        </div>
                        <Link className="dashboard-warning-link" to={`/store/${store.id}/stock?status=critical`}>
                            Посмотреть остатки <span aria-hidden="true">→</span>
                        </Link>
                    </>
                ) : (
                    !catalogError && <p className="text-sm text-muted">
                        {catalogLoading ? "Проверяем остатки…" : "Критических остатков нет."}
                    </p>
                )}
            </section>
        </div>
    );
}
