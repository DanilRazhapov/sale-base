import { useId, useMemo, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import GridLayout, { useContainerWidth, type Layout, type LayoutItem } from "react-grid-layout";
import {
    addWidget, applyGridLayout, changeWidget, createWidgetCompactor, readWidgetLayout, removeWidget, reorderWidgets,
    resizeCompactWidget, toGridLayout, widgetCatalog, widgetColumns, widgetIds, widgetMaxRows,
    type DashboardWidget, type WidgetAction,
} from "../../lib/dashboardWidgets";
import { OwnerNavIcon } from "../OwnerNavIcon";
import { OwnerSheet } from "../OwnerSheet";
import { DashboardWidgetContent, type DashboardWidgetData } from "./DashboardWidgetContent";

const compactWidth = 704;
const gridConfig = { rowHeight: 56, margin: [12, 12], containerPadding: [0, 0], maxRows: widgetMaxRows } as const;

export function DashboardWidgets({ storageKey, data }: { storageKey: string; data: DashboardWidgetData }) {
    const [saved, setSaved] = useState(() => readWidgetLayout(storageKey));
    const [draft, setDraft] = useState<DashboardWidget[] | null>(null);
    const [saveError, setSaveError] = useState(false);
    const [announcement, setAnnouncement] = useState("");
    const [interaction, setInteraction] = useState<{ resizeAnchor: string | null } | null>(null);
    const [gridVersion, setGridVersion] = useState(0);
    const catalog = useRef<HTMLDialogElement>(null);
    const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
    const editButton = useRef<HTMLButtonElement>(null);
    const addButton = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    const helpId = useId();
    const layout = draft ?? saved;
    const compact = width < compactWidth;
    const interacting = interaction !== null;
    const resizeAnchor = interaction?.resizeAnchor ?? null;
    const libraryLayout = useMemo(() => toGridLayout(layout, compact), [layout, compact]);
    const compactor = useMemo(() => createWidgetCompactor(compact, resizeAnchor), [compact, resizeAnchor]);

    function startEditing(openCatalog = false) {
        setDraft(saved);
        if (openCatalog) catalog.current?.showModal();
        else requestAnimationFrame(() => addButton.current?.focus());
    }

    function closeEditor() {
        setDraft(null);
        setSaveError(false);
        setAnnouncement("");
        requestAnimationFrame(() => editButton.current?.focus({ preventScroll: true }));
    }

    function save() {
        if (!draft) return;
        try {
            localStorage.setItem(storageKey, JSON.stringify(draft));
        } catch {
            setSaveError(true);
            return;
        }
        setSaved(draft);
        closeEditor();
    }

    function handleArrow(event: KeyboardEvent<HTMLButtonElement>, widget: DashboardWidget, action: WidgetAction) {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if ((!dx && !dy) || interacting) return;
        event.preventDefault();
        let next: DashboardWidget[];
        if (!compact) next = changeWidget(layout, widget, action, dx, dy);
        else if (action === "move") next = reorderWidgets(layout, widget.id, layout.indexOf(widget) + dy);
        else next = resizeCompactWidget(layout, widget, dy);
        if (next === layout) return;

        const index = next.findIndex((item) => item.id === widget.id);
        const { x, y, w, h } = next[index];
        const name = widgetCatalog[widget.id].title;
        if (action === "move") {
            setAnnouncement(compact ? `${name}. Позиция ${index + 1}.` : `${name}. Строка ${y + 1}, колонка ${x + 1}.`);
        } else {
            setAnnouncement(compact ? `${name}. Высота ${h}.` : `${name}. Ширина ${w}, высота ${h}.`);
        }
        setDraft(next);
        const button = event.currentTarget;
        requestAnimationFrame(() => button.focus());
    }

    function finishInteraction(grid: Layout, active: LayoutItem | null, action: WidgetAction) {
        setInteraction(null);
        if (active) setDraft((current) => current && applyGridLayout(current, grid, active, compact, action));
    }

    function cancelTouch(event: TouchEvent<HTMLDivElement>) {
        if (!draft || !(event.target instanceof Element) ||
            !event.target.closest(".dashboard-widget-move, .dashboard-widget-resize")) return;
        // React Grid Layout's drag handlers expect touchend, so reset the active gesture after touchcancel.
        setInteraction(null);
        setGridVersion((version) => version + 1);
    }

    function handleResizeArrow(event: KeyboardEvent<HTMLButtonElement>) {
        const id = event.currentTarget.closest<HTMLElement>("[data-widget]")?.dataset.widget;
        const widget = layout.find((item) => item.id === id);
        if (widget) handleArrow(event, widget, "resize");
    }

    return (
        <section className="dashboard-widgets" aria-labelledby={titleId}>
            <header className="dashboard-widget-toolbar">
                <h2 id={titleId}>Виджеты</h2>
                {draft ? (
                    <div className="dashboard-widget-actions">
                        <button ref={addButton} type="button" className="ui-button" aria-haspopup="dialog"
                            disabled={interacting} onClick={() => catalog.current?.showModal()}>
                            Добавить виджет
                        </button>
                        <button type="button" className="ui-button" disabled={interacting} onClick={closeEditor}>
                            Отмена
                        </button>
                        <button type="button" className="ui-button-base button-link-primary"
                            disabled={interacting} onClick={save}>
                            Сохранить
                        </button>
                    </div>
                ) : (
                    <button ref={editButton} type="button" className="ui-button" onClick={() => startEditing()}>
                        Настроить виджеты
                    </button>
                )}
            </header>
            {saveError && <p className="ui-error m-0" role="alert">Браузер заблокировал сохранение раскладки.</p>}
            {draft && <p id={helpId} className="text-sm text-muted">
                Перетащите виджет за ручку в левом верхнем углу. Потяните за правый нижний угол, чтобы изменить размер.
                Ручки также работают со стрелками на клавиатуре.
            </p>}
            <p className="sr-only" role="status">{announcement}</p>
            {layout.some((widget) => widget.id !== "products") && data.analytics?.sales_count === 0 && (
                <p className="dashboard-no-sales">За этот период продаж пока нет.</p>
            )}
            <div ref={containerRef} className="dashboard-widget-grid" data-editing={!!draft} data-compact={compact}
                onTouchCancel={cancelTouch}>
                {layout.length ? mounted && (
                    <GridLayout key={gridVersion} width={width} layout={libraryLayout}
                        gridConfig={{ ...gridConfig, cols: compact ? 1 : widgetColumns }}
                        compactor={compactor}
                        dragConfig={{ enabled: !!draft, handle: ".dashboard-widget-move" }}
                        resizeConfig={{ enabled: !!draft, handleComponent: (_axis, ref) => (
                            <button type="button" className="dashboard-widget-handle dashboard-widget-resize react-resizable-handle"
                                aria-label="Изменить размер виджета" aria-describedby={helpId} title="Изменить размер виджета"
                                ref={(node) => {
                                    if (typeof ref === "function") return ref(node);
                                    if (ref) ref.current = node;
                                }} onKeyDown={handleResizeArrow}><OwnerNavIcon name="resize" /></button>
                        ) }}
                        onDragStart={() => setInteraction({ resizeAnchor: null })}
                        onResizeStart={(_grid, _old, item) => setInteraction({ resizeAnchor: item?.i ?? null })}
                        onDragStop={(grid, _old, item) => finishInteraction(grid, item, "move")}
                        onResizeStop={(grid, _old, item) => finishInteraction(grid, item, "resize")}>
                        {layout.map((widget) => {
                            const title = widgetCatalog[widget.id].title;
                            return (
                                <div key={widget.id} className="dashboard-panel dashboard-widget" data-widget={widget.id}
                                    role="group" aria-label={title}>
                                    {draft && <div className="dashboard-widget-controls">
                                        <button type="button" className="dashboard-widget-handle dashboard-widget-move"
                                            aria-label={`Переместить: ${title}`} title="Переместить виджет" aria-describedby={helpId}
                                            onKeyDown={(event) => handleArrow(event, widget, "move")}><OwnerNavIcon name="move" /></button>
                                        <button type="button" className="dashboard-widget-handle dashboard-widget-remove"
                                            aria-label={`Убрать: ${title}`} title="Убрать виджет" disabled={interacting}
                                            onClick={() => {
                                                setDraft(removeWidget(layout, widget));
                                                setAnnouncement(`Виджет «${title}» убран.`);
                                                addButton.current?.focus();
                                            }}><OwnerNavIcon name="remove" /></button>
                                    </div>}
                                    <div className="dashboard-widget-body">
                                        <DashboardWidgetContent id={widget.id} data={data} />
                                    </div>
                                </div>
                            );
                        })}
                    </GridLayout>
                ) : (
                    <div className="dashboard-panel dashboard-widget-empty">
                        <p>На панели пока нет виджетов.</p>
                        {!draft && <button type="button" className="ui-button" aria-haspopup="dialog"
                            onClick={() => startEditing(true)}>Добавить виджет</button>}
                    </div>
                )}
            </div>
            <OwnerSheet title="Каталог виджетов" dialog={catalog}>
                <ul className="dashboard-widget-catalog">
                    {widgetIds.map((id) => {
                        const { title, description } = widgetCatalog[id];
                        const added = layout.some((widget) => widget.id === id);
                        return (
                            <li key={id}>
                                <div><h3>{title}</h3><p>{description}</p></div>
                                <button type="button" className="ui-button" disabled={added}
                                    aria-label={`${added ? "Добавлен" : "Добавить"}: ${title}`}
                                    onClick={() => setDraft((current) => current && addWidget(current, id))}>
                                    {added ? "Добавлен" : "Добавить"}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </OwnerSheet>
        </section>
    );
}
