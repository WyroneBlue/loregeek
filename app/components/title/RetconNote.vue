<template>
    <!-- "Later aangepast" (Jka4F). The page renders this only when the title
         and every title the note mentions are watched (isRetconVisible). -->
    <section class="flex flex-col gap-2 rounded-card border border-border-strong bg-surface p-4" :aria-labelledby="headingId" data-testid="retcon-note">
        <div class="flex items-center gap-2">
            <RotateCcw class="size-4.5 shrink-0 text-queued" aria-hidden="true" />
            <h2 :id="headingId" class="text-ui font-semibold text-fg">{{ $t('titlePage.retcon.title') }}</h2>
        </div>
        <p class="text-sm text-fg-2">{{ note }}</p>
    </section>
</template>

<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'

defineProps<{ note: string }>()

const headingId = `retcon-${useId()}`
</script>
