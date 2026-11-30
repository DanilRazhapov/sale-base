import { useId, type ReactNode, type RefObject } from "react";

export function OwnerSheet({ title, dialog, children }: {
    title: string;
    dialog: RefObject<HTMLDialogElement | null>;
    children: ReactNode;
}) {
    const titleId = useId();

    return (
        <dialog
            ref={dialog}
            className="owner-sheet"
            aria-labelledby={titleId}
            onClick={(event) => {
                if (event.target === event.currentTarget) event.currentTarget.close();
            }}
        >
            <div className="owner-sheet-panel">
                <div className="owner-sheet-heading">
                    <h2 id={titleId}>{title}</h2>
                    <button type="button" aria-label="Закрыть" onClick={() => dialog.current?.close()}>×</button>
                </div>
                {children}
            </div>
        </dialog>
    );
}
