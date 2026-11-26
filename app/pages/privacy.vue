<template>
    <LegalDocument doc="privacy" />
</template>

<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('legal.privacy.pageTitle') })
</script>
