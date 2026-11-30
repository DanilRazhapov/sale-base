import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useOwnerSession } from "../auth/session";
import { ownerKeys } from "../lib/queryKeys";
import { Outlet, useMatch, useOutletContext, useParams } from "react-router-dom";
import type { Store, Category, Product } from "../components/store/types";
import { readStoreCatalog, requireStoreOwner, storeErrorMessage, isStoreId} from "../lib/storeData";
import Throbber from "../../shared/components/Throbber";
import type { OwnerLayoutContext } from "./OwnerLayout";

export type StoreLayoutContext = {
    store: Store;
    products: Product[];
    categories: Category[];
    catalogError: string;
    catalogLoading: boolean;
    reloadCatalog: () => Promise<void>;
};

export function StoreLayout() {
    const { storeId } = useParams();
    return <StoreCatalogLayout key={storeId} storeId={storeId} />;
}

function StoreCatalogLayout({ storeId }: { storeId: string | undefined }) {
    const { stores } = useOutletContext<OwnerLayoutContext>();
    const dashboard = useMatch("/store/:storeId");
    const listedStore = dashboard ? stores.find((item) => item.id === storeId) : undefined;
    const { owner } = useOwnerSession();
    const queryClient = useQueryClient();
    const storeKey = ownerKeys.store(owner!.user.id, storeId);
    const catalog = useQuery({
        queryKey: [...storeKey, "catalog"],
        queryFn: async ({ signal }) => {
            if (!isStoreId(storeId)) throw new Error("Invalid store ID");
            await requireStoreOwner(storeId, signal);
            return readStoreCatalog(storeId, signal);
        },
        refetchInterval: 15_000,
        refetchIntervalInBackground: true,
    });
    const loading = catalog.isPending && !catalog.isPaused;
    const error = catalog.isError ? storeErrorMessage(catalog.error) :
        catalog.isPaused && !catalog.data ? "Для загрузки магазина нужно подключение." : "";
    const displayedStore = catalog.data?.store ?? listedStore;

    if (loading && !displayedStore) {
        return (
            <main className="management-page">
                <Throbber 
                    label="Загрузка магазина..."
                    className="min-h-[50vh]"
                />
            </main>
        )
    }

    if (!displayedStore) {
        return (
            <main className="owner-page">
                <p className="ui-error m-0" role="alert">{error || "Магазин не найден."}</p>
                <button type="button" className="ui-button justify-self-start" onClick={() => void catalog.refetch()}>
                    Повторить
                </button>
            </main>
        )
    }

    return (    
        <Outlet 
            context={{
                store: displayedStore,
                products: catalog.data?.products ?? [],
                categories: catalog.data?.categories ?? [],
                catalogError: error,
                catalogLoading: loading,
                reloadCatalog: () => queryClient.invalidateQueries({ queryKey: storeKey }),
            } satisfies StoreLayoutContext}
        />
    )
};
