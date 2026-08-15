<script setup lang="ts">
import { ref } from "vue";
import { useForm, useField } from "vee-validate";
import { toZodTypedSchema } from "../lib/zodTypedSchema.js";
import { createUserSchema } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import Logo from "../components/Logo.vue";
import { EyeIcon, EyeOffIcon, Loader2Icon } from "@lucide/vue";

const authStore = useAuthStore();

const googleAuthUrl = `${import.meta.env.VITE_API_URL}/auth/google`;

const showPassword = ref(false);

// inline vs. toast, same rule as LoginView.vue: client-side Zod validation
// (via VeeValidate + the shared schema below) stays inline next to each
// field; server errors (authStore.error, toasted by the store) become a
// toast.
const { handleSubmit } = useForm({
  validationSchema: toZodTypedSchema(createUserSchema),
});

// each field validates live as the value changes, but its error is only
// SHOWN once the user has left it at least once (meta.touched) — matches
// LoginView.vue's approach.
const {
  value: name,
  errorMessage: nameError,
  handleBlur: handleNameBlur,
  meta: nameMeta,
} = useField<string>("name");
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

// once set, the template swaps the form for a "check your email" panel —
// the previous behavior (toast + immediate router.push("/login")) meant
// the success message was gone by the time /login rendered, and gave no
// way to resend if the email never arrived.
const registeredEmail = ref<string | null>(null);

const onSubmit = handleSubmit(async (values) => {
  try {
    const res = await authStore.register(values);
    registeredEmail.value = res.email;
  } catch {
    // authStore.error already set
  }
});

async function handleResend() {
  if (!registeredEmail.value) return;
  try {
    await authStore.resendVerification(registeredEmail.value);
  } catch {
    // authStore.error/toast already set
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-4 sm:p-6">
    <div class="w-full max-w-sm p-6 border rounded-lg">
      <div class="flex justify-center mb-6">
        <Logo size="lg" variant="icon" />
      </div>

      <div v-if="registeredEmail" class="space-y-4 text-center">
        <h1 class="text-xl font-semibold">Check your email</h1>
        <p class="text-sm text-muted-foreground">
          We've sent a verification link to
          <span class="font-medium text-foreground">{{ registeredEmail }}</span>
          . Click it to activate your account.
        </p>
        <Button
          type="button"
          variant="outline"
          class="w-full"
          :disabled="authStore.resendLoading"
          @click="handleResend"
        >
          {{
            authStore.resendLoading ? "Sending..." : "Resend verification email"
          }}
        </Button>
        <Button as-child variant="ghost" class="w-full">
          <router-link to="/login">Back to Log In</router-link>
        </Button>
      </div>

      <template v-else>
        <h1 class="text-xl font-semibold text-center">Create your account</h1>
        <p class="text-sm text-muted-foreground text-center mb-6">
          Join your team and start managing projects together.
        </p>

        <form @submit="onSubmit" class="space-y-4">
          <div>
            <Label class="mb-1">Name</Label>
            <Input
              v-model="name"
              type="text"
              :disabled="authStore.isLoading"
              :aria-invalid="nameMeta.touched && !!nameError"
              @blur="handleNameBlur"
            />
            <p
              v-if="nameMeta.touched && nameError"
              class="text-destructive text-sm mt-1"
            >
              {{ nameError }}
            </p>
          </div>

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
            <Loader2Icon
              v-if="authStore.isLoading"
              class="size-4 animate-spin"
            />
            {{ authStore.isLoading ? "Creating account..." : "Create Account" }}
          </Button>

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
            Already have an account?
            <router-link to="/login" class="text-primary">Log in</router-link>
          </p>
        </form>
      </template>
    </div>
  </div>
</template>
