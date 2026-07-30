<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    size?: "sm" | "md" | "lg";
  }>(),
  {
    size: "md",
  },
);

// icon size / wordmark size / gap, keyed off the same size prop so the
// mark and text always scale together — sm for the sidebar (~20px icon),
// md as a general default, lg for the auth pages (~40px icon).
// strokeWidth is bumped for "sm": at a 28-unit viewBox scaled down to a
// 20px render, the base 1.5 spec value renders at ~1.07px effective
// on-screen width — thin enough to look wispy/disappear. Bumped to 2
// there (~1.43px effective) so the cut edge stays crisp; md/lg keep the
// exact 1.5 spec value (renders at 1.5px / ~2.14px respectively).
const SIZE_CLASSES = {
  sm: { icon: "size-5", text: "text-sm", gap: "gap-1.5", strokeWidth: 2 },
  md: { icon: "size-7", text: "text-base", gap: "gap-2", strokeWidth: 1.5 },
  lg: { icon: "size-10", text: "text-2xl", gap: "gap-3", strokeWidth: 1.5 },
} as const;

const classes = computed(() => SIZE_CLASSES[props.size]);
</script>

<template>
  <span class="inline-flex items-center" :class="classes.gap">
    <svg
      :class="classes.icon"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <!-- Square A (back) -->
      <rect x="3" y="3" width="16" height="16" rx="5" class="fill-primary" />
      <!-- Square B (front) — fill matches the PAGE background (var(--background),
      not --card/--popover) so it "cuts" a crisp notch out of Square A. This is
      an approximation on card/popover surfaces (#FFFFFF) since --background is
      #FAFAF9, not a literal per-surface match — the two are close enough in
      luminance to read as seamless at icon scale, verified in both contexts. -->
      <rect
        x="9"
        y="9"
        width="16"
        height="16"
        rx="5"
        class="fill-background stroke-primary"
        :stroke-width="classes.strokeWidth"
      />
    </svg>
    <span class="font-semibold" :class="classes.text">dev-collab</span>
  </span>
</template>
