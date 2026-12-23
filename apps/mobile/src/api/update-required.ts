import { createStore, useStore } from "@/storage/store";

const updateRequired = createStore(false);

export const requireUpdate = () => updateRequired.set(true);
export const resetUpdateRequired = () => updateRequired.set(false);
export const useUpdateRequired = () => useStore(updateRequired);
