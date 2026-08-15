<script setup lang="ts">
import { ref } from "vue";
import SidebarNav from "./SidebarNav.vue";
import Breadcrumbs from "./Breadcrumbs.vue";
import NotificationBell from "./NotificationBell.vue";
import AvatarUploadMenu from "./AvatarUploadMenu.vue";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import { MenuIcon } from "@lucide/vue";

const mobileNavOpen = ref(false);
</script>

<template>
  <!-- h-dvh, not h-screen: on mobile browsers h-screen is sized against the
  layout viewport (i.e. as if the URL/toolbar chrome were always hidden),
  clipping the bottom of this fixed-height shell whenever that chrome is
  actually showing. dvh tracks the real visible viewport. -->
  <div class="flex h-dvh overflow-hidden">
    <!-- was a flat md:w-60 (240px) from 768px all the way up — on a 768px
    or 1024px viewport that left content genuinely cramped (confirmed via
    real screenshots at both widths: a table's columns were squeezed
    against the sidebar with barely any breathing room). Narrower at md,
    stepping up at lg, full width only at xl (1280px) and above, where
    there's enough room to spare it. -->
    <aside
      class="hidden md:flex md:w-48 lg:w-56 xl:w-60 md:shrink-0 md:flex-col border-r bg-card"
    >
      <SidebarNav />
    </aside>

    <Sheet v-model:open="mobileNavOpen">
      <SheetContent side="left" class="w-72 p-0">
        <SheetHeader class="sr-only">
          <SheetTitle>Navigation</SheetTitle>
        </SheetHeader>
        <SidebarNav @navigate="mobileNavOpen = false" />
      </SheetContent>
    </Sheet>

    <div class="flex min-w-0 flex-1 flex-col">
      <header
        class="flex items-center gap-3 border-b bg-card px-4 sm:px-6 py-3"
      >
        <Button
          variant="ghost"
          size="icon"
          class="md:hidden"
          aria-label="Open navigation"
          @click="mobileNavOpen = true"
        >
          <MenuIcon class="size-5" />
        </Button>
        <div class="flex-1 min-w-0">
          <Breadcrumbs />
        </div>
        <div class="flex shrink-0 items-center gap-3">
          <NotificationBell />
          <AvatarUploadMenu />
        </div>
      </header>

      <main class="min-w-0 flex-1 min-h-0 overflow-y-auto">
        <slot />
      </main>
    </div>
  </div>
</template>
