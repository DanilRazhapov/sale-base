import type { ReactNode } from "react";

type PageHeaderProps = {
    title: string;
    children?: ReactNode;
};

export function StoreHeader({
    title,
    children,
}: PageHeaderProps) {
    return (
        <header className="owner-page-heading">
            <h1>{title}</h1>

            {children && (
                <div className="flex flex-wrap gap-3">
                    {children}
                </div>
            )}
        </header>
    );
}
