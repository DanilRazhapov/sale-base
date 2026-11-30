import { dashboardDay, dashboardMoney, type DashboardData } from "../../lib/dashboard";
import { widgetCatalog, type WidgetId } from "../../lib/dashboardWidgets";
import { CategoryChart } from "./CategoryChart";
import { RevenueChart } from "./RevenueChart";

const numberFormat = new Intl.NumberFormat("ru-RU");

export type DashboardWidgetData = {
    analytics: DashboardData | undefined;
    analyticsLoading: boolean;
    productCount: number | undefined;
    catalogLoading: boolean;
};

export function DashboardWidgetContent({ id, data }: { id: WidgetId; data: DashboardWidgetData }) {
    const { analytics, analyticsLoading, productCount, catalogLoading } = data;
    const title = widgetCatalog[id].title;
    let value: string | undefined;
    let detail: string | undefined;

    if (id === "products") {
        value = productCount === undefined ? undefined : numberFormat.format(productCount);
    } else if (analytics) {
        switch (id) {
            case "trend": return <RevenueChart daily={analytics.daily} />;
            case "categories": return <CategoryChart categories={analytics.categories} />;
            case "revenue": value = dashboardMoney(analytics.revenue); break;
            case "sales": value = numberFormat.format(analytics.sales_count); break;
            case "average": value = dashboardMoney(analytics.sales_count ? analytics.revenue / analytics.sales_count : 0); break;
            case "bestDay": {
                const bestDay = analytics.daily.reduce<DashboardData["daily"][number] | undefined>(
                    (best, day) => day.revenue > (best?.revenue ?? 0) ? day : best, undefined,
                );
                if (bestDay) {
                    value = dashboardMoney(bestDay.revenue);
                    detail = dashboardDay(bestDay.date);
                } else {
                    detail = "За этот период продаж пока нет.";
                }
                break;
            }
        }
    }

    const loading = id === "products" ? catalogLoading : analyticsLoading;
    return (
        <div className="dashboard-widget-metric">
            <h3>{title}</h3>
            {value !== undefined && <strong>{value}</strong>}
            {detail && <p>{detail}</p>}
            {value === undefined && !detail && (
                <p role="status">{loading ? "Загружаем данные…" : "Данные недоступны."}</p>
            )}
        </div>
    );
}
