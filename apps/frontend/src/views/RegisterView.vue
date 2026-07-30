<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { createUserSchema } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import Logo from "../components/Logo.vue";
import { EyeIcon, EyeOffIcon, Loader2Icon } from "@lucide/vue";

const router = useRouter();
const authStore = useAuthStore();

const name = ref("");
const email = ref("");
const password = ref("");
const showPassword = ref(false);
// inline vs. toast, same rule as LoginView.vue: client-side Zod validation
// (safeParse failures below) stays inline next to the fields; server errors
// (authStore.error, toasted by the store) become a toast.
const validationError = ref<string | null>(null);

async function handleSubmit() {
  validationError.value = null;

  const result = createUserSchema.safeParse({
    name: name.value,
    email: email.value,
    password: password.value,
  });
  if (!result.success) {
    validationError.value = result.error.issues
      .map((i) => i.message)
      .join(", ");
    return;
  }

  try {
    await authStore.register(result.data);
    router.push("/dashboard");
  } catch {
    // authStore.error already set
  }
}
</script>

<template>
  <div class="max-w-sm mx-auto mt-20 p-6 border rounded-lg">
    <Logo size="lg" class="justify-center mb-6" />
    <h1 class="text-xl font-semibold mb-4 text-center">Create Account</h1>

    <form @submit.prevent="handleSubmit" class="space-y-4">
      <div>
        <Label class="mb-1">Name</Label>
        <Input v-model="name" type="text" :disabled="authStore.isLoading" />
      </div>

      <div>
        <Label class="mb-1">Email</Label>
        <Input v-model="email" type="email" :disabled="authStore.isLoading" />
      </div>

      <div>
        <Label class="mb-1">Password</Label>
        <div class="relative">
          <Input
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            class="pr-10"
            :disabled="authStore.isLoading"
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
      </div>

      <p v-if="validationError" class="text-destructive text-sm">
        {{ validationError }}
      </p>

      <Button type="submit" class="w-full" :disabled="authStore.isLoading">
        <Loader2Icon v-if="authStore.isLoading" class="size-4 animate-spin" />
        {{ authStore.isLoading ? "Creating account..." : "Create Account" }}
      </Button>
      <p class="text-sm text-center mt-4">
        Already have an account?
        <router-link to="/login" class="text-primary">Log in</router-link>
      </p>
    </form>
  </div>
</template>
