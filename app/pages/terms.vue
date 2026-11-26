<template>
    <LegalDocument doc="terms" />
</template>

<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('legal.terms.pageTitle') })
</script>
