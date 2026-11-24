<script setup lang="ts">
import { computed } from 'vue'
import type { ReadingReference } from '../../entities/source'

const props = defineProps<{ reference: ReadingReference; removable?: boolean }>()
const emit = defineEmits<{ visit: [reference: ReadingReference]; remove: [] }>()
const label = computed(() => (props.reference.valid === false ? '已失效 · ' : '') + props.reference.label)
</script>

<template>
  <span class="reference-chip" :class="{ invalid: reference.valid === false }" :title="label">
    <button type="button" @click="emit('visit', reference)">{{ label }}</button>
    <button v-if="removable" class="reference-remove" type="button" :aria-label="'移除引用 ' + label" @click="emit('remove')">×</button>
  </span>
</template>
