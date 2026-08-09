import { createApp } from "vue";
import "./style.css";
// vue-sonner ships its CSS as a separate package entry point — without
// this, toasts render in the DOM but with none of the library's
// position:fixed/z-index/card styling, effectively invisible.
import "vue-sonner/style.css";
import router from "./router";
import App from "./App.vue";
import { createPinia } from "pinia";
import { useAuthStore } from "./stores/auth.store.ts";

const app = createApp(App);
app.use(createPinia());

const authStore = useAuthStore();
await authStore.initAuth();
app.use(router);
app.mount("#app");
