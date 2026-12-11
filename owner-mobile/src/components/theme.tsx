import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

export const palettes = {
    light: {
        canvas: "#F2F3EC", paper: "#FFFFFF", ink: "#242329", muted: "#62656B", line: "#DEDFD7",
        lime: "#DDEF9A", onLime: "#242329", olive: "#405C33", brand: "#242329",
        primary: "#242329", primaryText: "#FFFFFF", primaryIcon: "#DDEF9A",
        success: "#276237", error: "#942E47", errorBg: "#F8E7ED",
    },
    dark: {
        canvas: "#17181C", paper: "#22242A", ink: "#F2F3EC", muted: "#B4B7BE", line: "#3D4049",
        lime: "#DDEF9A", onLime: "#242329", olive: "#B9D77F", brand: "#17181C",
        primary: "#DDEF9A", primaryText: "#242329", primaryIcon: "#242329",
        success: "#91DEA0", error: "#FFA1B5", errorBg: "#4A2935",
    },
};

type Scheme = keyof typeof palettes;
type Preference = Scheme | "system";
const storageKey = "salebase-owner-theme";
const ThemeContext = createContext<{
    scheme: Scheme;
    colors: (typeof palettes)[Scheme];
    preference: Preference;
    setPreference: (value: Preference) => void;
} | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
    const systemScheme = useColorScheme();
    const [stored, setStored] = useState<Preference>();

    useEffect(() => {
        let mounted = true;
        void AsyncStorage.getItem(storageKey).then((value) => {
            if (mounted) setStored((current) => current ?? (value === "light" || value === "dark" ? value : "system"));
        }).catch(() => {});
        return () => { mounted = false; };
    }, []);

    const preference = stored ?? "system";
    const scheme = preference === "system" ? systemScheme ?? "light" : preference;
    function setPreference(value: Preference) {
        setStored(value);
        void AsyncStorage.setItem(storageKey, value).catch(() => {});
    }

    return <ThemeContext.Provider value={{ scheme, colors: palettes[scheme], preference, setPreference }}>
        {children}
    </ThemeContext.Provider>;
}

export function useTheme() {
    const theme = useContext(ThemeContext);
    if (!theme) throw new Error("ThemeProvider is missing");
    return theme;
}
