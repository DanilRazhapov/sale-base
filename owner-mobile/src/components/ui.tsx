import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import {
    ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView,
    StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { storeErrorMessage } from "../../../shared/owner/catalog";
import { palettes, useTheme } from "./theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
    const { colors } = useTheme();
    return <Ionicons name={name} size={size} color={color ?? colors.ink} accessible={false} />;
}

export function Button({ label, onPress, icon, variant = "secondary", disabled = false }: {
    label: string; onPress: () => void; icon?: IconName; variant?: "primary" | "secondary" | "danger"; disabled?: boolean;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    return (
        <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
            style={({ pressed }) => [styles.button, variant === "primary" && styles.primary,
                variant === "danger" && styles.danger, (pressed || disabled) && styles.dim]}>
            {icon && <Icon name={icon} size={18} color={variant === "primary" ? colors.primaryIcon : colors.ink} />}
            <Text style={[styles.buttonText, variant === "primary" && styles.primaryText]}>{label}</Text>
        </Pressable>
    );
}

export function IconButton({ label, name, onPress, disabled, selected, hint }: {
    label: string; name: IconName; onPress: () => void; disabled?: boolean; selected?: boolean; hint?: string;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    return (
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
            accessibilityState={{ disabled, selected }} onPress={onPress} disabled={disabled}
            style={({ pressed }) => [styles.iconButton, selected && styles.choiceActive, (pressed || disabled) && styles.dim]}>
            <Icon name={name} size={21} color={selected ? colors.onLime : colors.ink} />
        </Pressable>
    );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
    const { colors, scheme } = useTheme();
    const styles = useStyles();
    const [focused, setFocused] = useState(false);
    return (
        <View style={styles.field}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
                accessibilityLabel={label} placeholderTextColor={colors.muted} keyboardAppearance={scheme} {...props}
                onFocus={(event) => { setFocused(true); props.onFocus?.(event); }}
                onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
                style={[styles.input, focused && styles.focused, props.style]} />
        </View>
    );
}

export function Choices<T extends string | number>({ value, options, onChange }: {
    value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void;
}) {
    const styles = useStyles();
    return (
        <View style={styles.choices}>
            {options.map((option) => (
                <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: value === option.value }}
                    onPress={() => onChange(option.value)} style={[styles.choice, value === option.value && styles.choiceActive]}>
                    <Text style={[styles.buttonText, value === option.value && styles.choiceActiveText]}>{option.label}</Text>
                </Pressable>
            ))}
        </View>
    );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
    const styles = useStyles();
    return <View style={[styles.card, style]}>{children}</View>;
}

export function Feedback({ error, notice }: { error?: string; notice?: string }) {
    const styles = useStyles();
    if (!error && !notice) return null;
    return (
        <Text accessibilityRole={error ? "alert" : "text"} accessibilityLiveRegion="polite"
            style={[styles.feedback, !error && styles.notice]}>{error || notice}</Text>
    );
}

export function ReadStatus({ label, pending, error, retry }: {
    label: string; pending: boolean; error: unknown; retry: () => void;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    if (!pending && !error) return null;
    return (
        <Card>
            {pending ? <View style={styles.inline}><ActivityIndicator color={colors.olive} /><Text style={styles.muted}>{label}</Text></View>
                : <><Feedback error={storeErrorMessage(error)} /><Button label="Повторить" onPress={retry} /></>}
        </Card>
    );
}

export function Page({ children, refreshing, onRefresh }: {
    children: ReactNode; refreshing?: boolean; onRefresh?: () => void;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    return (
        <ScrollView style={styles.fill} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
            refreshControl={onRefresh && <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.olive} />}>
            {children}
        </ScrollView>
    );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const styles = useStyles();
    return (
        <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <SafeAreaView style={styles.fill}>
                <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
                    <View style={styles.sheetHeader}>
                        <Text accessibilityRole="header" style={[styles.sectionTitle, styles.grow]}>{title}</Text>
                        <IconButton label="Закрыть" name="close" onPress={onClose} />
                    </View>
                    <Page>{children}</Page>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </Modal>
    );
}

export function ActionRow({ title, subtitle, icon, onPress }: {
    title: string; subtitle?: string | null; icon: IconName; onPress: () => void;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    return (
        <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.actionRow, pressed && styles.dim]}>
            <View style={styles.tile}><Icon name={icon} size={21} color={colors.onLime} /></View>
            <View style={styles.grow}>
                <Text style={styles.label}>{title}</Text>
                {!!subtitle && <Text style={styles.muted}>{subtitle}</Text>}
            </View>
            <Icon name="chevron-forward" size={17} color={colors.muted} />
        </Pressable>
    );
}

export function useAction() {
    const working = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    async function run(action: () => Promise<void>, success = "") {
        if (working.current) return;
        working.current = true;
        setBusy(true);
        setError("");
        setNotice("");
        try {
            await action();
            setNotice(success);
        } catch (failure) {
            setError(storeErrorMessage(failure));
        } finally {
            working.current = false;
            setBusy(false);
        }
    }
    return { run, busy, error, notice };
}

function createStyles(colors: typeof palettes.light) {
    return StyleSheet.create({
        fill: { flex: 1, backgroundColor: colors.canvas },
        page: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 18, paddingBottom: 26, gap: 14 },
        grow: { flex: 1, minWidth: 0 },
        row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
        inline: { flexDirection: "row", alignItems: "center", gap: 10 },
        stack: { gap: 8 },
        title: { fontSize: 34, lineHeight: 39, fontWeight: "800", letterSpacing: -1.2, color: colors.ink },
        sectionTitle: { fontSize: 22, fontWeight: "800", letterSpacing: -0.5, color: colors.ink },
        label: { fontSize: 15, fontWeight: "700", color: colors.ink },
        text: { fontSize: 15, lineHeight: 21, color: colors.ink },
        muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
        card: { padding: 16, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 20, gap: 12 },
        field: { gap: 6 },
        input: { minHeight: 48, paddingHorizontal: 13, paddingVertical: 11, color: colors.ink, fontSize: 16,
            borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: 12 },
        focused: { borderColor: colors.olive },
        button: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, minHeight: 46,
            paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.canvas, borderRadius: 12 },
        primary: { backgroundColor: colors.primary },
        danger: { backgroundColor: colors.errorBg },
        dim: { opacity: 0.56 },
        buttonText: { color: colors.ink, fontWeight: "700", fontSize: 14, textAlign: "center" },
        primaryText: { color: colors.primaryText },
        iconButton: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.paper,
            alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line },
        choices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
        choice: { paddingHorizontal: 13, minHeight: 44, justifyContent: "center",
            borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.paper },
        choiceActive: { backgroundColor: colors.lime, borderColor: colors.lime },
        choiceActiveText: { color: colors.onLime },
        feedback: { borderRadius: 12, padding: 12, color: colors.error, backgroundColor: colors.errorBg, fontSize: 14 },
        notice: { color: colors.onLime, backgroundColor: colors.lime },
        actionRow: { flexDirection: "row", alignItems: "center", minHeight: 64, gap: 10, padding: 10,
            borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
        tile: { width: 41, height: 41, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.lime },
        sheetHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 8 },
    });
}

const themedStyles = { light: createStyles(palettes.light), dark: createStyles(palettes.dark) };

export function useStyles() {
    return themedStyles[useTheme().scheme];
}
