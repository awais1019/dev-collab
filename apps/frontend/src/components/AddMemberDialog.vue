<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useDebounceFn } from "@vueuse/core";
import { toast } from "vue-sonner";
import type { TEligibleUserResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import { fetchEligibleMembersRequest } from "../services/team.service.js";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Avatar, AvatarFallback } from "./ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { SearchIcon, CheckIcon } from "@lucide/vue";

const props = defineProps<{
  teamId: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

function handleOpenChange(open: boolean) {
  if (!open) emit("close");
}

const teamStore = useTeamStore();

const searchInput = ref("");
const candidates = ref<TEligibleUserResponse[]>([]);
const candidatesLoading = ref(false);
const selectedUserId = ref<string | null>(null);
const role = ref<"admin" | "member">("member");
const isSubmitting = ref(false);

async function loadCandidates() {
  candidatesLoading.value = true;
  try {
    candidates.value = await fetchEligibleMembersRequest(
      props.teamId,
      searchInput.value || undefined,
    );
  } catch (err: any) {
    // previously no catch at all — a rejected fetch (e.g. a 403 if
    // eligible-members' admin-only gate is ever hit by a non-admin) was an
    // unhandled promise rejection and left this list silently empty with
    // no explanation. Now open only to admins (TeamMembersView.vue), but
    // this stays as a genuine defensive fix, not just dead code.
    const message =
      err.response?.data?.error ?? "Failed to load eligible members";
    toast.error(message);
  } finally {
    candidatesLoading.value = false;
  }
}

const debouncedLoad = useDebounceFn(loadCandidates, 300);

function handleSearchInput() {
  selectedUserId.value = null;
  debouncedLoad();
}

onMounted(loadCandidates);

async function handleAdd() {
  if (!selectedUserId.value) return;
  isSubmitting.value = true;
  try {
    await teamStore.addMember(props.teamId, selectedUserId.value, role.value);
    emit("close");
  } catch {
    // teamStore.error already set (toasted)
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <Dialog :open="true" @update:open="handleOpenChange">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Add Member</DialogTitle>
      </DialogHeader>

      <div class="space-y-4">
        <div class="relative">
          <SearchIcon
            class="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
          />
          <Input
            v-model="searchInput"
            placeholder="Search by name or email..."
            class="pl-8"
            @input="handleSearchInput"
          />
        </div>

        <div class="max-h-56 overflow-y-auto rounded-md border">
          <p v-if="candidatesLoading" class="p-3 text-sm text-muted-foreground">
            Loading...
          </p>
          <p
            v-else-if="candidates.length === 0 && searchInput"
            class="p-3 text-sm text-muted-foreground"
          >
            No eligible users match "{{ searchInput }}".
          </p>
          <p
            v-else-if="candidates.length === 0"
            class="p-3 text-sm text-muted-foreground"
          >
            Everyone eligible is already on this team.
          </p>
          <ul v-else class="divide-y">
            <li v-for="user in candidates" :key="user._id">
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
                :class="selectedUserId === user._id && 'bg-accent'"
                @click="selectedUserId = user._id"
              >
                <Avatar class="size-6 shrink-0">
                  <AvatarFallback class="text-xs">
                    {{ user.name[0]?.toUpperCase() }}
                  </AvatarFallback>
                </Avatar>
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium">{{
                    user.name
                  }}</span>
                  <span class="block truncate text-xs text-muted-foreground">{{
                    user.email
                  }}</span>
                </span>
                <CheckIcon
                  v-if="selectedUserId === user._id"
                  class="size-4 shrink-0 text-primary"
                />
              </button>
            </li>
          </ul>
        </div>

        <div>
          <Label class="mb-1">Role</Label>
          <Select v-model="role" :disabled="isSubmitting">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="member">Member</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            :disabled="isSubmitting"
            @click="emit('close')"
          >
            Cancel
          </Button>
          <Button
            type="button"
            :disabled="!selectedUserId || isSubmitting"
            @click="handleAdd"
          >
            {{ isSubmitting ? "Adding..." : "Add" }}
          </Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
