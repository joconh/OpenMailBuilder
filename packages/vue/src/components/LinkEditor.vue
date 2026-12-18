<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  LINK_TYPES,
  buildLinkUrl,
  type LinkType,
  type LinkTarget,
} from '@openmailbuilder/core';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    targetValue?: LinkTarget;
    noFollow?: boolean;
    linkType?: LinkType;
    testIdPrefix?: string;
    typeTestId?: string;
    urlTestId?: string;
    buttonTestId?: string;
    utmPrefix?: string;
    targetTestId?: string;
    noFollowTestId?: string;
    showType?: boolean;
    showTarget?: boolean;
    showUtm?: boolean;
    showAction?: boolean;
    actionLabel?: string;
    compact?: boolean;
  }>(),
  {
    modelValue: '',
    targetValue: '_blank',
    noFollow: false,
    linkType: 'web',
    testIdPrefix: 'prop-link',
    typeTestId: undefined,
    urlTestId: undefined,
    buttonTestId: undefined,
    utmPrefix: undefined,
    targetTestId: undefined,
    noFollowTestId: undefined,
    showType: true,
    showTarget: true,
    showUtm: true,
    showAction: false,
    actionLabel: 'Link',
    compact: false,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'update:targetValue', value: LinkTarget): void;
  (e: 'update:noFollow', value: boolean): void;
  (e: 'submit', value: { url: string; target: LinkTarget; noFollow: boolean }): void;
}>();

function inferLinkType(value: string): LinkType {
  const lower = value.trim().toLowerCase();
  if (lower.startsWith('mailto:')) return 'email';
  if (lower.startsWith('tel:')) return 'tel';
  if (lower.startsWith('sms:')) return 'sms';
  return 'web';
}

const urlValue = ref(props.modelValue);
const typeValue = ref<LinkType>(props.linkType ?? inferLinkType(props.modelValue));
const targetLocal = ref<LinkTarget>(props.targetValue);
const noFollowLocal = ref(props.noFollow);
const utm = ref({ source: '', medium: '', campaign: '', term: '', content: '' });
let lastEmitted: string | null = null;

const typeId = computed(() => props.typeTestId ?? `${props.testIdPrefix}-type`);
const urlId = computed(() => props.urlTestId ?? `${props.testIdPrefix}-url`);
const buttonId = computed(() => props.buttonTestId ?? `${props.testIdPrefix}-apply`);
const utmBase = computed(() => props.utmPrefix ?? `${props.testIdPrefix}-utm`);
const targetId = computed(() => props.targetTestId ?? `${props.testIdPrefix}-target`);
const noFollowId = computed(() => props.noFollowTestId ?? `${props.testIdPrefix}-nofollow`);

watch(
  () => props.modelValue,
  (value) => {
    if (value === lastEmitted) return;
    urlValue.value = value;
    if (!props.showAction) typeValue.value = props.linkType ?? inferLinkType(value);
  },
);
watch(
  () => props.targetValue,
  (value) => {
    targetLocal.value = value;
  },
);
watch(
  () => props.noFollow,
  (value) => {
    noFollowLocal.value = value;
  },
);

function utmValues() {
  return { ...utm.value };
}

function hasUtm(): boolean {
  return Object.values(utm.value).some((value) => value.trim().length > 0);
}

function buildValue(): string {
  return buildLinkUrl(urlValue.value, { type: typeValue.value, utm: utmValues() });
}

function emitLiveUpdate() {
  if (props.showAction) return;
  const value = hasUtm() || typeValue.value !== 'web' ? buildValue() : urlValue.value;
  lastEmitted = value;
  emit('update:modelValue', value);
}

function onUrlInput(event: Event) {
  urlValue.value = (event.target as HTMLInputElement).value;
  emitLiveUpdate();
}

function onTypeChange(event: Event) {
  typeValue.value = (event.target as HTMLSelectElement).value as LinkType;
  emitLiveUpdate();
}

function onUtmInput() {
  emitLiveUpdate();
}

function onTargetChange(event: Event) {
  targetLocal.value = (event.target as HTMLSelectElement).value as LinkTarget;
  emit('update:targetValue', targetLocal.value);
}

function onNoFollowChange(event: Event) {
  noFollowLocal.value = (event.target as HTMLInputElement).checked;
  emit('update:noFollow', noFollowLocal.value);
}

function submit() {
  const built = buildValue();
  emit('submit', { url: built, target: targetLocal.value, noFollow: noFollowLocal.value });
  if (built && built !== '#') {
    urlValue.value = '';
    lastEmitted = '';
    emit('update:modelValue', '');
  }
}
</script>

<template>
  <div class="omb-link-editor" :class="{ 'is-compact': compact }">
    <form class="omb-inline-form" @submit.prevent="submit">
      <select
        v-if="showType"
        :value="typeValue"
        aria-label="Link type"
        :data-testid="typeId"
        @change="onTypeChange"
      >
        <option v-for="type in LINK_TYPES" :key="type.id" :value="type.id">{{ type.label }}</option>
      </select>
      <input
        type="text"
        :value="urlValue"
        placeholder="https://example.com"
        aria-label="Link URL"
        :data-testid="urlId"
        @input="onUrlInput"
      />
      <button
        v-if="showAction"
        type="submit"
        class="omb-btn omb-btn-small"
        :data-testid="buttonId"
      >
        {{ actionLabel }}
      </button>
    </form>
    <template v-if="showTarget">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>Target</span>
          <select :value="targetLocal" :data-testid="targetId" @change="onTargetChange">
            <option value="_blank">New tab</option>
            <option value="_self">Same tab</option>
          </select>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="noFollowLocal"
            :data-testid="noFollowId"
            @change="onNoFollowChange"
          />
          <span>No-follow</span>
        </label>
      </div>
    </template>
    <template v-if="showUtm">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>UTM source</span>
          <input
            v-model="utm.source"
            type="text"
            placeholder="newsletter"
            :data-testid="`${utmBase}-source`"
            @input="onUtmInput"
          />
        </label>
        <label class="omb-field">
          <span>UTM medium</span>
          <input
            v-model="utm.medium"
            type="text"
            placeholder="email"
            :data-testid="`${utmBase}-medium`"
            @input="onUtmInput"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>UTM campaign</span>
          <input
            v-model="utm.campaign"
            type="text"
            placeholder="spring-sale"
            :data-testid="`${utmBase}-campaign`"
            @input="onUtmInput"
          />
        </label>
        <label class="omb-field">
          <span>UTM term</span>
          <input
            v-model="utm.term"
            type="text"
            placeholder="running+shoes"
            :data-testid="`${utmBase}-term`"
            @input="onUtmInput"
          />
        </label>
      </div>
      <label class="omb-field">
        <span>UTM content</span>
        <input
          v-model="utm.content"
          type="text"
          placeholder="logolink"
          :data-testid="`${utmBase}-content`"
          @input="onUtmInput"
        />
      </label>
    </template>
  </div>
</template>
