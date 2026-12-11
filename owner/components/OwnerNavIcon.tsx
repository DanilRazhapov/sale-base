type OwnerNavIconName = "home" | "store" | "products" | "stock" | "store-add" | "cashier-add" | "more" | "account"
    | "sun" | "moon" | "move" | "resize" | "remove";

const paths: Record<OwnerNavIconName, string> = {
    more: "M4 6h16M4 12h16M4 18h16",
    account: "M20 21v-2a8 8 0 0 0-16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    sun: "M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    moon: "M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z",
    home: "M3 3h7v7H3zM14 3h7v11h-7zM3 14h7v7H3zM14 18h7v3h-7z",
    store: "M3 10h18l-2-6H5l-2 6Zm1 0v10h16V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0",
    products: "m12 3 9 5v8l-9 5-9-5V8l9-5Zm-9 5 9 5 9-5M12 13v8M7.5 5.5l9 5",
    stock: "M4 4h16v16H4V4Zm0 6h16M10 4v6M9 15h6",
    "store-add": "M13 20H4V10M3 10h18l-2-6H5l-2 6ZM8 20v-6h5M18 14v8M14 18h8",
    "cashier-add": "M15 21H3v-2a6 6 0 0 1 10-4M18 14v8M14 18h8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    move: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
    resize: "M7 17 17 7M7 12v5h5m0-10h5v5",
    remove: "m6 6 12 12M6 18 18 6",
};

export function OwnerNavIcon({ name }: { name: OwnerNavIconName }) {
    return (
        <svg className="owner-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d={paths[name]} />
        </svg>
    );
}
