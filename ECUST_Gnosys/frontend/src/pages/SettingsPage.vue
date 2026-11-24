<script setup lang="ts">
import { SettingsView } from '../features/settings'

defineProps<{ prefix: string }>()
</script>

<template><SettingsView :prefix="prefix" /></template>
