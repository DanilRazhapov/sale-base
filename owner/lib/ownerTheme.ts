export type OwnerThemeMode = "light" | "dark";

function themeKey(userId: string) {
    return `salebase.owner.theme.${userId}`;
}

export function readOwnerThemeMode(userId: string): OwnerThemeMode {
    try {
        const preference: unknown = JSON.parse(localStorage.getItem(themeKey(userId)) ?? "null");
        if (preference && typeof preference === "object" && "mode" in preference && preference.mode === "dark") {
            return "dark";
        }
    } catch {
        // An unreadable preference falls back to the light theme.
    }
    return "light";
}

export function saveOwnerThemeMode(userId: string, mode: OwnerThemeMode) {
    try {
        localStorage.setItem(themeKey(userId), JSON.stringify({ mode }));
        return true;
    } catch {
        return false;
    }
}
