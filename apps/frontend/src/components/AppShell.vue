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
  <div class="flex h-screen overflow-hidden">
    <aside
      class="hidden md:flex md:w-60 md:shrink-0 md:flex-col border-r bg-card"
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
        <div class="flex items-center gap-3">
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
