<script setup lang="ts">
import { ref, onMounted } from "vue";
import { toast } from "vue-sonner";
import type { TAdminUserResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import {
  fetchAdminUsersRequest,
  updateUserStatusRequest,
} from "../services/admin.service.js";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { Badge } from "../components/ui/badge";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { Button } from "../components/ui/button";
import PageHeader from "../components/PageHeader.vue";
import TableSkeleton from "../components/skeletons/TableSkeleton.vue";
import ErrorState from "../components/ErrorState.vue";

const authStore = useAuthStore();

// flat (not keyed) local state — a single top-level admin page, one
// mounted instance at a time, no need for a store. The one mutation here
// (toggling isActive) just patches this array in place; nothing else on
// the page reads this list.
const users = ref<TAdminUserResponse[]>([]);
const nextCursor = ref<string | null>(null);
// starts true — see AdminDashboardView.vue's loading ref for why.
const loading = ref(true);
const error = ref<string | null>(null);
const actioningId = ref<string | null>(null);

async function loadUsers() {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchAdminUsersRequest();
    users.value = res.users;
    nextCursor.value = res.nextCursor;
  } catch (err: any) {
    const message = err.response?.data?.error ?? "Failed to load users";
    error.value = message;
    toast.error(message);
  } finally {
    loading.value = false;
  }
}

async function loadMore() {
  if (!nextCursor.value) return;
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchAdminUsersRequest(nextCursor.value);
    users.value = [...users.value, ...res.users];
    nextCursor.value = res.nextCursor;
  } catch (err: any) {
    const message = err.response?.data?.error ?? "Failed to load more users";
    error.value = message;
    toast.error(message);
  } finally {
    loading.value = false;
  }
}

async function toggleStatus(user: TAdminUserResponse) {
  actioningId.value = user.id;
  error.value = null;
  const wasActive = user.isActive;
  try {
    const updated = await updateUserStatusRequest(user.id, !wasActive);
    const idx = users.value.findIndex((u) => u.id === user.id);
    if (idx !== -1) users.value[idx] = updated;
    toast.success(wasActive ? "User deactivated" : "User reactivated");
  } catch (err: any) {
    const message = err.response?.data?.error ?? "Failed to update user";
    error.value = message;
    toast.error(message);
  } finally {
    actioningId.value = null;
  }
}

onMounted(loadUsers);
</script>

<template>
  <div class="p-4 sm:p-6 max-w-8xl mx-auto space-y-4">
    <PageHeader title="Users" />

    <TableSkeleton
      v-if="loading && users.length === 0"
      :columns="6"
      :rows="5"
      avatar-first-col
    />
    <ErrorState
      v-else-if="error && users.length === 0"
      :message="error"
      @retry="loadUsers"
    />
    <p v-else-if="users.length === 0" class="text-muted-foreground">
      No users.
    </p>

    <template v-else>
      <!-- sm and up: real table. Same auto-layout-table truncation fix as
      TeamMemberList.vue — was the worst offender of the six tables: bare
      {{ user.name }}/{{ user.email }} text nodes with zero wrapper, zero
      min-w-0, zero truncate, across 6 whitespace-nowrap columns. -->
      <div class="hidden overflow-hidden rounded-lg border shadow-sm sm:block">
        <div class="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead class="max-w-56">Email</TableHead>
                <TableHead class="w-[1%] whitespace-nowrap">Role</TableHead>
                <TableHead class="w-[1%] whitespace-nowrap">Status</TableHead>
                <TableHead class="w-[1%] whitespace-nowrap">Joined</TableHead>
                <TableHead class="w-[1%] whitespace-nowrap"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="user in users" :key="user.id">
                <TableCell class="max-w-0 w-full">
                  <div class="flex min-w-0 items-center gap-2">
                    <Avatar class="size-6 shrink-0">
                      <AvatarFallback class="text-xs">
                        {{ user.name[0]?.toUpperCase() }}
                      </AvatarFallback>
                    </Avatar>
                    <span class="min-w-0 truncate">{{ user.name }}</span>
                  </div>
                </TableCell>
                <TableCell class="max-w-56 truncate">{{
                  user.email
                }}</TableCell>
                <TableCell class="w-[1%] whitespace-nowrap">
                  <Badge
                    :variant="user.role === 'admin' ? 'default' : 'secondary'"
                  >
                    {{ user.role }}
                  </Badge>
                </TableCell>
                <TableCell class="w-[1%] whitespace-nowrap">
                  <Badge
                    :variant="user.isActive ? 'outline' : 'destructive'"
                    :class="
                      user.isActive && 'text-emerald-600 border-emerald-300'
                    "
                  >
                    {{ user.isActive ? "Active" : "Deactivated" }}
                  </Badge>
                </TableCell>
                <TableCell class="w-[1%] whitespace-nowrap font-mono text-xs">
                  {{ new Date(user.createdAt).toLocaleDateString() }}
                </TableCell>
                <TableCell class="w-[1%] whitespace-nowrap">
                  <!--
                  UI-convenience only — hides the button for the acting admin's
                  own row so it's not even tempting to click. The backend's
                  self-guard in admin.service.ts is the real enforcement, same
                  pattern as every other permission-UI check in this codebase
                  (e.g. TaskCard.vue's canManage).
                -->
                  <Button
                    v-if="user.id !== authStore.user?.id"
                    variant="ghost"
                    size="xs"
                    :class="
                      user.isActive ? 'text-destructive' : 'text-status-done'
                    "
                    :disabled="actioningId === user.id"
                    @click="toggleStatus(user)"
                  >
                    {{ user.isActive ? "Deactivate" : "Reactivate" }}
                  </Button>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>

      <!-- below sm: stacked cards, not a horizontally-scrolling 6-column
      table — same pattern as TeamMemberList.vue. -->
      <ul
        class="divide-y overflow-hidden rounded-lg border shadow-sm sm:hidden"
      >
        <li
          v-for="user in users"
          :key="user.id"
          class="flex items-start gap-3 p-3"
        >
          <Avatar class="size-8 shrink-0">
            <AvatarFallback class="text-xs">
              {{ user.name[0]?.toUpperCase() }}
            </AvatarFallback>
          </Avatar>
          <div class="min-w-0 flex-1 space-y-1.5">
            <p class="font-medium truncate">{{ user.name }}</p>
            <p class="text-xs text-muted-foreground truncate">
              {{ user.email }}
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="user.role === 'admin' ? 'default' : 'secondary'">
                {{ user.role }}
              </Badge>
              <Badge
                :variant="user.isActive ? 'outline' : 'destructive'"
                :class="user.isActive && 'text-emerald-600 border-emerald-300'"
              >
                {{ user.isActive ? "Active" : "Deactivated" }}
              </Badge>
              <span class="font-mono text-xs text-muted-foreground">{{
                new Date(user.createdAt).toLocaleDateString()
              }}</span>
            </div>
            <Button
              v-if="user.id !== authStore.user?.id"
              variant="ghost"
              size="xs"
              class="-ml-2"
              :class="user.isActive ? 'text-destructive' : 'text-status-done'"
              :disabled="actioningId === user.id"
              @click="toggleStatus(user)"
            >
              {{ user.isActive ? "Deactivate" : "Reactivate" }}
            </Button>
          </div>
        </li>
      </ul>
    </template>

    <Button
      v-if="nextCursor"
      variant="link"
      size="sm"
      class="h-auto p-0"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load more" }}
    </Button>
  </div>
</template>
