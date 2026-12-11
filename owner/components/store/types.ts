export type { Store, Category, Product } from "../../../shared/owner/catalog";

export type RunStoreAction = (action: () => Promise<void>, success: string, onSuccess?: () => void) => Promise<void>;
