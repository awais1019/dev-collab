<script setup lang="ts">
import { computed, ref } from "vue";
import { useAuthStore } from "../stores/auth.store.js";
import type { TTeamMemberResponse, TTeamResponse } from "@dev-collab/shared";
import { useTeamStore } from "../stores/team.store.js";
import ConfirmDialog from "./ConfirmDialog.vue";
import { Badge } from "./ui/badge";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  ShieldCheckIcon,
  CrownIcon,
  UsersIcon,
  MoreVerticalIcon,
} from "@lucide/vue";

const props = defineProps<{
  team: TTeamResponse;
}>();

const teamStore = useTeamStore();
const authStore = useAuthStore();

const isAdmin = computed(
  () => teamStore.currentUserRoleInCurrentTeam === "admin",
);

// role changes are enforced OWNER-only on the backend (stricter than the
// admin-or-higher check add/remove use — a non-owner admin gets 403 there),
// so this needs its own check rather than reusing isAdmin.
const isOwner = computed(() => props.team.owner === authStore.user?.id);

const changingRoleForUserId = ref<string | null>(null);

async function toggleMemberRole(
  userId: string,
  currentRole: "admin" | "member",
) {
  const nextRole = currentRole === "admin" ? "member" : "admin";
  changingRoleForUserId.value = userId;
  try {
    await teamStore.updateMemberRole(props.team._id, userId, nextRole);
  } catch {
    // teamStore.error already set
  } finally {
    changingRoleForUserId.value = null;
  }
}

// `removeDialogOpen` is deliberately a SEPARATE ref from
// `pendingRemoveUserId`, not derived from it (`:open="!!pendingRemoveUserId"`)
// — that was the actual bug. Reka's AlertDialogAction has its own internal
// close handler that fires the `update:open(false)` event BEFORE this
// component's own `@click` handler runs (Vue merges fallthrough `on*`
// listeners with the component's own listener first), so a `!v &&
// (pendingRemoveUserId = null)` handler on `@update:open` wiped the id
// before `confirmRemoveMember` ever read it — every removal silently
// no-op'd on the `if (!userId) return` below, with no error since nothing
// actually failed. Same fix shape TaskListView.vue's delete-task dialog
// already uses safely.
const removeDialogOpen = ref(false);
const pendingRemoveUserId = ref<string | null>(null);

function requestRemoveMember(userId: string) {
  pendingRemoveUserId.value = userId;
  removeDialogOpen.value = true;
}

async function confirmRemoveMember() {
  removeDialogOpen.value = false;
  const userId = pendingRemoveUserId.value;
  pendingRemoveUserId.value = null;
  if (!userId) return;
  try {
    await teamStore.removeMember(props.team._id, userId);
  } catch {
    // teamStore.error already set
  }
}

function memberDisplayName(member: TTeamMemberResponse) {
  return member.user && typeof member.user !== "string"
    ? member.user.name
    : "Unknown User";
}

function memberEmail(member: TTeamMemberResponse) {
  return member.user && typeof member.user !== "string"
    ? member.user.email
    : null;
}

function memberUserId(member: TTeamResponse["members"][number]) {
  return typeof member.user === "string" ? member.user : member.user._id;
}

// gates whether the mobile kebab menu renders at all for a row — mirrors
// the two v-if conditions the desktop table's two action buttons already
// use, so a row with neither action available (e.g. your own row, or a
// non-owner admin viewing another admin) shows no menu instead of an empty
// one.
function canManageMember(member: TTeamResponse["members"][number]) {
  const userId = memberUserId(member);
  const notSelf = userId !== authStore.user?.id;
  const canToggleRole = isOwner.value && notSelf;
  const canRemove = isAdmin.value && notSelf && userId !== props.team.owner;
  return canToggleRole || canRemove;
}
</script>

<template>
  <div>
    <template v-if="team.members.length">
      <!-- sm and up: real table. Root cause of the member-overflow bug —
      TableCell/TableHead hard-code whitespace-nowrap and Table renders a
      w-full AUTO-LAYOUT table, so a <td> has no resolved width and just
      grows to fit its content; the old min-w-0 + truncate on the name cell
      were consequently inert (truncate needs a resolved width to ellipsis
      against, and never got one). Fixed with the standard auto-layout-table
      trick: `max-w-0 w-full` on the name cell gives it a real content box
      (truncate now actually engages), while `w-[1%] whitespace-nowrap` on the
      Role/Actions cells makes them claim only their content's width —
      between the two, the name column absorbs 100% of the leftover space
      instead of the row growing past its container. -->
      <div class="hidden overflow-hidden rounded-lg border shadow-sm sm:block">
        <Table>
          <TableHeader>
            <TableRow class="bg-muted hover:bg-muted">
              <TableHead
                class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >Name</TableHead
              >
              <TableHead
                class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >Role</TableHead
              >
              <TableHead
                class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              ></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="member in team.members"
              :key="member._id"
              class="even:bg-muted/40 hover:bg-accent transition-colors"
            >
              <TableCell class="max-w-0 w-full px-4 py-3.5">
                <div class="flex min-w-0 items-center gap-2.5">
                  <Avatar class="size-7 shrink-0">
                    <AvatarFallback class="text-xs">
                      {{ memberDisplayName(member)[0] }}
                    </AvatarFallback>
                  </Avatar>
                  <div class="min-w-0 flex-1">
                    <p class="font-medium truncate">
                      {{ memberDisplayName(member) }}
                    </p>
                    <p
                      v-if="memberEmail(member)"
                      class="text-xs text-muted-foreground truncate"
                    >
                      {{ memberEmail(member) }}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                <div class="flex items-center gap-2">
                  <Badge
                    :variant="member.role === 'admin' ? 'default' : 'secondary'"
                  >
                    <ShieldCheckIcon
                      v-if="member.role === 'admin'"
                      class="size-3"
                    />
                    {{ member.role === "admin" ? "Admin" : "Member" }}
                  </Badge>
                  <span
                    v-if="memberUserId(member) === team.owner"
                    class="flex items-center gap-1 text-xs text-muted-foreground"
                  >
                    <CrownIcon class="size-3" />
                    Owner
                  </span>
                </div>
              </TableCell>
              <TableCell class="w-[1%] whitespace-nowrap px-4 py-3.5">
                <div class="flex items-center justify-end gap-3">
                  <Button
                    v-if="
                      isOwner && memberUserId(member) !== authStore.user?.id
                    "
                    type="button"
                    variant="ghost"
                    size="xs"
                    class="text-primary"
                    :disabled="changingRoleForUserId === memberUserId(member)"
                    @click="toggleMemberRole(memberUserId(member), member.role)"
                  >
                    {{
                      changingRoleForUserId === memberUserId(member)
                        ? "..."
                        : member.role === "admin"
                          ? "Make member"
                          : "Make admin"
                    }}
                  </Button>
                  <Button
                    v-if="
                      isAdmin &&
                      memberUserId(member) !== authStore.user?.id &&
                      memberUserId(member) !== team.owner
                    "
                    type="button"
                    variant="ghost"
                    size="xs"
                    class="text-destructive"
                    @click="requestRemoveMember(memberUserId(member))"
                  >
                    Remove
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <!-- below sm: stacked cards, not a horizontally-scrolling table — a
      scroller still requires sideways scrolling to reach Make
      admin/Remove, which is what this fix is actually for. Actions move
      into a kebab menu, same pattern TeamCard.vue/CommentList.vue already
      use elsewhere in this app. -->
      <ul
        class="divide-y overflow-hidden rounded-lg border shadow-sm sm:hidden"
      >
        <li
          v-for="member in team.members"
          :key="member._id"
          class="flex items-center gap-3 p-3"
        >
          <Avatar class="size-8 shrink-0">
            <AvatarFallback class="text-xs">
              {{ memberDisplayName(member)[0] }}
            </AvatarFallback>
          </Avatar>
          <div class="min-w-0 flex-1">
            <p class="font-medium truncate">
              {{ memberDisplayName(member) }}
            </p>
            <p
              v-if="memberEmail(member)"
              class="text-xs text-muted-foreground truncate"
            >
              {{ memberEmail(member) }}
            </p>
            <div class="mt-1.5 flex items-center gap-2">
              <Badge
                :variant="member.role === 'admin' ? 'default' : 'secondary'"
              >
                <ShieldCheckIcon
                  v-if="member.role === 'admin'"
                  class="size-3"
                />
                {{ member.role === "admin" ? "Admin" : "Member" }}
              </Badge>
              <span
                v-if="memberUserId(member) === team.owner"
                class="flex items-center gap-1 text-xs text-muted-foreground"
              >
                <CrownIcon class="size-3" />
                Owner
              </span>
            </div>
          </div>
          <DropdownMenu v-if="canManageMember(member)">
            <DropdownMenuTrigger as-child>
              <button
                type="button"
                class="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-accent"
                aria-label="Member actions"
              >
                <MoreVerticalIcon class="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                v-if="isOwner && memberUserId(member) !== authStore.user?.id"
                :disabled="changingRoleForUserId === memberUserId(member)"
                @click="toggleMemberRole(memberUserId(member), member.role)"
              >
                {{ member.role === "admin" ? "Make member" : "Make admin" }}
              </DropdownMenuItem>
              <DropdownMenuItem
                v-if="
                  isAdmin &&
                  memberUserId(member) !== authStore.user?.id &&
                  memberUserId(member) !== team.owner
                "
                variant="destructive"
                @click="requestRemoveMember(memberUserId(member))"
              >
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      </ul>
    </template>

    <!-- defensive only — a team always has at least its owner as a member,
    enforced at creation, so this is effectively unreachable in practice. -->
    <div v-else class="flex flex-col items-center gap-2 py-12 text-center">
      <UsersIcon class="size-8 text-muted-foreground" />
      <p class="text-sm text-muted-foreground">No members yet.</p>
    </div>

    <ConfirmDialog
      v-model:open="removeDialogOpen"
      description="Remove this member from the team?"
      confirm-text="Remove"
      @confirm="confirmRemoveMember"
    />
  </div>
</template>
