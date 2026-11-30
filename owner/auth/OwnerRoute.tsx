import { skipToken, useMutation, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ownerKeys } from "../lib/queryKeys";
import { Navigate, useLocation } from "react-router-dom";
import { useOwnerSession } from "./session";
import { supabase } from "../lib/supabase";
import { ui } from "../../shared/lib/ui";

type OwnerRouteProps = { children: ReactNode };

export function OwnerRoute({ children }: OwnerRouteProps) {
    const { owner } = useOwnerSession();
    const { pathname, search, hash } = useLocation();
    const userId = owner?.user.id;
    const access = useQuery({
        queryKey: ownerKeys.access(userId ?? ""),
        queryFn: userId ? async ({ signal }) => {
            const { data: { user }, error: authError } = await supabase.auth.getUser();
            if (authError) throw authError;
            if (user?.id !== userId) return false;

            const { data: profile, error } = await supabase.from("profiles")
                .select("is_active").eq("id", userId).abortSignal(signal).maybeSingle();
            if (error) throw error;
            return profile?.is_active === true;
        } : skipToken,
        networkMode: "always",
        refetchOnWindowFocus: false,
        gcTime: 0,
    });
    const logout = useMutation({
        mutationFn: async () => {
            const { error } = await supabase.auth.signOut({ scope: "local" });
            if (error) throw error;
        },
    });

    if (!owner) {
        return <Navigate to="/login/owner" state={{ from: { pathname, search, hash } }} replace />;
    }
    if (access.isPending)
        return (
            <div className="session-loading" role="status">
                Проверяем доступ…
            </div>
        );
    if (access.isError || !access.data)
        return (
            <main className="login-page">
                <section className="login-card">
                    <h1 className={ui.title}>Кабинет владельца недоступен</h1>
                    <p>Не удалось подтвердить активный профиль владельца. Попробуйте войти снова.</p>
                    {logout.isError && (
                        <p className={ui.error} role="alert">
                            Не удалось выйти. Проверьте подключение и попробуйте снова.
                        </p>
                    )}
                    <button className={ui.button} type="button" disabled={logout.isPending} onClick={() => logout.mutate()}>
                        Выйти из аккаунта
                    </button>
                </section>
            </main>
        );
    return children;
}
