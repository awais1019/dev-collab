<script setup lang="ts">
import { onMounted } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.store.js";
import Logo from "../components/Logo.vue";
import { Loader2Icon } from "@lucide/vue";

const router = useRouter();
const authStore = useAuthStore();

onMounted(() => {
  // main.ts's boot-time authStore.initAuth() already ran to completion
  // before app.mount() — this component cannot exist until after that,
  // since the router (which renders it) isn't installed until after that
  // awaited call. A second initAuth() call here used to double the
  // POST /auth/refresh cost of every OAuth login: harmless against the
  // generous dev-only rate limit (50/15min) but enough to silently halve
  // how many logins a real user could attempt before a 429 got
  // misreported as "OAuth failed" in production (5/15min).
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
