import { collides, noCompactor, verticalCompactor, type Compactor, type Layout, type LayoutItem } from "react-grid-layout/core";

export const widgetCatalog = {
    revenue: { title: "Выручка", description: "Сумма продаж за выбранный период." },
    sales: { title: "Продажи", description: "Количество продаж за выбранный период." },
    average: { title: "Средняя продажа", description: "Средняя сумма одной продажи." },
    trend: { title: "Динамика выручки", description: "График выручки по дням." },
    categories: { title: "Продажи по категориям", description: "Доля выручки каждой категории товаров." },
    bestDay: { title: "Лучший день", description: "День с самой высокой выручкой за выбранный период." },
    products: { title: "Товары в каталоге", description: "Количество активных товаров магазина." },
};

export type WidgetId = keyof typeof widgetCatalog;
export type DashboardWidget = { id: WidgetId; x: number; y: number; w: number; h: number };

export const widgetIds = Object.keys(widgetCatalog) as WidgetId[];
export const widgetColumns = 6;
export const widgetMaxRows = 110;
export type WidgetAction = "move" | "resize";

export function isChartWidget(id: WidgetId) {
    return id === "trend" || id === "categories";
}

function widgetSize(id: WidgetId) {
    return isChartWidget(id)
        ? { minWidth: 3, minHeight: 5, maxHeight: 10 }
        : { minWidth: 2, minHeight: 2, maxHeight: 5 };
}

function defaultWidget(id: WidgetId, x = 0, y = 0): DashboardWidget {
    const { minWidth, minHeight } = widgetSize(id);
    return { id, x, y, w: minWidth, h: minHeight };
}

const defaultLayout = [
    defaultWidget("revenue"), defaultWidget("sales", 2), defaultWidget("average", 4),
    defaultWidget("trend", 0, 2), defaultWidget("categories", 3, 2),
];

function overlaps(a: DashboardWidget, b: DashboardWidget) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function sortWidgets(layout: DashboardWidget[]) {
    return [...layout].sort((a, b) => a.y - b.y || a.x - b.x);
}

export function createWidgetCompactor(compact: boolean, resizeAnchor: string | null): Compactor {
    return {
        ...verticalCompactor,
        compact(layout, columns) {
            const overflows = layout.some(({ y, h }) => y + h > widgetMaxRows);
            const hasCollision = layout.some((item, index) => layout.slice(0, index).some((other) => collides(item, other)));
            if (!compact && !hasCollision && !overflows) return noCompactor.compact(layout, columns);

            if (!resizeAnchor || overflows) return verticalCompactor.compact(layout, columns);

            // Keep the resize handle attached to the same tile position while neighbors move.
            const pinned = layout.map((item) => item.i === resizeAnchor ? { ...item, static: true } : item);
            return verticalCompactor.compact(pinned, columns)
                .map((item) => item.i === resizeAnchor ? { ...item, static: false } : item);
        },
    };
}

export function toGridLayout(layout: DashboardWidget[], compact: boolean): Layout {
    let row = 0;
    return layout.map(({ id, x, y, w, h }) => {
        const { minWidth, minHeight, maxHeight } = widgetSize(id);
        const item = {
            i: id, x: compact ? 0 : x, y: compact ? row : y, w: compact ? 1 : w, h,
            minW: compact ? 1 : minWidth, maxW: compact ? 1 : widgetColumns, minH: minHeight, maxH: maxHeight,
        };
        row += h;
        return item;
    });
}

export function applyGridLayout(
    layout: DashboardWidget[], grid: Layout, active: LayoutItem, compact: boolean, action: WidgetAction,
) {
    const widget = layout.find(({ id }) => id === active.i);
    if (!widget) return layout;
    if (!compact) {
        const next = layout.map((item) => {
            const position = grid.find(({ i }) => i === item.id);
            if (!position) return item;
            const { x, y, w, h } = position;
            return { id: item.id, x, y, w, h };
        });
        return sortWidgets(next);
    }

    if (action === "resize") return resizeCompactWidget(layout, widget, active.h - widget.h);

    const target = [...grid].sort((a, b) => a.y - b.y).findIndex(({ i }) => i === widget.id);
    return reorderWidgets(layout, widget.id, target);
}

function findSpace(widget: DashboardWidget, layout: DashboardWidget[], start = 0) {
    const limit = (widgetMaxRows - widget.h + 1) * widgetColumns;
    for (let cell = start; cell < limit; cell++) {
        const x = cell % widgetColumns;
        if (x + widget.w > widgetColumns) continue;
        const candidate = { ...widget, x, y: Math.floor(cell / widgetColumns) };
        if (layout.every((other) => !overlaps(candidate, other))) return candidate;
    }
    return null;
}

export function addWidget(layout: DashboardWidget[], id: WidgetId) {
    if (layout.some((widget) => widget.id === id)) return layout;
    const widget = findSpace(defaultWidget(id), layout);
    return widget ? sortWidgets([...layout, widget]) : layout;
}

export function removeWidget(layout: DashboardWidget[], removed: DashboardWidget) {
    const remaining = layout.filter((widget) => widget.id !== removed.id);
    const emptyRows = Array.from({ length: removed.h }, (_, index) => removed.y + index)
        .filter((row) => remaining.every((widget) => row < widget.y || row >= widget.y + widget.h));
    return remaining.map((widget) => ({ ...widget, y: widget.y - emptyRows.filter((row) => row < widget.y).length }));
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function changeWidget(
    layout: DashboardWidget[], widget: DashboardWidget, action: WidgetAction, dx: number, dy: number,
) {
    const others = layout.filter((other) => other.id !== widget.id);
    const { minWidth, minHeight, maxHeight } = widgetSize(widget.id);
    const next = { ...widget };

    if (action === "move") {
        const lastRow = Math.max(widget.y, ...others.map((other) => other.y + other.h));
        next.x = clamp(widget.x + dx, 0, widgetColumns - widget.w);
        next.y = clamp(widget.y + dy, 0, Math.min(lastRow, widgetMaxRows - widget.h));
    } else {
        next.w = clamp(widget.w + dx, minWidth, widgetColumns - widget.x);
        next.h = clamp(widget.h + dy, minHeight, Math.min(maxHeight, widgetMaxRows - widget.y));
    }

    if (next.x === widget.x && next.y === widget.y && next.w === widget.w && next.h === widget.h) return layout;

    const settled = [next, ...others.filter((other) => !overlaps(next, other))];
    for (const other of others.filter((item) => overlaps(next, item))) {
        const available = findSpace(other, settled);
        if (!available) return layout;
        settled.push(available);
    }
    return sortWidgets(settled);
}

export function reorderWidgets(layout: DashboardWidget[], id: WidgetId, target: number) {
    const current = layout.findIndex((widget) => widget.id === id);
    if (current < 0 || current === target || target < 0 || target >= layout.length) return layout;
    const ordered = [...layout];
    const [moved] = ordered.splice(current, 1);
    ordered.splice(target, 0, moved);
    return packWidgets(ordered) ?? layout;
}

export function resizeCompactWidget(layout: DashboardWidget[], widget: DashboardWidget, delta: number) {
    const { minHeight, maxHeight } = widgetSize(widget.id);
    const height = clamp(widget.h + delta, minHeight, maxHeight);
    if (height === widget.h) return layout;
    const next = changeWidget(layout, widget, "resize", 0, delta);
    const resized = next.find(({ id }) => id === widget.id);
    if (resized?.h === height && next.every((item, index) => item.id === layout[index].id)) return next;

    return packWidgets(layout.map((item) => item.id === widget.id ? { ...item, h: height } : item)) ?? layout;
}

function packWidgets(ordered: DashboardWidget[]) {
    const packed: DashboardWidget[] = [];
    let start = 0;
    for (const widget of ordered) {
        const position = findSpace(widget, packed, start);
        if (!position) return null;
        packed.push(position);
        start = position.y * widgetColumns + position.x + 1;
    }
    return packed;
}

function isWidget(value: unknown): value is DashboardWidget {
    if (!value || typeof value !== "object") return false;
    const { id, x, y, w, h } = value as DashboardWidget;
    if (!widgetIds.includes(id) || ![x, y, w, h].every(Number.isInteger)) return false;
    const { minWidth, minHeight, maxHeight } = widgetSize(id);
    return x >= 0 && y >= 0 && y + h <= widgetMaxRows && w >= minWidth && x + w <= widgetColumns &&
        h >= minHeight && h <= maxHeight;
}

export function readWidgetLayout(key: string): DashboardWidget[] {
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        if (Array.isArray(stored) && stored.length <= widgetIds.length && stored.every(isWidget) &&
            stored.every((widget, index) => stored.slice(0, index).every((other) =>
                other.id !== widget.id && !overlaps(widget, other)))) {
            return sortWidgets(stored);
        }
    } catch {
        // Use the default dashboard if the browser cannot read its saved layout.
    }
    return defaultLayout;
}
