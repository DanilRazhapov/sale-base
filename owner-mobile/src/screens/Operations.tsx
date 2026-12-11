import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import type { Product } from "../../../shared/owner/catalog";
import { previousPriceLabel } from "../../../shared/lib/formatters";
import { dashboardMoney } from "../../../shared/owner/dashboard";
import { Button, Card, Choices, Feedback, Field, Page, ReadStatus, Sheet, useAction, useStyles } from "../components/ui";
import { invokeOwner, ownerKeys, ownerRpc, readDevices, readOperations } from "../lib/ownerApi";

function localTime(value: string) {
    return new Date(value).toLocaleString("ru-RU", {
        timeZone: "Asia/Bishkek", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
}

const sections = [
    { value: "shifts", label: "Смены" }, { value: "movements", label: "Движения" }, { value: "cashiers", label: "Кассиры" },
];
const movementLabels: Record<string, string> = {
    receipt: "Приход", income: "Приход", sale: "Продажа", writeoff: "Списание", adjustment: "Корректировка", expense: "Расход",
};

type StoreProps = { userId: string; storeId: string; onChange: () => Promise<void> };

export function Operations({ userId, storeId, products, onChange }: StoreProps & { products: Product[] }) {
    const styles = useStyles();
    const [section, setSection] = useState("shifts");
    const [creating, setCreating] = useState(false);
    const action = useAction();
    const operations = useQuery({
        queryKey: [...ownerKeys.store(userId, storeId), "operations"],
        queryFn: ({ signal }) => readOperations(storeId, signal),
        refetchInterval: 15_000,
    });
    const data = operations.data;
    const cashierNames = new Map(data?.cashiers.map((cashier) => [cashier.id, cashier.name]));
    const productNames = new Map(products.map((product) => [product.id, product.name]));

    return <>
        <Page refreshing={operations.isRefetching} onRefresh={() => void operations.refetch()}>
            <Text accessibilityRole="header" style={styles.title}>Операции</Text>
            <Choices value={section} options={sections} onChange={setSection} />
            <ReadStatus pending={operations.isPending} label="Загружаем операции…" error={operations.error}
                retry={() => void operations.refetch()} />
            <Feedback error={action.error} notice={action.notice} />
            {section === "shifts" && data && <>
                {!data.shifts.length && <Card><Text style={styles.muted}>Смен пока нет.</Text></Card>}
                {data.shifts.map((shift) => <Card key={shift.id}>
                    <Text style={styles.label}>{cashierNames.get(shift.cashier_id) ?? "Кассир недоступен"}</Text>
                    <Text style={styles.muted}>Открыта · {localTime(shift.opened_at)}</Text>
                    <Text style={styles.text}>Начальная сумма · {dashboardMoney(Number(shift.opening_cash))}</Text>
                    {shift.closed_at ? <>
                        <Text style={styles.muted}>Закрыта · {localTime(shift.closed_at)}</Text>
                        <Text style={styles.text}>По расчёту · {shift.expected_cash === null ? "—" : dashboardMoney(Number(shift.expected_cash))}</Text>
                        <Text style={styles.text}>Наличные · {shift.closing_cash === null ? "Не пересчитано" : dashboardMoney(Number(shift.closing_cash))}</Text>
                        {shift.closing_cash !== null && shift.expected_cash !== null && <Text style={styles.text}>
                            Разница · {dashboardMoney(Number(shift.closing_cash) - Number(shift.expected_cash))}
                        </Text>}
                    </> : <Text style={styles.label}>Выручка смены · {dashboardMoney(data.revenue)}</Text>}
                </Card>)}
            </>}
            {section === "movements" && data && <>
                {!data.movements.length && <Card><Text style={styles.muted}>Движений пока нет.</Text></Card>}
                {data.movements.map((movement) => <Card key={movement.id}>
                    <View style={styles.row}>
                        <Text style={[styles.label, styles.grow]}>{productNames.get(movement.product_id) ?? "Товар недоступен"}</Text>
                        <Text style={styles.label}>{movement.direction > 0 ? "+" : "−"}{movement.quantity}</Text>
                    </View>
                    <Text style={styles.text}>{movement.note || (movement.price_at_time !== null ? "Продажа"
                        : movementLabels[movement.movement_type] ?? movement.movement_type)}</Text>
                    <Text style={styles.muted}>{localTime(movement.created_at)} · {movement.cashier_id
                        ? cashierNames.get(movement.cashier_id) ?? "Кассир недоступен"
                        : movement.created_by ? "Владелец" : "Автор недоступен"}</Text>
                    {movement.price_at_time !== null && <Text style={styles.label}>
                        {dashboardMoney(Math.round(Number(movement.price_at_time) * Number(movement.quantity) * 100) / 100)}
                    </Text>}
                    {movement.sold_at_previous_price && movement.price_at_time !== null && <Text style={styles.muted}>
                        {previousPriceLabel(movement.price_at_time, movement.catalog_price_at_sync)}
                    </Text>}
                </Card>)}
            </>}
            {section === "cashiers" && <>
                <Button label="Добавить кассира" icon="person-add-outline" variant="primary" onPress={() => setCreating(true)} />
                {data?.cashiers.map((cashier) => <Card key={cashier.id}>
                    <View style={styles.row}>
                        <View style={styles.grow}>
                            <Text style={styles.label}>{cashier.name}</Text>
                            <Text style={styles.muted}>{cashier.is_active ? "Активен" : "Заблокирован"}</Text>
                        </View>
                    </View>
                    <Button label={cashier.is_active ? "Заблокировать" : "Разблокировать"} disabled={action.busy}
                        onPress={() => {
                            const toggle = () => void action.run(async () => {
                                await ownerRpc("set_store_cashier_active", {
                                    p_store_id: storeId, p_cashier_id: cashier.id, p_active: !cashier.is_active,
                                });
                                await onChange();
                            }, cashier.is_active ? "Кассир заблокирован." : "Кассир разблокирован.");
                            if (cashier.is_active) Alert.alert("Заблокировать «" + cashier.name + "»?", "Текущая смена кассира закроется.", [
                                { text: "Отмена", style: "cancel" }, { text: "Заблокировать", style: "destructive", onPress: toggle },
                            ]);
                            else toggle();
                        }} />
                </Card>)}
            </>}
        </Page>
        {creating && <CreateCashier storeId={storeId} onClose={() => setCreating(false)} onChange={onChange} />}
    </>;
}

function CreateCashier({ storeId, onClose, onChange }: { storeId: string; onClose: () => void; onChange: () => Promise<void> }) {
    const [name, setName] = useState("");
    const [pin, setPin] = useState("");
    const action = useAction();
    return <Sheet title="Добавить кассира" onClose={() => { if (!action.busy) onClose(); }}>
        <Card>
            <Field label="Имя кассира" value={name} onChangeText={setName} maxLength={120} editable={!action.busy} />
            <Field label="PIN · от 4 до 12 цифр" value={pin} onChangeText={setPin} secureTextEntry
                maxLength={12} keyboardType="number-pad" editable={!action.busy} />
            <Feedback error={action.error} notice={action.notice} />
            <Button label={action.busy ? "Создаём кассира…" : "Создать кассира"} variant="primary" disabled={action.busy}
                onPress={() => void action.run(async () => {
                    if (!name.trim() || !/^\d{4,12}$/.test(pin)) throw new Error("Введите имя и PIN длиной от 4 до 12 цифр.");
                    const result = await invokeOwner<{ cashier: { id: string } }>("create-cashier", { store_id: storeId, name: name.trim(), pin });
                    if (!result?.cashier?.id) throw new Error("Сервис не подтвердил создание кассира. Проверьте список кассиров.");
                    setName("");
                    setPin("");
                    await onChange();
                }, "Кассир добавлен.")} />
        </Card>
    </Sheet>;
}

export function Devices({ userId, storeId, onClose }: Omit<StoreProps, "onChange"> & { onClose: () => void }) {
    const styles = useStyles();
    const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
    const [now, setNow] = useState(Date.now);
    const action = useAction();
    const devices = useQuery({
        queryKey: [...ownerKeys.store(userId, storeId), "devices"],
        queryFn: ({ signal }) => readDevices(storeId, signal),
    });
    const remaining = code ? Math.max(0, Math.ceil((Date.parse(code.expires_at) - now) / 1000)) : 0;
    const retry = () => void devices.refetch();
    useEffect(() => {
        if (remaining === 0) return;
        const timer = setTimeout(() => setNow(Date.now()), 1000);
        return () => clearTimeout(timer);
    }, [remaining, now]);

    return <Sheet title="Кассовые устройства" onClose={() => { if (!action.busy) onClose(); }}>
        <Card>
            <Text style={styles.label}>Код подключения кассы</Text>
            {code && (remaining > 0 ? <View style={styles.stack}>
                <Text style={styles.title} selectable>{code.code}</Text>
                <Text style={styles.muted}>Истекает в {localTime(code.expires_at)}</Text>
            </View> : <Text style={styles.muted}>Срок действия кода истёк.</Text>)}
            <Feedback error={action.error} notice={action.notice} />
            <Button label="Создать код" variant="primary" icon="key-outline" disabled={action.busy}
                onPress={() => void action.run(async () => {
                    const result = await invokeOwner<{ code: string; expires_at: string }>("create-terminal-pairing-code", { store_id: storeId });
                    if (!result || !/^\d{7}$/.test(result.code) || !Number.isFinite(Date.parse(result.expires_at))) {
                        throw new Error("Сервис вернул некорректный код подключения.");
                    }
                    setNow(Date.now());
                    setCode(result);
                })} />
        </Card>
        <ReadStatus pending={devices.isPending} label="Загружаем кассы…" error={devices.error} retry={retry} />
        {devices.data && !devices.data.length && <Card><Text style={styles.muted}>Подключённых устройств пока нет.</Text></Card>}
        {devices.data?.map((device) => <Card key={device.id}>
            <Text style={styles.label}>{device.name}</Text>
            <Text style={styles.muted}>{device.revoked_at ? "Отключено · " + localTime(device.revoked_at)
                : "Подключено · " + localTime(device.created_at)}</Text>
            {!device.revoked_at && <Button label="Отключить кассу" variant="danger" disabled={action.busy}
                onPress={() => Alert.alert("Отключить «" + device.name + "»?", "Для повторного подключения потребуется новый код.", [
                    { text: "Отмена", style: "cancel" },
                    { text: "Отключить", style: "destructive", onPress: () => void action.run(async () => {
                        await ownerRpc("revoke_terminal_device", { p_device_id: device.id });
                        await devices.refetch();
                    }, "Касса отключена.") },
                ])} />}
        </Card>)}
        <Button label="Обновить список" icon="refresh" onPress={retry} disabled={devices.isFetching} />
    </Sheet>;
}
