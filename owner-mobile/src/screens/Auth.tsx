import { useQuery } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../components/theme";
import { Button, Card, Feedback, Field, Icon, Page, ReadStatus, useAction, useStyles } from "../components/ui";
import { ownerKeys } from "../lib/ownerApi";
import { ownerOrigin, supabase } from "../lib/supabase";

export function AuthScreen() {
    const { colors } = useTheme();
    const styles = useStyles();
    const [registering, setRegistering] = useState(false);
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const action = useAction();

    function submit() {
        void action.run(async () => {
            if (!email.trim() || !password) throw new Error("Введите email и пароль.");
            if (registering && (!fullName.trim() || password.length < 6)) {
                throw new Error("Введите имя и пароль длиной от 6 символов.");
            }
            if (registering) {
                const { data, error } = await supabase.auth.signUp({
                    email: email.trim(), password,
                    options: {
                        data: { full_name: fullName.trim() },
                        emailRedirectTo: ownerOrigin ? ownerOrigin + "/login/owner" : undefined,
                    },
                });
                if (error) throw error;
                if (!data.session) {
                    setRegistering(false);
                    setPassword("");
                }
            } else {
                const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
                if (error) throw error;
            }
        }, registering ? "Подтвердите email по ссылке в письме и войдите." : "");
    }

    return (
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Page>
                <View style={authStyles.intro}>
                    <View style={[authStyles.logo, { backgroundColor: colors.brand }]}>
                        <Icon name="layers-outline" size={28} color={colors.lime} />
                    </View>
                    <Text style={styles.label}>SaleBase Owner</Text>
                    <Text accessibilityRole="header" style={styles.title}>{registering ? "Создать аккаунт" : "Вход владельца"}</Text>
                </View>
                <Card>
                    {registering && <Field label="Имя" value={fullName} onChangeText={setFullName} autoComplete="name" />}
                    <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address"
                        autoCapitalize="none" autoComplete="email" autoCorrect={false} />
                    <Field label="Пароль" value={password} onChangeText={setPassword} secureTextEntry
                        autoComplete={registering ? "new-password" : "current-password"} onSubmitEditing={submit} />
                    <Feedback error={action.error} notice={action.notice} />
                    <Button label={action.busy ? "Подождите…" : registering ? "Зарегистрироваться" : "Войти"}
                        icon="arrow-forward" variant="primary" disabled={action.busy} onPress={submit} />
                    <Button label={registering ? "У меня есть аккаунт" : "Создать аккаунт"} disabled={action.busy}
                        onPress={() => setRegistering(!registering)} />
                </Card>
            </Page>
        </KeyboardAvoidingView>
    );
}

export function OwnerAccess({ session, children }: { session: Session; children: ReactNode }) {
    const action = useAction();
    const userId = session.user.id;
    const access = useQuery({
        queryKey: [...ownerKeys.account(userId), "access"],
        queryFn: async ({ signal }) => {
            const { data: { user }, error: authError } = await supabase.auth.getUser();
            if (authError) throw authError;
            if (user?.id !== userId) return false;
            const { data, error } = await supabase.from("profiles").select("is_active").eq("id", userId).abortSignal(signal).maybeSingle();
            if (error) throw error;
            return data?.is_active === true;
        },
    });
    if (access.data) return children;

    return (
        <Page>
            <ReadStatus label="Проверяем доступ…" pending={access.isPending} error={access.error} retry={() => void access.refetch()} />
            {access.data === false && <Feedback error="Кабинет владельца доступен с активным профилем." />}
            <Feedback error={action.error} />
            <Button label="Выйти из аккаунта" disabled={action.busy} onPress={() => void action.run(async () => {
                const { error } = await supabase.auth.signOut({ scope: "local" });
                if (error) throw error;
            })} />
        </Page>
    );
}

const authStyles = StyleSheet.create({
    intro: { paddingTop: 38, paddingBottom: 16, gap: 10 },
    logo: { width: 54, height: 54, alignItems: "center", justifyContent: "center", borderRadius: 17 },
});
