<script setup lang="ts">
// Upload was removed from the user-facing app (out of scope for this
// release) — this is now a read-only avatar+name popover. The component
// keeps its name (AvatarUploadMenu) to avoid a churny rename across its
// one call site (AppShell.vue); its old "upload" half (hidden file input,
// Choose file/Upload buttons, handleFileChange/handleUpload) is gone.
import { computed } from "vue";
import { useAuthStore } from "../stores/auth.store.js";
import { Avatar, AvatarImage, AvatarFallback } from "./ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

// avatarUrl is USUALLY a path relative to the backend's origin, but Google
// Sign-In writes an ABSOLUTE googleusercontent.com URL into the same field
// — see SidebarNav.vue's avatarSrc for the full explanation. Same fix here.
const authStore = useAuthStore();
const API_ORIGIN = (import.meta.env.VITE_API_URL as string).replace(
  /\/api\/?$/,
  "",
);
const avatarSrc = computed(() => {
  const url = authStore.user?.avatarUrl;
  if (!url) return null;
  return /^https?:\/\//.test(url) ? url : `${API_ORIGIN}${url}`;
});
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
        <!-- PopoverContent (w-64) has no overflow-hidden of its own — an
        untruncated name visibly breaks past the popover's border rather
        than wrapping/scrolling. w-full + truncate here caps it against the
        popover's own resolved width. -->
        <p class="w-full truncate text-center text-sm font-medium">
          {{ authStore.user?.name }}
        </p>
      </div>
    </PopoverContent>
  </Popover>
</template>
