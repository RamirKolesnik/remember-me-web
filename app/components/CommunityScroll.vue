<script setup lang="ts">
import type { DeedSound } from '~/canvas/heartFx'
import type { Founding } from '~/composables/useFounding'

// The charter of a community, on the same parchment as the purchase
// (ParchmentScroll.vue; the owner's idea, 27.12.2026): it unrolls once enough
// people have settled round a frame of the visitor's, asks for a name and a
// signature (CommunityDeed.vue), gets a seal with two linked hearts, and the
// wall takes over (useFounding). A community that has its name opens it again
// to change it: its seal is on it already.
defineProps<{ of: Founding; open: boolean }>()
const emit = defineEmits<{ closed: []; sound: [kind: DeedSound] }>()
const words = ref<{ place: () => HTMLElement | null; begin: () => void } | null>(null)
</script>

<template>
  <ParchmentScroll
    :open="open"
    titled="charter-title"
    away="Put the charter away"
    short
    :signed="!!of.signed.value"
    relief="hearts"
    :stamped="of.editing.value"
    :seal-on="() => words?.place()"
    @begin="words?.begin()"
    @close="of.close()"
    @sealed="of.sealed()"
    @closed="emit('closed')"
    @sound="emit('sound', $event)"
  >
    <template #default="{ lay, tall, sealed }">
      <CommunityDeed ref="words" :of="of" :sealed="sealed" :kind="lay.kind" :w="lay.w" :k="lay.k" :tall="tall" @pen="emit('sound', 'pen')" />
    </template>
  </ParchmentScroll>
</template>
