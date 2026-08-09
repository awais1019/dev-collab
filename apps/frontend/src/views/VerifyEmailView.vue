<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.store.js";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import Logo from "../components/Logo.vue";
import { Loader2Icon, CheckCircle2Icon, XCircleIcon } from "@lucide/vue";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const status = ref<"verifying" | "success" | "error">("verifying");
const errorMessage = ref("");
// lets an expired/invalid link recover in place instead of dead-ending at
// a login that would just 403 again — the user's own email, typed here.
const resendEmail = ref("");

async function handleResend() {
  if (!resendEmail.value) return;
  try {
    await authStore.resendVerification(resendEmail.value);
  } catch {
    // authStore.error/toast already set
  }
}

onMounted(async () => {
  const token = route.query.token as string | undefined;
  if (!token) {
    status.value = "error";
    errorMessage.value = "No verification token was provided.";
    return;
  }

  try {
    // auto-logs in on success — go straight to the dashboard rather than
    // making the user log in again right after verifying
    await authStore.verifyEmail(token);
    status.value = "success";
    router.push("/dashboard");
  } catch (err: any) {
    status.value = "error";
    errorMessage.value =
      err.response?.data?.error ??
      "This verification link is invalid or has expired.";
  }
});
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-4 sm:p-6">
    <div class="w-full max-w-sm p-6 border rounded-lg text-center">
      <div class="flex justify-center mb-6">
        <Logo size="lg" variant="icon" />
      </div>

      <div
        v-if="status === 'verifying'"
        class="flex flex-col items-center gap-3"
      >
        <Loader2Icon class="size-6 animate-spin text-muted-foreground" />
        <p class="text-sm text-muted-foreground">Verifying your email...</p>
      </div>

      <div
        v-else-if="status === 'success'"
        class="flex flex-col items-center gap-3"
      >
        <CheckCircle2Icon class="size-8 text-status-done" />
        <h1 class="text-lg font-semibold">Email verified</h1>
        <p class="text-sm text-muted-foreground">
          Taking you to your dashboard...
        </p>
        <Loader2Icon class="size-4 animate-spin text-muted-foreground" />
      </div>

      <div v-else class="flex flex-col items-center gap-3 w-full">
        <XCircleIcon class="size-8 text-destructive" />
        <h1 class="text-lg font-semibold">Verification failed</h1>
        <p class="text-sm text-muted-foreground">{{ errorMessage }}</p>

        <div class="w-full text-left mt-2">
          <Label class="mb-1">Resend to your email</Label>
          <Input v-model="resendEmail" type="email" autocomplete="username" />
        </div>
        <Button
          type="button"
          class="w-full"
          :disabled="authStore.resendLoading || !resendEmail"
          @click="handleResend"
        >
          {{
            authStore.resendLoading ? "Sending..." : "Resend verification email"
          }}
        </Button>
        <Button as-child variant="outline" class="w-full">
          <router-link to="/login">Back to Log In</router-link>
        </Button>
      </div>
    </div>
  </div>
</template>
