<template>
    <!-- Top band over a 3D scene (3D timeline v2, callout 1): a scrim from
         scrim-strong to scrim-clear behind the header, chips and stone button,
         so posters and worlds never sit visually under the text. Legibility
         scrim from the scrim tokens only: no glow, no blur. Shared by the 3D
         timeline, Werelden and Aarde. -->
    <div class="universe-band" data-testid="scene-band">
        <slot />
    </div>
</template>

<style scoped>
.universe-band {
    background-image: linear-gradient(180deg, var(--lg-scrim-strong) 0%, var(--lg-scrim-strong) 72%, var(--lg-scrim-clear) 100%);
}
</style>
