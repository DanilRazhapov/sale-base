import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Store } from "../../../shared/owner/catalog";
import { useTheme } from "../components/theme";
import { ActionRow, Button, Card, Feedback, Field, Icon, IconButton, Page, ReadStatus, Sheet, useAction, useStyles, type IconName } from "../components/ui";
import { invokeOwner, ownerKeys, readCatalog, readStores } from "../lib/ownerApi";
import { supabase } from "../lib/supabase";
import { Catalog } from "./Catalog";
import { Dashboard } from "./Dashboard";
import { Devices, Operations } from "./Operations";

type Tab = "dashboard" | "catalog" | "operations";
const tabs: { id: Tab; label: string; icon: IconName }[] = [
    { id: "dashboard", label: "Обзор", icon: "grid-outline" },
    { id: "catalog", label: "Товары", icon: "pricetags-outline" },
    { id: "operations", label: "Операции", icon: "receipt-outline" },
];

export function Workspace({ user }: { user: User }) {
    const styles = useStyles();
    const [selectedId, setSelectedId] = useState<string>();
    const [panel, setPanel] = useState<"stores" | "create" | "account" | "devices" | null>(null);
    const queryClient = useQueryClient();
    const action = useAction();
    const stores = useQuery({ queryKey: ownerKeys.stores(user.id), queryFn: ({ signal }) => readStores(user.id, signal) });
    const store = stores.data?.find((item) => item.id === selectedId) ?? stores.data?.[0];
    const close = () => setPanel(null);
    const showStores = () => setPanel("stores");
    const showAccount = () => setPanel("account");

    async function storeCreated(storeId: string) {
        await queryClient.invalidateQueries({ queryKey: ownerKeys.stores(user.id) });
        setSelectedId(storeId);
        close();
    }

    return <>
        <View style={styles.fill}>
            {store ? <StoreWorkspace key={store.id} userId={user.id} store={store} onStores={showStores} onAccount={showAccount} /> : <>
                <Page>
                    <Text accessibilityRole="header" style={styles.title}>Магазины</Text>
                    <ReadStatus pending={stores.isPending} label="Загружаем магазины…" error={stores.error}
                        retry={() => void stores.refetch()} />
                    {stores.data?.length === 0 && <Card>
                        <Text style={styles.sectionTitle}>Создайте первый магазин</Text>
                        <Button label="Создать магазин" icon="add" variant="primary" onPress={() => setPanel("create")} />
                    </Card>}
                </Page>
                <WorkspaceNavigation onStores={showStores} onAccount={showAccount} />
            </>}
        </View>
        {panel === "stores" && <Sheet title="Магазины" onClose={close}>
            <ReadStatus pending={stores.isPending} label="Загружаем магазины…" error={stores.error} retry={() => void stores.refetch()} />
            {stores.data?.map((item) => (
                <ActionRow key={item.id} title={item.name} subtitle={item.address} icon="storefront-outline"
                    onPress={() => { setSelectedId(item.id); close(); }} />
            ))}
            <Button label="Создать магазин" icon="add" variant="primary" onPress={() => setPanel("create")} />
        </Sheet>}
        {panel === "create" && <CreateStore onClose={close} onCreated={storeCreated} />}
        {panel === "account" && <Sheet title="Аккаунт" onClose={() => { if (!action.busy) close(); }}>
            <Card>
                <Text style={styles.label}>{user.user_metadata.full_name || user.email || "Владелец"}</Text>
                {user.user_metadata.full_name && user.email && <Text style={styles.muted}>{user.email}</Text>}
            </Card>
            <ThemeControls />
            {store && <ActionRow title="Кассовые устройства" subtitle={store.name} icon="hardware-chip-outline"
                onPress={() => setPanel("devices")} />}
            <Feedback error={action.error} />
            <Button label="Выйти из аккаунта" icon="log-out-outline" disabled={action.busy} onPress={() => void action.run(async () => {
                const { error } = await supabase.auth.signOut({ scope: "local" });
                if (error) throw error;
            })} />
        </Sheet>}
        {panel === "devices" && store && <Devices userId={user.id} storeId={store.id} onClose={close} />}
    </>;
}

function ThemeControls() {
    const { scheme, preference, setPreference } = useTheme();
    const styles = useStyles();
    const resetHint = "Вернуть тему телефона";
    return <Card>
        <View style={styles.row}>
            <View style={styles.grow}>
                <Text style={styles.label}>Тема</Text>
                <Text style={styles.muted}>{preference === "system" ? "Как на телефоне" : "Повторное нажатие вернёт тему телефона."}</Text>
            </View>
            <IconButton label="Тёмная тема" name="moon-outline" selected={scheme === "dark"}
                hint={preference === "dark" ? resetHint : undefined}
                onPress={() => setPreference(preference === "dark" ? "system" : "dark")} />
            <IconButton label="Светлая тема" name="sunny-outline" selected={scheme === "light"}
                hint={preference === "light" ? resetHint : undefined}
                onPress={() => setPreference(preference === "light" ? "system" : "light")} />
        </View>
    </Card>;
}

function StoreWorkspace({ userId, store, onStores, onAccount }: {
    userId: string; store: Store; onStores: () => void; onAccount: () => void;
}) {
    const [tab, setTab] = useState<Tab>("dashboard");
    const queryClient = useQueryClient();
    const key = ownerKeys.store(userId, store.id);
    const catalog = useQuery({
        queryKey: [...key, "catalog"],
        queryFn: ({ signal }) => readCatalog(store.id, signal),
    });
    const refresh = () => void catalog.refetch();
    const onChange = () => queryClient.invalidateQueries({ queryKey: key });
    return <>
        {tab === "dashboard" && <Dashboard store={store} userId={userId} />}
        {tab === "catalog" && <Catalog storeId={store.id}
            products={catalog.data?.products} categories={catalog.data?.categories ?? []}
            pending={catalog.isPending} error={catalog.error} refresh={refresh} refreshing={catalog.isRefetching} onChange={onChange} />}
        {tab === "operations" && <Operations storeId={store.id} userId={userId} products={catalog.data?.products ?? []} onChange={onChange} />}
        <WorkspaceNavigation storeTabs={{ name: store.name, selected: tab, onSelect: setTab }}
            onStores={onStores} onAccount={onAccount} />
    </>;
}

function WorkspaceNavigation({ storeTabs, onStores, onAccount }: {
    storeTabs?: { name: string; selected: Tab; onSelect: (tab: Tab) => void };
    onStores: () => void; onAccount: () => void;
}) {
    const { colors } = useTheme();
    return <View style={[workspaceStyles.navigation, { backgroundColor: colors.paper, borderColor: colors.line }]}>
        {storeTabs && tabs.map((item) => <NavigationButton key={item.id} label={item.label} icon={item.icon}
            selected={item.id === storeTabs.selected} onPress={() => storeTabs.onSelect(item.id)} />)}
        <NavigationButton label="Магазины" icon="storefront-outline" onPress={onStores}
            accessibilityLabel={storeTabs ? `Магазины. Текущий магазин ${storeTabs.name}` : undefined} />
        <NavigationButton label="Профиль" icon="person-outline" onPress={onAccount} />
    </View>;
}

function NavigationButton({ label, icon, selected, onPress, accessibilityLabel }: {
    label: string; icon: IconName; selected?: boolean; onPress: () => void; accessibilityLabel?: string;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    return <Pressable accessibilityRole={selected === undefined ? "button" : "tab"} accessibilityState={{ selected }}
        accessibilityLabel={accessibilityLabel ?? label} onPress={onPress}
        style={({ pressed }) => [workspaceStyles.navItem, pressed && styles.dim]}>
        <View style={[workspaceStyles.navIcon, selected && { backgroundColor: colors.lime }]}>
            <Icon name={icon} size={21} color={selected ? colors.onLime : colors.muted} />
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[workspaceStyles.navLabel,
            selected ? { color: colors.ink, fontWeight: "800" } : { color: colors.muted }]}>{label}</Text>
    </Pressable>;
}

function CreateStore({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => Promise<void> }) {
    const [name, setName] = useState("");
    const [address, setAddress] = useState("");
    const action = useAction();
    return <Sheet title="Создать магазин" onClose={() => { if (!action.busy) onClose(); }}>
        <Card>
            <Field label="Название магазина" value={name} onChangeText={setName} maxLength={120} editable={!action.busy} />
            <Field label="Адрес" value={address} onChangeText={setAddress} maxLength={500} editable={!action.busy} />
            <Feedback error={action.error} />
            <Button label={action.busy ? "Создаём магазин…" : "Создать магазин"} variant="primary" disabled={action.busy}
                onPress={() => void action.run(async () => {
                    if (!name.trim() || !address.trim()) throw new Error("Введите название и адрес магазина.");
                    const result = await invokeOwner<{ store: { id: string } }>("create-store", { name: name.trim(), address: address.trim() });
                    if (!result?.store?.id) throw new Error("Сервис не вернул ID магазина. Проверьте список магазинов.");
                    await onCreated(result.store.id);
                })} />
        </Card>
    </Sheet>;
}

const workspaceStyles = StyleSheet.create({
    navigation: { width: "100%", maxWidth: 720, alignSelf: "center", flexDirection: "row",
        borderTopWidth: 1, paddingHorizontal: 4, paddingVertical: 7 },
    navItem: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", gap: 3, minHeight: 50 },
    navIcon: { minWidth: 44, height: 31, borderRadius: 10, alignItems: "center", justifyContent: "center" },
    navLabel: { width: "100%", fontSize: 11, fontWeight: "600", textAlign: "center" },
});
