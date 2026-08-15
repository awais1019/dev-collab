<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import { toast } from "vue-sonner";
import { useForm, useField } from "vee-validate";
import { toZodTypedSchema } from "../lib/zodTypedSchema.js";
import { loginSchema } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import Logo from "../components/Logo.vue";
import { EyeIcon, EyeOffIcon, Loader2Icon } from "@lucide/vue";

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

const googleAuthUrl = `${import.meta.env.VITE_API_URL}/auth/google`;

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_state_mismatch: "Google sign-in session expired — please try again.",
  oauth_failed: "Google sign-in failed — please try again.",
};

onMounted(() => {
  const error = route.query.error as string | undefined;
  if (error) {
    toast.error(
      OAUTH_ERROR_MESSAGES[error] ??
        "Google sign-in failed — please try again.",
    );
  }
});

const showPassword = ref(false);

// login() only ever returns 403 for the unverified-email case (wrong
// password/inactive account are 401, Google-only account is 400) — set
// when that happens so the template can offer a resend path instead of
// just the generic toast.
const unverifiedEmail = ref<string | null>(null);

async function handleResend() {
  if (!unverifiedEmail.value) return;
  try {
    await authStore.resendVerification(unverifiedEmail.value);
  } catch {
    // authStore.error/toast already set
  }
}

// inline vs. toast, the line this app draws consistently: client-side Zod
// validation (via VeeValidate + the shared schema below) stays inline next
// to each field — it's about what the user just typed, so it belongs right
// there. Anything that comes back from the server (authStore.error,
// surfaced as a toast by the store) is a toast — it's about what the
// backend decided, not the input itself.
const { handleSubmit } = useForm({
  validationSchema: toZodTypedSchema(loginSchema),
});

// each field validates live as the value changes, but its error is only
// SHOWN once the user has left it at least once (meta.touched) — so a
// field doesn't turn red mid-keystroke before the user's even finished it,
// yet corrects itself live once they've been warned.
const {
  value: email,
  errorMessage: emailError,
  handleBlur: handleEmailBlur,
  meta: emailMeta,
} = useField<string>("email");
const {
  value: password,
  errorMessage: passwordError,
  handleBlur: handlePasswordBlur,
  meta: passwordMeta,
} = useField<string>("password");

const onSubmit = handleSubmit(async (values) => {
  unverifiedEmail.value = null;
  try {
    await authStore.login(values);
    const redirect = (route.query.redirect as string) || "/dashboard";
    router.push(redirect);
  } catch (err: any) {
    // authStore.error is already set by the store (toasted) — this just
    // additionally offers a way out of the dead end for this one case
    if (err.response?.status === 403) {
      unverifiedEmail.value = values.email;
    }
  }
});
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-4 sm:p-6">
    <div class="w-full max-w-sm p-6 border rounded-lg">
      <div class="flex justify-center mb-6">
        <Logo size="lg" variant="icon" />
      </div>
      <h1 class="text-xl font-semibold text-center">Welcome back</h1>
      <p class="text-sm text-muted-foreground text-center mb-6">
        Sign in to your teams, projects, and tasks.
      </p>

      <form @submit="onSubmit" class="space-y-4">
        <div>
          <Label class="mb-1">Email</Label>
          <Input
            v-model="email"
            type="email"
            autocomplete="username"
            :disabled="authStore.isLoading"
            :aria-invalid="emailMeta.touched && !!emailError"
            @blur="handleEmailBlur"
          />
          <p
            v-if="emailMeta.touched && emailError"
            class="text-destructive text-sm mt-1"
          >
            {{ emailError }}
          </p>
        </div>

        <div>
          <Label class="mb-1">Password</Label>
          <div class="relative">
            <Input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              class="pr-10"
              :disabled="authStore.isLoading"
              :aria-invalid="passwordMeta.touched && !!passwordError"
              @blur="handlePasswordBlur"
            />
            <button
              type="button"
              class="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
              :aria-label="showPassword ? 'Hide password' : 'Show password'"
              @click="showPassword = !showPassword"
            >
              <EyeOffIcon v-if="showPassword" class="size-4" />
              <EyeIcon v-else class="size-4" />
            </button>
          </div>
          <p
            v-if="passwordMeta.touched && passwordError"
            class="text-destructive text-sm mt-1"
          >
            {{ passwordError }}
          </p>
        </div>

        <Button type="submit" class="w-full" :disabled="authStore.isLoading">
          <Loader2Icon v-if="authStore.isLoading" class="size-4 animate-spin" />
          {{ authStore.isLoading ? "Logging in..." : "Log In" }}
        </Button>

        <div
          v-if="unverifiedEmail"
          class="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm space-y-2"
        >
          <p class="text-destructive">
            This account's email isn't verified yet.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="w-full"
            :disabled="authStore.resendLoading"
            @click="handleResend"
          >
            {{
              authStore.resendLoading
                ? "Sending..."
                : "Resend verification email"
            }}
          </Button>
        </div>

        <!-- plain <a> for a full browser navigation, not an axios call — this
           is a redirect-based OAuth flow, not an API request -->
        <Button as-child variant="outline" class="w-full">
          <a :href="googleAuthUrl">
            <svg viewBox="0 0 24 24" class="size-4">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </a>
        </Button>

        <p class="text-sm text-center mt-4">
          No account?
          <router-link to="/register" class="text-primary">Sign up</router-link>
        </p>
      </form>
    </div>
  </div>
</template>
