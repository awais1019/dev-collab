<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.store.js";
import { useTeamStore } from "../stores/team.store.js";
import TeamSwitcher from "./TeamSwitcher.vue";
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
  FolderKanbanIcon,
  BarChart3Icon,
  ShieldIcon,
  LogOutIcon,
} from "@lucide/vue";

const emit = defineEmits<{
  navigate: [];
}>();

const router = useRouter();
const authStore = useAuthStore();
const teamStore = useTeamStore();

// team-scoped links have nowhere to point without a selected team — shown
// muted/disabled rather than hidden, so a new user can see they exist.
const projectsHref = computed(() =>
  teamStore.currentTeam ? `/teams/${teamStore.currentTeam._id}/projects` : null,
);
const analyticsHref = computed(() =>
  teamStore.currentTeam
    ? `/teams/${teamStore.currentTeam._id}/analytics`
    : null,
);

// avatarUrl is a path relative to the backend's origin, not the frontend's
// — same VITE_API_URL-minus-/api trick as DashboardView.vue's avatar upload.
const API_ORIGIN = (import.meta.env.VITE_API_URL as string).replace(
  /\/api\/?$/,
  "",
);
const avatarSrc = computed(() =>
  authStore.user?.avatarUrl ? `${API_ORIGIN}${authStore.user.avatarUrl}` : null,
);

async function handleLogout() {
  await authStore.logout();
  emit("navigate");
  router.push("/login");
}

const linkClass =
  "flex items-center gap-2 rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-accent";
const disabledLinkClass =
  "flex items-center gap-2 rounded-md px-2.5 py-2 text-sm text-muted-foreground opacity-50 cursor-not-allowed";
</script>

<template>
  <nav class="flex h-full flex-col">
    <div class="px-4 py-4">
      <Logo size="sm" />
    </div>

    <div class="px-3 pb-3">
      <TeamSwitcher @navigate="emit('navigate')" />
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
        v-if="projectsHref"
        :to="projectsHref"
        :class="linkClass"
        active-class="bg-accent text-primary font-medium"
        @click="emit('navigate')"
      >
        <FolderKanbanIcon class="size-4" />
        Projects
      </router-link>
      <span v-else :class="disabledLinkClass" title="Select a team first">
        <FolderKanbanIcon class="size-4" />
        Projects
      </span>

      <router-link
        v-if="analyticsHref"
        :to="analyticsHref"
        :class="linkClass"
        active-class="bg-accent text-primary font-medium"
        @click="emit('navigate')"
      >
        <BarChart3Icon class="size-4" />
        Analytics
      </router-link>
      <span v-else :class="disabledLinkClass" title="Select a team first">
        <BarChart3Icon class="size-4" />
        Analytics
      </span>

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
            <Avatar class="size-7">
              <AvatarImage v-if="avatarSrc" :src="avatarSrc" alt="" />
              <AvatarFallback class="text-xs">
                {{ authStore.user?.name?.[0]?.toUpperCase() ?? "?" }}
              </AvatarFallback>
            </Avatar>
            <span class="truncate">{{ authStore.user?.name }}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" class="w-56">
          <DropdownMenuItem @click="handleLogout">
            <LogOutIcon class="size-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </nav>
</template>
