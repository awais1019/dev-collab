import { createApp } from "vue";
import "./style.css";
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
