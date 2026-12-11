import { useMutation, useQuery } from "@tanstack/react-query";
import { ownerKeys } from "../lib/queryKeys";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useMatch } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { useOwnerSession } from "../auth/session";
import { supabase } from "../lib/supabase";
import { isStoreId } from "../lib/storeData";
import { OwnerNavIcon } from "../components/OwnerNavIcon";
import { OwnerSheet } from "../components/OwnerSheet";
import { readOwnerThemeMode, saveOwnerThemeMode, type OwnerThemeMode } from "../lib/ownerTheme";

type OwnedStore = { id: string; name: string; address: string | null };

type OwnerStoreList = {
    stores: OwnedStore[];
    isLoadingStores: boolean;
    storesError: string;
};

export type OwnerLayoutContext = OwnerStoreList & {
    selectedStoreId: string | undefined;
    retryStores: () => void;
};

function readSelection(key: string) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function OwnerLayout() {
    const { owner } = useOwnerSession();
    return owner && <OwnerWorkspace key={owner.user.id} user={owner.user} />;
}

function OwnerWorkspace({ user }: { user: User }) {
    const { pathname } = useLocation();
    const content = useRef<HTMLDivElement>(null);
    const storesSheet = useRef<HTMLDialogElement>(null);
    const moreSheet = useRef<HTMLDialogElement>(null);
    const storeRoute = useMatch("/store/:storeId/*");
    const routeId = storeRoute?.params.storeId;
    const storeId = isStoreId(routeId) ? routeId : undefined;
    const section = storeRoute?.params["*"]?.replace(/\/$/, "");
    const storeSuffix = section === "inventory" || section === "stock" ? "/" + section : "";
    const storageKey = "salebase.owner.store." + user.id;
    const [lastStoreId, setLastStoreId] = useState(() => readSelection(storageKey));
    const [themeMode, setThemeMode] = useState(() => readOwnerThemeMode(user.id));
    const [themeSwitchFailed, setThemeSwitchFailed] = useState(false);
    const stores = useQuery({
        queryKey: ownerKeys.stores(user.id),
        queryFn: async ({ signal }) => {
            const { data, error } = await supabase
                .from("store_members")
                .select("stores!inner(id, name, address, is_active)")
                .eq("user_id", user.id)
                .eq("role", "owner")
                .eq("is_active", true)
                .eq("stores.is_active", true)
                .abortSignal(signal);
            if (error) throw error;

            return (data ?? [])
                .map((row) => row.stores as unknown as OwnedStore)
                .sort((a, b) => a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id));
        },
    });
    const storeList: OwnerStoreList = {
        stores: stores.data ?? [],
        isLoadingStores: stores.isPending && !stores.isPaused,
        storesError: stores.isError || (stores.isPaused && !stores.data) ? "Не удалось загрузить магазины." : "",
    };
    const signOut = useMutation({
        mutationFn: async () => {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
        },
    });
    const isSigningOut = signOut.isPending;
    const signOutError = signOut.isError ? "Не удалось выйти из аккаунта. Попробуйте снова." : "";
    const selectedStore = storeList.stores.find((store) => store.id === (storeId ?? lastStoreId))
        ?? (storeId ? undefined : storeList.stores[0]);
    const storePath = selectedStore ? "/store/" + selectedStore.id : undefined;
    if (storeId && selectedStore?.id === storeId && lastStoreId !== storeId) setLastStoreId(storeId);
    const fullName = user.user_metadata.full_name;
    const accountName = typeof fullName === "string" && fullName.trim() ? fullName.trim() : user.email || "Аккаунт";

    useLayoutEffect(() => {
        content.current?.scrollTo(0, 0);
        storesSheet.current?.close();
        moreSheet.current?.close();
    }, [pathname]);

    useEffect(() => {
        if (!storeId || storeId !== selectedStore?.id) return;
        try {
            localStorage.setItem(storageKey, storeId);
        } catch {
            // The selection is also kept in memory for this session.
        }
    }, [selectedStore?.id, storageKey, storeId]);

    const retryStores = () => { void stores.refetch(); };

    function switchThemeMode(mode: OwnerThemeMode) {
        if (mode !== themeMode && !saveOwnerThemeMode(user.id, mode)) {
            setThemeSwitchFailed(true);
            return;
        }
        setThemeSwitchFailed(false);
        setThemeMode(mode);
    }

    return (
        <div className="owner-layout" data-theme={themeMode}>
            <header className="owner-header">
                <div className="owner-header-inner">
                    <Link to="/" className="owner-brand">SaleBase</Link>
                    <div className="owner-header-actions">
                        <button type="button" className="owner-store-trigger" aria-haspopup="dialog"
                            onClick={() => storesSheet.current?.showModal()}>
                            <OwnerNavIcon name="store" />
                            <span className="truncate">{selectedStore?.name ?? "Магазины"}</span>
                            <span className="shrink-0" aria-hidden="true">⌄</span>
                        </button>
                        <div className="owner-theme-switch" role="group" aria-label="Цветовая тема">
                            <button type="button" aria-label="Светлая тема" title="Светлая тема"
                                aria-pressed={themeMode === "light"} onClick={() => switchThemeMode("light")}>
                                <OwnerNavIcon name="sun" />
                            </button>
                            <button type="button" aria-label="Тёмная тема" title="Тёмная тема"
                                aria-pressed={themeMode === "dark"} onClick={() => switchThemeMode("dark")}>
                                <OwnerNavIcon name="moon" />
                            </button>
                        </div>
                    </div>
                </div>
                {themeSwitchFailed && <p role="alert" className="mx-auto max-w-6xl px-3 pb-2 text-sm text-danger sm:px-8">Не удалось сохранить тему в этом браузере.</p>}
            </header>
            <div className="owner-content" ref={content}>
                <Outlet context={{ ...storeList, selectedStoreId: selectedStore?.id, retryStores } satisfies OwnerLayoutContext} />
            </div>
            <nav className="owner-bottom-nav" aria-label="Основная навигация">
                <div className="owner-bottom-nav-inner">
                    <NavLink to={storePath ?? "/"} end>
                        <OwnerNavIcon name="home" /><span>Dashboard</span>
                    </NavLink>
                    <button type="button" aria-haspopup="dialog" onClick={() => storesSheet.current?.showModal()}>
                        <OwnerNavIcon name="store" /><span>Магазины</span>
                    </button>
                    {storePath ? (
                        <>
                            <NavLink to={storePath + "/inventory"} end><OwnerNavIcon name="products" /><span>Товары</span></NavLink>
                            <NavLink to={storePath + "/stock"} end><OwnerNavIcon name="stock" /><span>Остатки</span></NavLink>
                        </>
                    ) : (
                        <>
                            <button type="button" disabled><OwnerNavIcon name="products" /><span>Товары</span></button>
                            <button type="button" disabled><OwnerNavIcon name="stock" /><span>Остатки</span></button>
                        </>
                    )}
                    <button type="button" aria-haspopup="dialog" onClick={() => moreSheet.current?.showModal()}>
                        <OwnerNavIcon name="more" /><span>Прочее</span>
                    </button>
                </div>
            </nav>
            <OwnerSheet title="Магазины" dialog={storesSheet}>
                {storeList.isLoadingStores && <p className="owner-sheet-status" role="status">Загружаем магазины…</p>}
                {storeList.storesError && (
                    <div className="owner-sheet-status">
                        <p role="alert">{storeList.storesError}</p>
                        <button type="button" className="ui-button mt-2" onClick={retryStores}>Повторить</button>
                    </div>
                )}
                {!storeList.isLoadingStores && !storeList.storesError && !storeList.stores.length && (
                    <p className="owner-sheet-status">У вас пока нет магазинов.</p>
                )}
                <div className="owner-sheet-links">
                    {storeList.stores.map((store) => (
                        <Link key={store.id} to={"/store/" + store.id + storeSuffix}
                            aria-current={store.id === selectedStore?.id ? "true" : undefined}
                            onClick={() => storesSheet.current?.close()}>
                            <OwnerNavIcon name="store" />
                            <span className="min-w-0 flex-1 wrap-anywhere">
                                <strong className="block">{store.name}</strong>
                                {store.address && <small className="block text-muted">{store.address}</small>}
                            </span>
                            {store.id === selectedStore?.id && <span aria-hidden="true">✓</span>}
                        </Link>
                    ))}
                    <Link to="/store/new" onClick={() => storesSheet.current?.close()}>
                        <OwnerNavIcon name="store-add" /><span>Создать магазин</span>
                    </Link>
                </div>
            </OwnerSheet>
            <OwnerSheet title="Прочее" dialog={moreSheet}>
                <div className="owner-sheet-links">
                    {storePath && (
                        <Link to={storePath + "/operations"} onClick={() => moreSheet.current?.close()}>
                            <OwnerNavIcon name="store" /><span>Касса, смены и операции</span>
                        </Link>
                    )}
                    <Link to="/cashier/new" onClick={() => moreSheet.current?.close()}>
                        <OwnerNavIcon name="cashier-add" /><span>Создать кассира</span>
                    </Link>
                    <Link to="/store/new" onClick={() => moreSheet.current?.close()}>
                        <OwnerNavIcon name="store-add" /><span>Создать магазин</span>
                    </Link>
                </div>
                <div className="owner-sheet-account">
                    <OwnerNavIcon name="account" />
                    <div className="min-w-0 wrap-anywhere">
                        <p className="font-semibold">{accountName}</p>
                        {user.email && user.email !== accountName && <p className="text-sm text-muted">{user.email}</p>}
                    </div>
                </div>
                <button type="button" className="ui-button w-full" disabled={isSigningOut} onClick={() => signOut.mutate()}>
                    {isSigningOut ? "Выходим…" : "Выйти из аккаунта"}
                </button>
                {signOutError && <p className="ui-error mt-3" role="alert">{signOutError}</p>}
            </OwnerSheet>
        </div>
    );
}
