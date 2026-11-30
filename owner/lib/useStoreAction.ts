import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { storeErrorMessage } from "./storeData";

export function useStoreAction(reloadCatalog: () => Promise<void>) {
    const actionMutation = useMutation({
        mutationFn: (action: () => Promise<void>) => action(),
        onSuccess: reloadCatalog,
    });
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const busyRef = useRef(false);

    function clearFeedback() {
        setError("");
        setNotice("");
    }

    async function run(action: () => Promise<void>, success: string, onSuccess?: () => void) {
        if (busyRef.current) return;
        busyRef.current = true;
        clearFeedback();
        try {
            await actionMutation.mutateAsync(action);
            setNotice(success);
            onSuccess?.();
        } catch (error) {
            setError(storeErrorMessage(error));
        } finally {
            busyRef.current = false;
        }
    }

    return { busy: actionMutation.isPending, error, notice, clearFeedback, run };
}
