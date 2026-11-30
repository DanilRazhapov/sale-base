import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "../shared/lib/queryClient";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={createQueryClient()}>
        <App />
    </QueryClientProvider>,
);
