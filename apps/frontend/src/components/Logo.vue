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
const HEIGHT_CLASSES = { sm: "h-5", md: "h-7", lg: "h-10" } as const;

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
