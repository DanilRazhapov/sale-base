import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useOnline } from "../../shared/lib/queryClient";
import { useOwnerSession } from "../auth/session";
import { ownerKeys } from "../lib/queryKeys";
import { useOutletContext } from "react-router-dom";
import { DashboardStatus } from "../components/dashboard/DashboardStatus";
import { DashboardWidgets } from "../components/dashboard/DashboardWidgets";
import type { StoreLayoutContext } from "../layouts/StoreLayout";
import type { DashboardData } from "../lib/dashboard";
import { supabase } from "../lib/supabase";

export default function StoreDashboardPage() {
    const { store, products, catalogError, catalogLoading, reloadCatalog } = useOutletContext<StoreLayoutContext>();
    const [days, setDays] = useState(30);
    const online = useOnline();
    const { owner } = useOwnerSession();
    const storageKey = `salebase.owner.dashboard.v1.${owner!.user.id}.${store.id}`;
    const dashboard = useQuery({
        queryKey: [...ownerKeys.store(owner!.user.id, store.id), "dashboard", days],
        queryFn: async ({ signal }) => {
            const { data, error } = await supabase.rpc("get_owner_dashboard", {
                p_store_id: store.id, p_days: days,
            }).abortSignal(signal);
            if (error || !data) throw error ?? new Error("Empty dashboard");
            return data as DashboardData;
        },
        refetchInterval: 60_000,
    });
    const { data, isFetching: pending } = dashboard;

    return (
        <main className="owner-page dashboard-page">
            <header className="owner-page-heading">
                <div>
                    <h1>{store.name}</h1>
                    {store.address && <p className="mt-1 text-sm text-muted wrap-anywhere">{store.address}</p>}
                </div>
                <button type="button" className="ui-button" disabled={!online || pending}
                    onClick={() => {
                        void reloadCatalog();
                    }}>Обновить</button>
            </header>
            <DashboardStatus store={store} products={products} catalogError={catalogError} catalogLoading={catalogLoading}
                online={online} pending={pending} failed={dashboard.isError && !pending} updatedAt={data?.updated_at} />
            <fieldset className="dashboard-period-field">
                <legend>Период продаж</legend>
                <div className="dashboard-periods">
                    {[7, 30, 90].map((period) => (
                        <button key={period} type="button" aria-pressed={days === period}
                            onClick={() => setDays(period)}>{period} дней</button>
                    ))}
                </div>
            </fieldset>
            <DashboardWidgets key={storageKey} storageKey={storageKey} data={{
                analytics: data,
                analyticsLoading: pending,
                productCount: catalogLoading || catalogError ? undefined : products.length,
                catalogLoading,
            }} />
        </main>
    );
}
