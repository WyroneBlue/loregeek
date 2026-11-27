<template>
    <!-- Top band over a 3D scene (3D timeline v2, callout 1): a scrim from
         scrim-strong to scrim-clear behind the header, chips and stone button,
         so posters and worlds never sit visually under the text. Legibility
         scrim from the scrim tokens only: no glow, no blur. Shared by the 3D
         timeline, Werelden and Aarde. -->
    <div class="scrim-band" data-testid="scene-band" data-zoomable>
        <slot />
    </div>
</template>
