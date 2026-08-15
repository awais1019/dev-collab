<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.store.js";
import Logo from "./Logo.vue";
import { Avatar, AvatarImage, AvatarFallback } from "./ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  LayoutDashboardIcon,
  UsersIcon,
  ShieldIcon,
  LogOutIcon,
} from "@lucide/vue";

const emit = defineEmits<{
  navigate: [];
}>();

const router = useRouter();
const authStore = useAuthStore();

// avatarUrl is USUALLY a path relative to the backend's origin (locally
// uploaded avatars — same VITE_API_URL-minus-/api trick used elsewhere),
// but Google Sign-In writes an ABSOLUTE googleusercontent.com URL directly
// into the same field (auth.service.ts's googleAuthCallback). Prefixing
// unconditionally rendered every Google user's avatar as
// "http://localhost:4000https://lh3.googleusercontent.com/..." — only
// prefix when it isn't already an absolute URL.
const API_ORIGIN = (import.meta.env.VITE_API_URL as string).replace(
  /\/api\/?$/,
  "",
);
const avatarSrc = computed(() => {
  const url = authStore.user?.avatarUrl;
  if (!url) return null;
  return /^https?:\/\//.test(url) ? url : `${API_ORIGIN}${url}`;
});

const loggingOut = ref(false);
async function handleLogout() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try {
    await authStore.logout();
    emit("navigate");
    router.push("/login");
  } finally {
    loggingOut.value = false;
  }
}

const linkClass =
  "flex items-center gap-2 rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-accent";
</script>

<template>
  <nav class="flex h-full flex-col">
    <div class="px-4 py-4">
      <Logo size="sm" />
    </div>

    <div class="flex-1 space-y-1 px-2">
      <router-link
        to="/dashboard"
        :class="linkClass"
        active-class="bg-accent text-primary font-medium"
        @click="emit('navigate')"
      >
        <LayoutDashboardIcon class="size-4" />
        Dashboard
      </router-link>

      <router-link
        to="/teams"
        :class="linkClass"
        active-class="bg-accent text-primary font-medium"
        @click="emit('navigate')"
      >
        <UsersIcon class="size-4" />
        Teams
      </router-link>

      <!-- most users never see this — only rendered for platform admins -->
      <router-link
        v-if="authStore.user?.role === 'admin'"
        to="/admin"
        :class="linkClass"
        active-class="bg-accent text-primary font-medium"
        @click="emit('navigate')"
      >
        <ShieldIcon class="size-4" />
        Admin
      </router-link>
    </div>

    <div class="border-t px-3 py-3">
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <button
            class="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-accent"
          >
            <Avatar class="size-7 shrink-0">
              <AvatarImage v-if="avatarSrc" :src="avatarSrc" alt="" />
              <AvatarFallback class="text-xs">
                {{ authStore.user?.name?.[0]?.toUpperCase() ?? "?" }}
              </AvatarFallback>
            </Avatar>
            <span class="min-w-0 truncate">{{ authStore.user?.name }}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" class="w-56">
          <DropdownMenuItem :disabled="loggingOut" @click="handleLogout">
            <LogOutIcon class="size-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </nav>
</template>
