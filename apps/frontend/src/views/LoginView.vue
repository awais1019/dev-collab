<script setup lang="ts">
import { ref } from "vue";
import { useRouter, useRoute } from "vue-router";
import { loginSchema } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

const email = ref("");
const password = ref("");
const validationError = ref<string | null>(null);

async function handleSubmit() {
  validationError.value = null;

  const result = loginSchema.safeParse({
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
    await authStore.login(result.data);
    const redirect = (route.query.redirect as string) || "/dashboard";
    router.push(redirect);
  } catch {
    // authStore.error is already set by the store — nothing extra needed here
  }
}
</script>

<template>
  <div class="max-w-sm mx-auto mt-20 p-6 border rounded-lg">
    <h1 class="text-xl font-semibold mb-4">Log In</h1>

    <form @submit.prevent="handleSubmit" class="space-y-4">
      <div>
        <label class="block text-sm mb-1">Email</label>
        <input
          v-model="email"
          type="email"
          class="w-full border rounded px-3 py-2"
          :disabled="authStore.isLoading"
        />
      </div>

      <div>
        <label class="block text-sm mb-1">Password</label>
        <input
          v-model="password"
          type="password"
          class="w-full border rounded px-3 py-2"
          :disabled="authStore.isLoading"
        />
      </div>

      <p v-if="validationError" class="text-red-500 text-sm">
        {{ validationError }}
      </p>
      <p v-if="authStore.error" class="text-red-500 text-sm">
        {{ authStore.error }}
      </p>

      <button
        type="submit"
        class="w-full bg-blue-600 text-white rounded py-2 disabled:opacity-50"
        :disabled="authStore.isLoading"
      >
        {{ authStore.isLoading ? "Logging in..." : "Log In" }}
      </button>
      <p class="text-sm text-center mt-4">
        No account?
        <router-link to="/register" class="text-blue-600">Sign up</router-link>
      </p>
    </form>
  </div>
</template>
