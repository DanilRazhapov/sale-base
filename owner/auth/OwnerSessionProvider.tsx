import { useQueryClient } from "@tanstack/react-query";
import { ownerKeys } from "../lib/queryKeys";
import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { OwnerSessionContext } from "./session";

export function OwnerSessionProvider({ children }: { children: ReactNode }) {
    const queryClient = useQueryClient();
    const [owner, setOwner] = useState<Session | null>(null);
    const [loading, setLoading] = useState(navigator.onLine);

    useEffect(() => {
        let userId: string | undefined;
        // Supabase emits INITIAL_SESSION after reading its persisted session.
        const offline = () => setLoading(false);
        window.addEventListener("offline", offline);
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
            if (userId && userId !== session?.user.id) {
                queryClient.removeQueries({ queryKey: ownerKeys.account(userId) });
            }
            userId = session?.user.id;
            setOwner(session);
            setLoading(false);
        });

        return () => {
            window.removeEventListener("offline", offline);
            data.subscription.unsubscribe();
        };
    }, [queryClient]);

    return (
        <OwnerSessionContext.Provider value={{ owner, loading }}>
            {children}
        </OwnerSessionContext.Provider>
    );
}
