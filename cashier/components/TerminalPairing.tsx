import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { useOnline } from "../../shared/lib/queryClient";
import { TerminalError, terminalRequest } from "../lib/cashierTerminal";
import { ui } from "../../shared/lib/ui";
import { readBinding, saveBinding, type Binding } from "../auth/offlineCashier";

const bindingKey = ["cashier", "device-binding"] as const;

export function TerminalPairing({ loginBusy }: { loginBusy: boolean }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const working = useRef(false);
    const queryClient = useQueryClient();
    const online = useOnline();
    const [code, setCode] = useState("");
    const [name, setName] = useState("Касса №1");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const bindingQuery = useQuery({
        queryKey: bindingKey,
        networkMode: "always",
        enabled: !busy,
        gcTime: 0,
        refetchOnWindowFocus: false,
        queryFn: async ({ signal }) => {
            const cached = await readBinding();
            signal.throwIfAborted();
            if (!navigator.onLine) return { binding: cached, statusError: "" };
            try {
                const binding = await terminalRequest<Binding>(
                    { action: "device" },
                    AbortSignal.any([signal, AbortSignal.timeout(8000)]),
                );
                signal.throwIfAborted();
                if (!binding.device?.id || typeof binding.store?.name !== "string") throw new Error("Invalid device response");
                await saveBinding(binding);
                return { binding, statusError: "" };
            } catch (error) {
                signal.throwIfAborted();
                if (error instanceof TerminalError && error.status === 401) {
                    await saveBinding(null);
                    return { binding: null, statusError: "" };
                }
                return { binding: cached, statusError: "Не удалось проверить привязку. Проверьте подключение." };
            }
        },
    });
    const binding = bindingQuery.data?.binding;
    const checking = bindingQuery.isFetching;
    const statusError = bindingQuery.data?.statusError ||
        (bindingQuery.isError ? "Не удалось проверить привязку. Проверьте подключение." : "");
    const pairing = useMutation({
        mutationFn: async () => {
            // The same-origin API stores the credential in an HttpOnly cookie.
            const result = await terminalRequest<Binding>(
                { action: "pairing", code, name: name.trim() },
                AbortSignal.timeout(20_000),
            );
            if (!result.device?.id) throw new Error("Сервис не подтвердил подключение кассы.");
            await saveBinding(result);
            return result;
        },
    });

    function open() {
        setCode(""); setError(""); setNotice("");
        dialog.current?.showModal();
    }

    async function pair(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (working.current || !navigator.onLine || loginBusy) return;
        working.current = true; setBusy(true); setError(""); setNotice("");
        try {
            await queryClient.cancelQueries({ queryKey: bindingKey });
            const result = await pairing.mutateAsync();
            queryClient.setQueryData(bindingKey, { binding: result, statusError: "" });
            setCode("");
            dialog.current?.close();
            setNotice("Касса подключена. Теперь войдите по имени и PIN.");
            document.querySelector<HTMLInputElement>('input[name="username"]')?.focus();
        } catch (error) {
            setError(error instanceof Error ? error.message : "Не удалось подключить кассу.");
        } finally { working.current = false; setBusy(false); }
    }

    return <>
        <div className="pairing-login-status">
            <div>
                <strong>{binding?.store?.name ?? (binding ? "Магазин подключён" : online
                    ? (checking ? "Проверяем кассу…" : statusError ? "Нет связи с кассой" : "Касса не привязана")
                    : "Для проверки привязки нужна сеть")}</strong>
                <small>{binding ? binding.device.name : "Привязка устройства к магазину"}</small>
            </div>
            <button type="button" className={ui.button} disabled={!online || busy || checking || loginBusy} onClick={open}>
                {binding ? "Изменить привязку" : "Привязать кассу"}
            </button>
        </div>
        {online && statusError && <p className={ui.error} role="status">{statusError} <button type="button" onClick={() => void bindingQuery.refetch()} disabled={checking || busy || loginBusy}>Повторить</button></p>}
        {notice && <p className={ui.notice} role="status">{notice}</p>}
        <dialog ref={dialog} className="terminal-dialog pairing-dialog" aria-labelledby="cashier-pairing-title">
            <div className="terminal-dialog-header">
                <h2 id="cashier-pairing-title">Привязать кассу</h2>
                <button type="button" className={ui.button} aria-label="Закрыть" onClick={() => dialog.current?.close()}>×</button>
            </div>
            <p className={ui.muted}>В кабинете владельца откройте магазин → «Кассы» → «Создать код подключения».</p>
            {binding && <p className={ui.muted}>Новый код заменит привязку в этом браузере. Прежняя касса останется в списке владельца, пока её не отключат.</p>}
            <form onSubmit={pair} aria-busy={busy}>
                <fieldset className={ui.fieldset} disabled={busy || !online}>
                    <label className={ui.label}>Код подключения
                        <input className={ui.input + " pairing-code-input"} name="pairing-code" inputMode="numeric" autoComplete="off"
                            required pattern="[0-9]{7}" minLength={7} maxLength={7} placeholder="0000000" value={code}
                            onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 7))} />
                    </label>
                    <label className={ui.label}>Название кассы
                        <input className={ui.input} name="device-name" autoComplete="off" required maxLength={120}
                            value={name} onChange={event => setName(event.target.value)} placeholder="Например, касса у входа" />
                    </label>
                    {error && <p className={ui.error} role="alert">{error}</p>}
                    <button className={ui.buttonBase + " button-primary"} type="submit" disabled={code.length !== 7 || !name.trim()}>
                        {busy ? "Подключаем…" : "Подключить кассу"}
                    </button>
                </fieldset>
            </form>
            {!online && <p className={ui.muted}>Подключитесь к сети, чтобы привязать кассу.</p>}
            <p className="pairing-hint">Код действует 5 минут и используется один раз. Привязка сохраняется после выхода кассира.</p>
        </dialog>
    </>;
}
