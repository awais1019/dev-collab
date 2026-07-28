<script setup lang="ts">
import { ref, computed } from "vue";
import { useAuthStore } from "../stores/auth.store.js";

const authStore = useAuthStore();

// avatarUrl is a relative path from the backend's static mount
// (/uploads/avatars/...), served from a different origin than the
// frontend — prefix it with the API's origin (VITE_API_URL minus its
// trailing /api) to get a loadable <img> src.
const API_ORIGIN = (import.meta.env.VITE_API_URL as string).replace(
  /\/api\/?$/,
  "",
);
const avatarSrc = computed(() =>
  authStore.user?.avatarUrl ? `${API_ORIGIN}${authStore.user.avatarUrl}` : null,
);

const selectedFile = ref<File | null>(null);
const isUploading = ref(false);

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  selectedFile.value = input.files?.[0] ?? null;
}

async function handleUpload() {
  if (!selectedFile.value) return;
  isUploading.value = true;
  try {
    await authStore.updateAvatar(selectedFile.value);
    selectedFile.value = null;
  } catch {
    // authStore.error already set
  } finally {
    isUploading.value = false;
  }
}
</script>

<template>
  <div class="p-6">
    <h1 class="text-xl font-semibold">Dashboard</h1>

    <div class="flex items-center gap-4 mt-4">
      <img
        v-if="avatarSrc"
        :src="avatarSrc"
        alt="Your avatar"
        class="w-16 h-16 rounded-full object-cover border"
      />
      <div
        v-else
        class="w-16 h-16 rounded-full border flex items-center justify-center text-lg text-gray-500 bg-gray-50"
      >
        {{ authStore.user?.name?.[0]?.toUpperCase() ?? "?" }}
      </div>

      <div>
        <p>Welcome, {{ authStore.user?.name }}</p>
        <form
          @submit.prevent="handleUpload"
          class="flex items-center gap-2 mt-2"
        >
          <input
            type="file"
            accept="image/*"
            class="text-xs"
            :disabled="isUploading"
            @change="handleFileChange"
          />
          <button
            type="submit"
            class="text-xs bg-blue-600 text-white px-2 py-1 rounded disabled:opacity-50"
            :disabled="!selectedFile || isUploading"
          >
            {{ isUploading ? "Uploading..." : "Update avatar" }}
          </button>
        </form>
        <p v-if="authStore.error" class="text-red-500 text-xs mt-1">
          {{ authStore.error }}
        </p>
      </div>
    </div>

    <router-link to="/teams" class="mt-4 inline-block text-blue-600 text-sm"
      >My Teams</router-link
    >
  </div>
</template>
