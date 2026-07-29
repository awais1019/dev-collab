<script setup lang="ts">
import { ref, onMounted } from "vue";
import type { TAdminUserResponse } from "@dev-collab/shared";
import { useAuthStore } from "../stores/auth.store.js";
import {
  fetchAdminUsersRequest,
  updateUserStatusRequest,
} from "../services/admin.service.js";

const authStore = useAuthStore();

// flat (not keyed) local state — a single top-level admin page, one
// mounted instance at a time, same reasoning as AnalyticsView.vue. The
// one mutation here (toggling isActive) just patches this array in place;
// nothing else on the page reads this list, so no store is needed.
const users = ref<TAdminUserResponse[]>([]);
const nextCursor = ref<string | null>(null);
const loading = ref(false);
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
    error.value = err.response?.data?.error ?? "Failed to load users";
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
    error.value = err.response?.data?.error ?? "Failed to load more users";
  } finally {
    loading.value = false;
  }
}

async function toggleStatus(user: TAdminUserResponse) {
  actioningId.value = user.id;
  error.value = null;
  try {
    const updated = await updateUserStatusRequest(user.id, !user.isActive);
    const idx = users.value.findIndex((u) => u.id === user.id);
    if (idx !== -1) users.value[idx] = updated;
  } catch (err: any) {
    error.value = err.response?.data?.error ?? "Failed to update user";
  } finally {
    actioningId.value = null;
  }
}

onMounted(loadUsers);
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto space-y-4">
    <h1 class="text-xl font-semibold">Users</h1>

    <p v-if="loading && users.length === 0" class="text-gray-500">
      Loading users...
    </p>
    <p v-else-if="error" class="text-red-500">{{ error }}</p>
    <p v-else-if="users.length === 0" class="text-gray-500">No users.</p>

    <table v-else class="w-full text-sm border-collapse">
      <thead>
        <tr class="text-left text-gray-500 border-b">
          <th class="py-1.5 pr-2 font-medium">Name</th>
          <th class="py-1.5 pr-2 font-medium">Email</th>
          <th class="py-1.5 pr-2 font-medium">Role</th>
          <th class="py-1.5 pr-2 font-medium">Status</th>
          <th class="py-1.5 pr-2 font-medium">Joined</th>
          <th class="py-1.5 font-medium"></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="user in users" :key="user.id" class="border-b last:border-0">
          <td class="py-1.5 pr-2">{{ user.name }}</td>
          <td class="py-1.5 pr-2">{{ user.email }}</td>
          <td class="py-1.5 pr-2">{{ user.role }}</td>
          <td class="py-1.5 pr-2">
            <span :class="user.isActive ? 'text-green-600' : 'text-red-500'">
              {{ user.isActive ? "Active" : "Deactivated" }}
            </span>
          </td>
          <td class="py-1.5 pr-2">
            {{ new Date(user.createdAt).toLocaleDateString() }}
          </td>
          <td class="py-1.5">
            <!--
              UI-convenience only — hides the button for the acting admin's
              own row so it's not even tempting to click. The backend's
              self-guard in admin.service.ts is the real enforcement, same
              pattern as every other permission-UI check in this codebase
              (e.g. TaskCard.vue's canManage).
            -->
            <button
              v-if="user.id !== authStore.user?.id"
              class="text-xs"
              :class="user.isActive ? 'text-red-500' : 'text-green-600'"
              :disabled="actioningId === user.id"
              @click="toggleStatus(user)"
            >
              {{ user.isActive ? "Deactivate" : "Reactivate" }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>

    <button
      v-if="nextCursor"
      class="text-xs text-blue-600"
      :disabled="loading"
      @click="loadMore"
    >
      {{ loading ? "Loading..." : "Load more" }}
    </button>
  </div>
</template>
