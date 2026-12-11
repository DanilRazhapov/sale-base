import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Store } from "../../../shared/owner/catalog";
import { dashboardDay, dashboardMoney, type DashboardData } from "../../../shared/owner/dashboard";
import { useTheme } from "../components/theme";
import { Card, Choices, Page, ReadStatus, useStyles } from "../components/ui";
import { ownerKeys, readDashboard, readShiftStatus } from "../lib/ownerApi";

const periods = [{ value: 7, label: "7 дней" }, { value: 30, label: "30 дней" }, { value: 90, label: "90 дней" }];
const chartHeight = 140;

export function Dashboard({ store, userId }: { store: Store; userId: string }) {
    const { colors } = useTheme();
    const styles = useStyles();
    const [days, setDays] = useState(30);
    const [selectedDate, setSelectedDate] = useState<string>();
    const key = ownerKeys.store(userId, store.id);
    const stats = useQuery({
        queryKey: [...key, "dashboard", days],
        queryFn: ({ signal }) => readDashboard(store.id, days, signal),
        refetchInterval: 60_000,
    });
    const shift = useQuery({
        queryKey: [...key, "shift-status"],
        queryFn: ({ signal }) => readShiftStatus(store.id, signal),
        refetchInterval: 15_000,
    });
    const isOpen = shift.isSuccess ? shift.data : undefined;
    const shiftLabel = isOpen === undefined
        ? (shift.isError ? "Смена · нет данных" : "Смена · проверяем…")
        : (isOpen ? "Смена открыта" : "Смена закрыта");

    return (
        <Page refreshing={stats.isRefetching} onRefresh={() => { void stats.refetch(); void shift.refetch(); }}>
            <View style={styles.row}>
                <Text accessibilityRole="header" accessibilityLabel={store.name} numberOfLines={2}
                    style={[styles.title, styles.grow]}>{store.name}</Text>
                <Text accessibilityLiveRegion="polite" style={[styles.label, dashboardStyles.shift, {
                    color: isOpen === undefined ? colors.muted : isOpen ? colors.success : colors.error,
                }]}>{shiftLabel}</Text>
            </View>
            <Card>
                <Text accessibilityRole="header" style={styles.sectionTitle}>Выручка</Text>
                <Choices value={days} options={periods} onChange={setDays} />
                {stats.data && <>
                    <Text style={[styles.title, dashboardStyles.revenue]}>{dashboardMoney(stats.data.revenue)}</Text>
                    <RevenueChart daily={stats.data.daily} selectedDate={selectedDate} onSelectDate={setSelectedDate} />
                </>}
            </Card>
            <ReadStatus label="Загружаем выручку…" pending={stats.isPending} error={stats.error} retry={() => void stats.refetch()} />
        </Page>
    );
}

function RevenueChart({ daily, selectedDate, onSelectDate }: {
    daily: DashboardData["daily"]; selectedDate?: string; onSelectDate: (date: string) => void;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    const [plotWidth, setPlotWidth] = useState(0);
    if (!daily.length) return <Text style={styles.muted}>За этот период продаж нет.</Text>;

    const peak = Math.max(0, ...daily.map((day) => day.revenue));
    const dates = [daily[0].date, daily[Math.floor(daily.length / 2)].date, daily[daily.length - 1].date];
    const selectedIndex = daily.findIndex((day) => day.date === selectedDate);
    const selectedDay = daily[selectedIndex];
    const dayLabel = selectedDay ? `${dashboardDay(selectedDay.date)} · ${dashboardMoney(selectedDay.revenue)}` : undefined;
    const barInset = daily.length > 30 ? 0 : daily.length > 7 ? 1 : 3;

    function selectDay(index: number) {
        onSelectDate(daily[Math.max(0, Math.min(daily.length - 1, index))].date);
    }

    return <>
        <View style={dashboardStyles.chart}>
            <View style={dashboardStyles.scale}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.muted}>{peak > 0 ? dashboardMoney(peak) : " "}</Text>
                <Text style={styles.muted}>0</Text>
            </View>
            <View style={styles.grow}>
                <Pressable accessible accessibilityRole="adjustable" accessibilityLabel="Выручка по дням"
                    accessibilityValue={{ text: dayLabel ?? "День не выбран" }}
                    accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
                    onAccessibilityAction={({ nativeEvent: { actionName } }) => {
                        if (actionName === "increment") selectDay(selectedIndex + 1);
                        if (actionName === "decrement") selectDay(selectedIndex < 0 ? daily.length - 1 : selectedIndex - 1);
                    }}
                    onLayout={({ nativeEvent }) => setPlotWidth(nativeEvent.layout.width)}
                    onPress={({ nativeEvent: { locationX } }) => {
                        if (plotWidth > 0 && Number.isFinite(locationX)) {
                            selectDay(Math.floor(locationX / plotWidth * daily.length));
                        }
                    }}
                    style={[dashboardStyles.plot, { borderColor: colors.line }]}>
                    {/* Keep touch coordinates relative to the plot, including on zero-revenue days. */}
                    <View pointerEvents="none" style={dashboardStyles.columns}>
                        {daily.map((day, index) => {
                            const selected = index === selectedIndex;
                            const height = day.revenue > 0 ? day.revenue / peak * (chartHeight - 2) : 0;
                            return <View key={day.date} style={[dashboardStyles.day, selected && { backgroundColor: colors.line }]}>
                                <View style={[dashboardStyles.bar, {
                                    height: selected ? Math.max(3, height) : height > 0 ? Math.max(1, height) : 0,
                                    marginHorizontal: barInset,
                                    backgroundColor: selected ? colors.ink : colors.olive,
                                }]} />
                            </View>;
                        })}
                    </View>
                </Pressable>
                <View style={styles.row}>
                    {Array.from(new Set(dates), (date) => <Text key={date} style={styles.muted}>{dashboardDay(date)}</Text>)}
                </View>
            </View>
        </View>
        <Text accessibilityLiveRegion="polite" style={dayLabel ? styles.label : styles.muted}>
            {dayLabel ?? (peak > 0 ? "Нажмите на график, чтобы выбрать день." : "За этот период продаж нет.")}
        </Text>
    </>;
}

const dashboardStyles = StyleSheet.create({
    shift: { maxWidth: "46%", textAlign: "right" },
    revenue: { fontVariant: ["tabular-nums"] },
    chart: { flexDirection: "row", direction: "ltr", gap: 8 },
    scale: { height: chartHeight, maxWidth: "34%", alignItems: "flex-end", justifyContent: "space-between" },
    plot: { height: chartHeight, borderTopWidth: 1, borderBottomWidth: 1 },
    columns: { flex: 1, flexDirection: "row" },
    day: { flex: 1, justifyContent: "flex-end" },
    bar: { borderTopLeftRadius: 3, borderTopRightRadius: 3 },
});
