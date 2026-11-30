import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOnline } from "../../shared/lib/queryClient";
import { ui } from "../../shared/lib/ui";
import { RealtimeClient } from "@supabase/supabase-js";
import { readLastCatalog, saveCatalog } from "../lib/indexedDb/localCategories";
import { enqueueOperation, listPendingOperations } from "../lib/indexedDb/localOperations";
import type { LocalOperation } from "../lib/indexedDb/localTypes";
import {
    closeLocalShift, expireLocalShifts, openLocalShift, reconcileLocalShifts, shiftDeadline, visibleShift, type LocalShift,
} from "../lib/indexedDb/localShifts";
import { syncCashierShifts } from "../lib/syncCashierShifts";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { TerminalError, terminalRequest, terminalUnavailable, type TerminalResponse } from "../lib/cashierTerminal";
import {
    isOfflineSessionCurrent, rejectSession, rememberSnapshot, sessionForOnlineSignIn, signInForSync, type OfflineSession,
} from "../auth/offlineCashier";
import { CashierPOS } from "./CashierPOS";
import { TerminalDialog } from "./TerminalDialog";
import Throbber from "../../shared/components/Throbber";
const errorText = (error: unknown) => (error instanceof Error ? error.message : "Не удалось выполнить операцию.");
export function CashierWorkspace({ onLogout, offlineSession }: {
    onLogout: () => void;
    offlineSession: OfflineSession | null;
}) {
    const queryClient = useQueryClient();
    const workspaceId = useId();
    const snapshotKey = useMemo(() => ["cashier", "snapshot", workspaceId] as const, [workspaceId]);
    const online = useOnline();
    const [liveChannel, setLiveChannel] = useState<string>();
    const syncTask = useRef<Promise<TerminalResponse> | null>(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [localSession, setLocalSession] = useState(offlineSession);
    const localSessionRef = useRef(offlineSession);
    const [requiresSignIn, setRequiresSignIn] = useState(false);
    const [showSignIn, setShowSignIn] = useState(false);
    const [signInError, setSignInError] = useState("");
    const [shifts, setShifts] = useState<LocalShift[]>([]);
    const [usingCachedSnapshot, setUsingCachedSnapshot] = useState(false);
    const working = useRef(false);
    const storeIdRef = useRef(offlineSession?.snapshot.store.id);
    const sessionIdRef = useRef(offlineSession?.sessionId);

    const snapshot = useQuery({
        queryKey: snapshotKey,
        queryFn: async ({ signal }): Promise<TerminalResponse | null> => {
            try {
                if (!navigator.onLine) {
                    throw new TerminalError("Нет подключения. Каталог откроется, если он сохранён на устройстве.", 0);
                }
                async function refreshCatalog() {
                    signal.throwIfAborted();
                    const getSnapshot = async () => {
                        const response = await terminalRequest<TerminalResponse>(
                            { action: "snapshot" },
                            AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
                        );
                        if (sessionIdRef.current && sessionIdRef.current !== response.sessionId) {
                            throw new TerminalError("Сессия кассира изменилась. Войдите заново.", 401);
                        }
                        return response;
                    };
                    let response = await getSnapshot();
                    signal.throwIfAborted();
                    const { store, cashier } = response.data;
                    const localShifts = await expireLocalShifts(store.id);
                    const operations = await listPendingOperations(store.id);
                    const confirmedIds: string[] = [];
                    const pendingShifts = localShifts.filter((row) => row.openingPending || (row.close && !row.close.sent));
                    const otherCashierPending = operations.some((operation) => operation.cashier_id !== cashier.id) ||
                        pendingShifts.some((row) => row.shift.cashier_id !== cashier.id);
                    let syncError = otherCashierPending ? "На устройстве есть неотправленные данные другого кассира." : "";
                    let useCachedStock = otherCashierPending;
                    let changed = false;

                    if (working.current) {
                        useCachedStock ||= operations.length > 0;
                    } else if (!otherCashierPending) {
                        try {
                            changed = await syncCashierShifts(
                                response.sessionId, pendingShifts, operations, confirmedIds, () => !signal.aborted,
                            );
                        } catch (error) {
                            if (error instanceof TerminalError && error.status === 401) throw error;
                            syncError = `Очередь сохранена на устройстве. Синхронизация приостановлена. ${errorText(error)}`;
                            // A lost reply can leave a committed receipt in the queue. Keep the matched local catalog and queue.
                            useCachedStock ||= !(error instanceof TerminalError && [400, 409].includes(error.status));
                        }
                    }

                    signal.throwIfAborted();
                    if (useCachedStock) {
                        const catalog = await readLastCatalog(store.id);
                        if (!catalog) throw new Error(syncError || "Дождитесь синхронизации сохранённых операций.");
                        response.data = { ...response.data, products: catalog.products, categories: catalog.categories };
                    } else {
                        if (changed || confirmedIds.length || syncError) response = await getSnapshot();
                        signal.throwIfAborted();
                        if (response.data.store.id !== store.id || response.data.cashier.id !== cashier.id) {
                            throw new Error("Сессия кассира изменилась. Обновите данные.");
                        }
                        response.data = await saveCatalog(response.data, confirmedIds);
                    }

                    signal.throwIfAborted();
                    await rememberSnapshot(response);
                    signal.throwIfAborted();
                    const latestShifts = useCachedStock
                        ? await expireLocalShifts(store.id)
                        : await reconcileLocalShifts(store.id, response.data.shift);
                    signal.throwIfAborted();
                    storeIdRef.current = store.id;
                    sessionIdRef.current = response.sessionId;
                    setShifts(latestShifts);
                    setUsingCachedSnapshot(useCachedStock);
                    setRequiresSignIn(false);
                    setError(syncError);
                    return response;
                }

                // Serialize reconciliation across tabs and across cancelled queries in this workspace.
                if (navigator.locks) {
                    return await navigator.locks.request("salebase-cashier-sync", { signal }, refreshCatalog);
                }
                const previous = syncTask.current;
                const task = (async () => {
                    await previous?.catch(() => {});
                    return refreshCatalog();
                })();
                syncTask.current = task;
                try {
                    return await task;
                } finally {
                    if (syncTask.current === task) syncTask.current = null;
                }
            } catch (error) {
                signal.throwIfAborted();
                let reconnectSession: OfflineSession | null = null;
                if (error instanceof TerminalError && error.status === 401) {
                    const sessionId = sessionIdRef.current;
                    if (sessionId) reconnectSession = await sessionForOnlineSignIn(sessionId, error, AbortSignal.any([signal, AbortSignal.timeout(8000)]));
                    signal.throwIfAborted();
                    if (!reconnectSession) {
                        if (sessionId) void rejectSession(sessionId);
                        onLogout();
                        return null;
                    }
                    localSessionRef.current ??= reconnectSession;
                    setLocalSession(localSessionRef.current);
                    setRequiresSignIn(true);
                }

                const storeId = storeIdRef.current;
                const cachedSession = localSessionRef.current ?? reconnectSession;

                if ((reconnectSession || terminalUnavailable(error)) && storeId) {
                    try {
                        if (cachedSession && !await isOfflineSessionCurrent(cachedSession)) {
                            signal.throwIfAborted();
                            onLogout();
                            return null;
                        }
                        const catalog = await readLastCatalog(storeId);
                        const localShifts = await expireLocalShifts(storeId);
                        signal.throwIfAborted();
                        if (catalog) {
                            setShifts(localShifts);
                            setUsingCachedSnapshot(true);
                            const { products, categories } = catalog;
                            const previous = queryClient.getQueryData<TerminalResponse | null>(snapshotKey);
                            setError(reconnectSession ? "" : "Нет связи с сервером. Операции сохраняются на устройстве.");
                            if (previous) return { ...previous, data: { ...previous.data, products, categories } };
                            if (!cachedSession || cachedSession.expiresAt <= Date.now()) return null;
                            return {
                                sessionId: cachedSession.sessionId,
                                data: { ...cachedSession.snapshot, products, categories },
                            };
                        }
                    } catch (cacheError) {
                        signal.throwIfAborted();
                        console.warn("Не удалось прочитать каталог из IndexedDB", cacheError);
                    }
                }

                signal.throwIfAborted();
                setError("");
                throw error;
            }
        },
        networkMode: "always",
        gcTime: 0,
        refetchInterval: (query) => {
            const channel = query.state.data?.priceChannel;
            return online && !busy && (!channel || channel !== liveChannel) ? 15_000 : false;
        },
        refetchIntervalInBackground: true,
        refetchOnWindowFocus: () => !working.current,
        refetchOnReconnect: () => !working.current,
    });
    const terminal = snapshot.data ?? null;
    const { refetch } = snapshot;
    const load = useCallback(async () => {
        await refetch({ cancelRefetch: false });
    }, [refetch]);
    const actionMutation = useMutation({ mutationFn: (action: () => Promise<void>) => action() });
    const reconnectMutation = useMutation({
        mutationFn: ({ session, pin }: { session: OfflineSession; pin: string }) => signInForSync(session, pin),
    });

    const shift = terminal ? visibleShift(terminal.data.shift, shifts, usingCachedSnapshot) : null;

    async function queueOperation(operation: LocalOperation) {
        if (localSession && !await isOfflineSessionCurrent(localSession)) {
            onLogout();
            throw new Error("Локальная сессия кассира завершена. Войдите заново.");
        }
        if (shift?.id !== operation.shift_id || shift.cashier_id !== operation.cashier_id) {
            throw new Error("Смена уже закрыта. Откройте новую смену.");
        }
        const products = await enqueueOperation(operation, shift);
        queryClient.setQueryData<TerminalResponse | null>(snapshotKey, (previous) => previous?.data.store.id === operation.store_id
            ? { ...previous, data: { ...previous.data, products } }
            : previous);
    }

    const ownLocalShift = shifts.find((row) => !row.close && row.shift.cashier_id === terminal?.data.cashier.id);
    const timedShift = ownLocalShift?.shift ?? terminal?.data.shift;
    const shiftExpiry = timedShift && timedShift.cashier_id === terminal?.data.cashier.id &&
        !shifts.some((row) => row.shift.id === timedShift.id && row.close) ? shiftDeadline(timedShift) : undefined;
    const storeId = terminal?.data.store.id;
    useEffect(() => {
        if (shiftExpiry === undefined || !storeId || !timedShift) return;
        let active = true;
        let timer: number | undefined;
        const closeExpired = async () => {
            window.clearTimeout(timer);
            const remaining = shiftExpiry - Date.now();
            if (remaining > 0) {
                timer = window.setTimeout(() => void closeExpired(), remaining);
                return;
            }
            try {
                const localShifts = ownLocalShift
                    ? await expireLocalShifts(storeId)
                    : await closeLocalShift(storeId, timedShift, null);
                if (!active) return;
                setShifts(localShifts);
                setNotice("Смена закрыта автоматически по истечении срока.");
                if (navigator.onLine && !working.current) void load();
            } catch (failure) {
                if (active) setError(errorText(failure));
            }
        };
        timer = window.setTimeout(() => void closeExpired(), Math.max(0, shiftExpiry - Date.now()));
        const checkExpiry = () => void closeExpired();
        document.addEventListener("visibilitychange", checkExpiry);
        return () => {
            active = false;
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", checkExpiry);
        };
    }, [load, ownLocalShift, shiftExpiry, storeId, timedShift]);

    const priceChannel = terminal?.priceChannel;
    const expiresAt = terminal?.data.expires_at;
    const expiry = expiresAt ? Date.parse(expiresAt) : localSession?.expiresAt;

    useEffect(() => {
        if (expiry === undefined || !Number.isFinite(expiry)) return;
        const checkExpiry = () => {
            if (Date.now() >= expiry) onLogout();
        };
        const timer = window.setTimeout(checkExpiry, Math.max(0, expiry - Date.now()));
        window.addEventListener("focus", checkExpiry);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("focus", checkExpiry);
        };
    }, [expiry, onLogout]);

    useEffect(() => {
        let active = true;
        let timer: number | undefined;
        let realtime: RealtimeClient | undefined;

        function canRefresh() {
            return !working.current && queryClient.isFetching({ queryKey: snapshotKey }) === 0;
        }

        function refreshWhenIdle() {
            timer = undefined;
            if (!active || !navigator.onLine) return;
            if (!canRefresh()) {
                timer = window.setTimeout(refreshWhenIdle, 250);
                return;
            }
            void load();
        }

        function requestRefresh() {
            if (active && timer === undefined) timer = window.setTimeout(refreshWhenIdle, 100);
        }

        const url = import.meta.env.VITE_SUPABASE_URL;
        const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        if (priceChannel && url && key) {
            const endpoint = new URL("realtime/v1", url.replace(/\/?$/, "/"));
            endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
            realtime = new RealtimeClient(endpoint.href, { params: { apikey: key } });
            realtime.channel(priceChannel, { config: { private: true } })
                .on("broadcast", { event: "price_changed" }, requestRefresh)
                .on("broadcast", { event: "snapshot_changed" }, requestRefresh)
                .subscribe((status) => {
                    if (!active) return;
                    setLiveChannel(status === "SUBSCRIBED" ? priceChannel : undefined);
                    if (status === "SUBSCRIBED") requestRefresh();
                });
        }

        return () => {
            active = false;
            window.clearTimeout(timer);
            void realtime?.removeAllChannels();
        };
    }, [load, priceChannel, queryClient, snapshotKey]);

    async function reconnect(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (working.current || !localSession) return;
        const form = event.currentTarget;
        const pin = new FormData(form).get("pin");
        if (typeof pin !== "string" || !/^\d{4,12}$/.test(pin)) return;

        working.current = true;
        setBusy(true);
        setSignInError("");
        form.reset();
        try {
            await queryClient.cancelQueries({ queryKey: snapshotKey });
            const result = await reconnectMutation.mutateAsync({ session: localSession, pin });
            sessionIdRef.current = result.sessionId;
            queryClient.setQueryData<TerminalResponse | null>(snapshotKey, (previous) => previous && {
                sessionId: result.sessionId,
                data: { ...previous.data, expires_at: result.expires_at },
            });
            localSessionRef.current = null;
            setLocalSession(null);
            setRequiresSignIn(false);
            setShowSignIn(false);
        } catch (failure) {
            setSignInError(errorText(failure));
            return;
        } finally {
            reconnectMutation.reset();
            working.current = false;
            setBusy(false);
        }
        void load();
    }

    async function run(action: () => Promise<void>, success: string, refreshInBackground = false) {
        if (working.current) return;
        if (expiry !== undefined && Date.now() >= expiry) {
            onLogout();
            return;
        }

        working.current = true;
        setBusy(true);
        setError("");
        setNotice("");

        let saved = false;
        try {
            await queryClient.cancelQueries({ queryKey: snapshotKey });
            await actionMutation.mutateAsync(action);
            saved = true;
            setNotice(success);
            if (!refreshInBackground) await load();
        } catch (error) {
            if (error instanceof TerminalError && error.status === 401) {
                const sessionId = sessionIdRef.current;
                const reconnectSession = sessionId
                    ? await sessionForOnlineSignIn(sessionId, error, AbortSignal.timeout(8000))
                    : null;
                if (reconnectSession) {
                    localSessionRef.current ??= reconnectSession;
                    setLocalSession(localSessionRef.current);
                    setRequiresSignIn(true);
                    setError("Для этого действия войдите онлайн.");
                    return;
                }
                if (sessionId) void rejectSession(sessionId);
                onLogout();
                return;
            }
            setError(errorText(error));
        } finally {
            working.current = false;
            setBusy(false);
            if (saved && refreshInBackground && navigator.onLine) void load();
        }
    }

    async function changeShift(cash: number, action: "open" | "close") {
        if (!terminal) return;
        if (localSession && !await isOfflineSessionCurrent(localSession)) {
            onLogout();
            throw new Error("Локальная сессия кассира завершена. Войдите заново.");
        }
        if (!Number.isFinite(cash) || cash < 0 || cash >= 10_000_000_000 ||
            Math.abs(cash * 100 - Math.round(cash * 100)) > 0.0001) {
            throw new Error("Введите корректную сумму наличных.");
        }
        if (action === "open") {
            setShifts(await openLocalShift(
                { ...terminal.data, shift }, cash, !navigator.onLine || usingCachedSnapshot || requiresSignIn,
            ));
        } else if (shift?.cashier_id === terminal.data.cashier.id) {
            setShifts(await closeLocalShift(terminal.data.store.id, shift, cash));
        } else {
            throw new Error("Смена уже закрыта.");
        }
    }

    const displayedError = error || (snapshot.isError ? errorText(snapshot.error) : "");
    const syncNotice = requiresSignIn && (
        <div className="pos-shift-warning">
            <span role="status">Для синхронизации войдите онлайн. Продажи пока сохраняются на устройстве.</span>
            <button type="button" className={ui.button} disabled={busy} onClick={() => {
                setSignInError("");
                setShowSignIn(true);
            }}>
                Войти онлайн
            </button>
        </div>
    );

    return (
        <main className="pos-page">
            {showSignIn && (
                <TerminalDialog title="Войти онлайн" onClose={() => {
                    if (!working.current) setShowSignIn(false);
                }}>
                    <form onSubmit={reconnect} aria-busy={busy}>
                        <fieldset className={ui.fieldset} disabled={busy}>
                            <label className={ui.label}>
                                PIN кассира {localSession?.snapshot.cashier.name}
                                <input className={ui.input} type="password" name="pin" autoComplete="current-password"
                                    inputMode="numeric" pattern="[0-9]{4,12}" maxLength={12} required autoFocus />
                            </label>
                            {signInError && <p className={ui.error} role="alert">{signInError}</p>}
                            <button className={ui.buttonBase + " button-primary"} type="submit">Войти</button>
                        </fieldset>
                    </form>
                </TerminalDialog>
            )}
            {terminal ? (
                <CashierPOS
                    key={terminal.data.cashier.id}
                    sessionId={terminal.sessionId}
                    snapshot={{ ...terminal.data, shift }}
                    busy={busy}
                    refresh={load}
                    logout={onLogout}
                    queueOperation={queueOperation}
                    changeShift={changeShift}
                    run={run}
                    error={displayedError}
                    notice={notice}
                    syncNotice={syncNotice}
                />
            ) : (
                <div className="mx-auto mt-[15vh] max-w-lg text-center [&_h1]:mb-4 [&_button]:m-2">
                    <h1 className={ui.title}>Рабочее место кассира</h1>
                    {syncNotice}
                    {displayedError ? (
                        <>
                            <p role="alert">{displayedError}</p>
                            <button className={ui.button} onClick={() => void load()}>
                                Повторить
                            </button>
                            <button
                                className={ui.button}
                                disabled={busy}
                                onClick={() =>
                                    void run(async () => {
                                        await terminalRequest({
                                            action: "logout",
                                        });
                                        onLogout();
                                    }, "")
                                }
                            >
                                Выйти из кассы
                            </button>
                        </>
                    ) : (
                        <Throbber label="Загрузка товаров и смены..." className="min-h-vh"/>
                    )}
                </div>
            )}
        </main>
    );
}
