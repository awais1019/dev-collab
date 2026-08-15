<script setup lang="ts">
import { computed } from "vue";
import lockupLight from "../assets/devcollab-lockup-light.svg";
import iconIndigo from "../assets/devcollab-icon-indigo.svg";

// devcollab-lockup-dark.svg / devcollab-icon-black.svg / devcollab-icon-white.svg
// sit alongside these in src/assets but aren't wired up anywhere — this app
// has no dark-mode toggle to trigger them. Revisit once one actually
// exists instead of building speculative switching logic now.

const props = withDefaults(
  defineProps<{
    size?: "sm" | "md" | "lg";
    variant?: "icon" | "lockup";
  }>(),
  {
    size: "md",
    variant: "lockup",
  },
);

// height-only — the lockup is a wide, non-square graphic (icon + baked-in
// wordmark), so width must scale automatically (w-auto) rather than being
// forced equal to height the way the old inline-SVG size-* classes did.
// "sm" is a responsive ladder (its only call site is SidebarNav.vue,
// confirmed via grep — safe to change without affecting "md"/"lg", which
// stay fixed-size for the auth pages): h-5 in the narrow mobile Sheet
// (where the sidebar's whole nav column is 288px wide), stepping up at
// md/lg to look proportional in the real 240px desktop sidebar instead of
// staying pinned to a phone-appropriate size on a 1920px+ screen.
const HEIGHT_CLASSES = {
  sm: "h-5 md:h-6 lg:h-7",
  md: "h-7",
  lg: "h-12",
} as const;

const src = computed(() =>
  props.variant === "icon" ? iconIndigo : lockupLight,
);
const heightClass = computed(() => HEIGHT_CLASSES[props.size]);
</script>

<template>
  <span class="inline-flex items-center">
    <img :src="src" :class="[heightClass, 'w-auto']" alt="dev-collab" />
  </span>
</template>
