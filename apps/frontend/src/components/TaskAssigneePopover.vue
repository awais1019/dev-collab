<script setup lang="ts">
import { computed, ref } from "vue";
import { useTeamStore } from "../stores/team.store.js";
import { useTaskStore } from "../stores/task.store.js";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ChevronDownIcon } from "@lucide/vue";

const props = defineProps<{
  taskId: string;
  assignees: string[];
}>();

const teamStore = useTeamStore();
const taskStore = useTaskStore();

// assignee options are ONLY the parent team's members — same shape as
// TaskFormModal.vue's memberOptions, duplicated per this repo's own
// convention of small helper duplication over shared composables (see
// authorName/uploaderName/relativeTime, each independently duplicated
// across CommentList/AttachmentList/ActivityFeed).
const memberOptions = computed(() => {
  const team = teamStore.currentTeam;
  if (!team) return [];
  return team.members.map((m) => {
    const id = typeof m.user === "string" ? m.user : m.user._id;
    const name = typeof m.user === "string" ? "Unknown User" : m.user.name;
    return { id, name };
  });
});

const assigneeNames = computed(() =>
  props.assignees.map((id) => {
    const member = memberOptions.value.find((m) => m.id === id);
    return member?.name ?? "Unknown User";
  }),
);

const filterText = ref("");
const filteredOptions = computed(() =>
  memberOptions.value.filter((m) =>
    m.name.toLowerCase().includes(filterText.value.toLowerCase()),
  ),
);

// no local staging array — every toggle applies immediately, matching the
// Status/Priority inline editors' fire-on-interaction pattern. A failed
// request just leaves currentTask.assignees (and thus these prop-bound
// checkboxes) unchanged.
//
// `pending` guards against a real lost-update bug: `next` is computed from
// `props.assignees`, which only updates once the PATCH resolves and
// currentTask flows back down. Two quick clicks on different members
// before the first request settles would both compute `next` off the SAME
// stale array, so the second PATCH would silently overwrite the first.
const pending = ref(false);
async function toggle(userId: string) {
  if (pending.value) return;
  const next = props.assignees.includes(userId)
    ? props.assignees.filter((id) => id !== userId)
    : [...props.assignees, userId];
  pending.value = true;
  try {
    await taskStore.changeAssignees(props.taskId, next);
  } catch {
    // taskStore.error already set
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <Popover>
    <PopoverTrigger as-child>
      <!-- Button carries whitespace-nowrap (ui/button) with no cap — all
      assignee names joined with ", " could otherwise grow the trigger
      arbitrarily wide. -->
      <Button variant="outline" size="xs" class="max-w-48">
        <span class="truncate">{{
          assigneeNames.length ? assigneeNames.join(", ") : "Unassigned"
        }}</span>
        <ChevronDownIcon class="size-3 shrink-0" />
      </Button>
    </PopoverTrigger>
    <PopoverContent class="w-64 p-2" align="start">
      <Input
        v-model="filterText"
        placeholder="Filter members..."
        class="mb-2 h-8 text-sm"
      />
      <div class="max-h-48 space-y-0.5 overflow-y-auto">
        <p
          v-if="filteredOptions.length === 0"
          class="px-1.5 py-1 text-xs text-muted-foreground"
        >
          No matching members.
        </p>
        <label
          v-for="member in filteredOptions"
          :key="member.id"
          class="flex items-center gap-2 rounded p-1.5 text-sm hover:bg-accent"
        >
          <input
            type="checkbox"
            class="shrink-0"
            :checked="assignees.includes(member.id)"
            :disabled="pending"
            @change="toggle(member.id)"
          />
          <!-- was a bare text node with no wrapper — PopoverContent has no
          overflow-hidden, so a long name would visibly break past the
          popover's border instead of truncating. -->
          <span class="min-w-0 flex-1 truncate">{{ member.name }}</span>
        </label>
      </div>
    </PopoverContent>
  </Popover>
</template>
