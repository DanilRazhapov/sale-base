import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useOnline } from "../../shared/lib/queryClient";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { TerminalError, terminalRequest } from "../lib/cashierTerminal";
import { watchSignedOutShiftExpiry } from "../lib/indexedDb/localShifts";
import { CashierSessionContext } from "./session";
import { flushPendingLogout, readCachedSessionId, rejectSession, type OfflineSession } from "./offlineCashier";

const restoreKey = ["cashier", "restore-session"] as const;

export function CashierSessionProvider({ children }: { children: ReactNode }) {
    const queryClient = useQueryClient();
    const online = useOnline();
    const [sessionOverride, setSessionOverride] = useState<boolean | null>(null);
    const [offlineSession, setOfflineSession] = useState<OfflineSession | null>(null);

    const startSession = useCallback((offline: OfflineSession | null) => {
        setOfflineSession(offline);
        setSessionOverride(true);
        void queryClient.cancelQueries({ queryKey: restoreKey });
    }, [queryClient]);
    const endSession = useCallback(() => {
        setOfflineSession(null);
        setSessionOverride(false);
    }, []);

    const restore = useQuery({
        queryKey: restoreKey,
        enabled: sessionOverride === null,
        networkMode: "always",
        staleTime: Infinity,
        gcTime: 0,
        queryFn: async ({ signal }) => {
            let cachedSessionId: string | undefined;
            try {
                if (!navigator.onLine || await flushPendingLogout()) return false;
                cachedSessionId = await readCachedSessionId();
                signal.throwIfAborted();
                await terminalRequest({ action: "snapshot" }, AbortSignal.any([signal, AbortSignal.timeout(8000)]));
                return true;
            } catch (error) {
                signal.throwIfAborted();
                if (cachedSessionId && error instanceof TerminalError &&
                    error.status === 401 && error.code !== "CASHIER_SESSION_MISSING") {
                    await rejectSession(cachedSessionId);
                }
                return false;
            }
        },
    });
    const cashierSession = sessionOverride ?? restore.data ?? (restore.isError ? false : null);
    const loading = cashierSession === null && online;

    useQuery({
        queryKey: ["cashier", "pending-logout"],
        enabled: cashierSession === false && online,
        queryFn: () => flushPendingLogout(),
        refetchOnWindowFocus: false,
        gcTime: 0,
    });

    useEffect(() => {
        if (cashierSession === false) return watchSignedOutShiftExpiry();
    }, [cashierSession]);

    return (
        <CashierSessionContext.Provider value={{ cashierSession, loading, offlineSession, startSession, endSession }}>
            {children}
        </CashierSessionContext.Provider>
    );
}
