export const ownerKeys = {
    account: (userId: string) => ["owner", userId] as const,
    access: (userId: string) => [...ownerKeys.account(userId), "access"] as const,
    stores: (userId: string) => [...ownerKeys.account(userId), "stores"] as const,
    store: (userId: string, storeId: string | undefined) => [...ownerKeys.account(userId), "store", storeId] as const,
};
