import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { AppState, StatusBar, Text } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ThemeProvider, useTheme } from "./components/theme";
import { Card, Page, ReadStatus, useStyles } from "./components/ui";
import { isConfigured, supabase } from "./lib/supabase";
import { AuthScreen, OwnerAccess } from "./screens/Auth";
import { Workspace } from "./screens/Workspace";

const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 20_000, retry: 1 } },
});

function SessionGate() {
    const [session, setSession] = useState<Session | null | undefined>(undefined);

    useEffect(() => {
        let userId: string | undefined;
        const { data } = supabase.auth.onAuthStateChange((_event, next) => {
            if (userId && next?.user.id !== userId) queryClient.clear();
            userId = next?.user.id;
            setSession(next);
        });
        function setForeground(state: string | null | undefined) {
            const active = state === "active";
            focusManager.setFocused(active);
            if (active) void supabase.auth.startAutoRefresh();
            else void supabase.auth.stopAutoRefresh();
        }
        setForeground(AppState.currentState);
        const subscription = AppState.addEventListener("change", setForeground);
        return () => {
            subscription.remove();
            data.subscription.unsubscribe();
            void supabase.auth.stopAutoRefresh();
        };
    }, []);

    if (session === undefined) return <Page><ReadStatus label="Загружаем кабинет…" pending error={null} retry={() => {}} /></Page>;
    if (!session) return <AuthScreen />;
    return <OwnerAccess key={session.user.id} session={session}><Workspace user={session.user} /></OwnerAccess>;
}

function AppContent() {
    const { scheme } = useTheme();
    const styles = useStyles();
    return (
        <>
            <StatusBar barStyle={scheme === "dark" ? "light-content" : "dark-content"} />
            <SafeAreaView style={styles.fill}>
                <QueryClientProvider client={queryClient}>
                    {isConfigured ? <SessionGate /> : <Page><Card>
                        <Text accessibilityRole="header" style={styles.sectionTitle}>Подключение SaleBase</Text>
                        <Text style={styles.text}>Заполните EXPO_PUBLIC_SUPABASE_URL и EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
                            в owner-mobile/.env.local, затем перезапустите Expo.</Text>
                    </Card></Page>}
                </QueryClientProvider>
            </SafeAreaView>
        </>
    );
}

export default function App() {
    return <SafeAreaProvider><ThemeProvider><AppContent /></ThemeProvider></SafeAreaProvider>;
}
