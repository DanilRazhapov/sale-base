import { onlineManager, QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

export function createQueryClient() {
    onlineManager.setOnline(navigator.onLine);
    return new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            // Cashier writes can run against IndexedDB while offline.
            mutations: { networkMode: "always", retry: false, gcTime: 0 },
        },
    });
}

const subscribeOnline = (listener: () => void) => onlineManager.subscribe(listener);
const isOnline = () => onlineManager.isOnline();

export function useOnline() {
    return useSyncExternalStore(subscribeOnline, isOnline);
}
