import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { baseApi } from "@/api/index.js";
import { ghlApi } from "@/api/ghlApi.js";
import authReducer from "@/store/authSlice.js";
import uiReducer from "@/store/uiSlice.js";

export function createAppStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      ui: uiReducer,
      [baseApi.reducerPath]: baseApi.reducer,
      [ghlApi.reducerPath]: ghlApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware, ghlApi.middleware),
  });
}

export const store = createAppStore();

// Tracks window focus/online state so polling pauses in background tabs
// (used by the notification bell's skipPollingIfUnfocused / refetchOnFocus).
setupListeners(store.dispatch);
