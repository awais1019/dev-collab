<script setup lang="ts">
import { onMounted } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.store.js";
import Logo from "../components/Logo.vue";
import { Loader2Icon } from "@lucide/vue";

const router = useRouter();
const authStore = useAuthStore();

onMounted(async () => {
  // reuses the existing session-restore action exactly (Day 4) — the
  // backend already set the refresh cookie via the redirect that brought
  // us here, main.ts's own boot-time initAuth() call likely already
  // resolved this, but calling it again here is idempotent and cheap
  await authStore.initAuth();
  if (authStore.isAuthenticated) {
    router.push("/dashboard");
  } else {
    router.push("/login?error=oauth_failed");
  }
});
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-4 sm:p-6">
    <div
      class="w-full max-w-sm p-6 text-center flex flex-col items-center gap-3"
    >
      <Logo size="lg" variant="icon" class="mb-2" />
      <Loader2Icon class="size-6 animate-spin text-muted-foreground" />
      <p class="text-sm text-muted-foreground">Signing you in...</p>
    </div>
  </div>
</template>
