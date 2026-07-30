<script setup lang="ts">
import { ref, computed } from "vue";
import { useAuthStore } from "../stores/auth.store.js";
import { Avatar, AvatarImage, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

// avatarUrl is a path relative to the backend's origin, not the frontend's
// — same VITE_API_URL-minus-/api trick used in SidebarNav.vue.
const authStore = useAuthStore();
const API_ORIGIN = (import.meta.env.VITE_API_URL as string).replace(
  /\/api\/?$/,
  "",
);
const avatarSrc = computed(() =>
  authStore.user?.avatarUrl ? `${API_ORIGIN}${authStore.user.avatarUrl}` : null,
);

// moved verbatim from DashboardView.vue's old avatar card — same
// selectedFile/isUploading/handleFileChange/handleUpload logic, same
// authStore.updateAvatar() call, just relocated and restyled.
const selectedFile = ref<File | null>(null);
const isUploading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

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
    if (fileInputRef.value) fileInputRef.value.value = "";
  } catch {
    // authStore.error already set
  } finally {
    isUploading.value = false;
  }
}
</script>

<template>
  <Popover>
    <PopoverTrigger as-child>
      <button class="rounded-full" aria-label="Account and avatar">
        <Avatar class="size-8">
          <AvatarImage v-if="avatarSrc" :src="avatarSrc" alt="" />
          <AvatarFallback class="text-xs">
            {{ authStore.user?.name?.[0]?.toUpperCase() ?? "?" }}
          </AvatarFallback>
        </Avatar>
      </button>
    </PopoverTrigger>
    <PopoverContent align="end" class="w-64 space-y-3">
      <div class="flex flex-col items-center gap-2">
        <Avatar class="size-16 border">
          <AvatarImage v-if="avatarSrc" :src="avatarSrc" alt="Your avatar" />
          <AvatarFallback class="text-lg">
            {{ authStore.user?.name?.[0]?.toUpperCase() ?? "?" }}
          </AvatarFallback>
        </Avatar>
        <p class="text-sm font-medium">{{ authStore.user?.name }}</p>
      </div>

      <!-- hidden native file input, triggered by a styled Button — shadcn's
      Input can't be used here: its template always has v-model on the
      rendered <input>, and Vue's runtime v-model warns for type="file"
      regardless of whether modelValue is bound. Same reasoning the old
      DashboardView.vue avatar card already documented. -->
      <input
        ref="fileInputRef"
        type="file"
        accept="image/*"
        class="hidden"
        :disabled="isUploading"
        @change="handleFileChange"
      />
      <div class="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="isUploading"
          @click="fileInputRef?.click()"
        >
          Choose file
        </Button>
        <span class="text-xs text-muted-foreground truncate">
          {{ selectedFile?.name ?? "No file chosen" }}
        </span>
      </div>

      <Button
        type="button"
        size="sm"
        class="w-full"
        :disabled="!selectedFile || isUploading"
        @click="handleUpload"
      >
        {{ isUploading ? "Uploading..." : "Upload" }}
      </Button>
    </PopoverContent>
  </Popover>
</template>
