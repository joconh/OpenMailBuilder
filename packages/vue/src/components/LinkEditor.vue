<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  LINK_TYPES,
  applyLinkType,
  buildLinkUrl,
  parseUtmParams,
  stripUtmParams,
  validateLinkUrl,
  type LinkType,
  type LinkTarget,
} from '@openmailbuilder/core';
import { localizedLinkTypeLabel, useEditorMessages } from '../messages.js';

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
    errorTestId?: string;
    removeTestId?: string;
    showType?: boolean;
    showTarget?: boolean;
    showUtm?: boolean;
    showAction?: boolean;
    showRemove?: boolean;
    actionLabel?: string;
    removeLabel?: string;
    compact?: boolean;
  }>(),
  {
    modelValue: '',
    targetValue: '_blank',
    noFollow: false,
    linkType: undefined,
    testIdPrefix: 'prop-link',
    typeTestId: undefined,
    urlTestId: undefined,
    buttonTestId: undefined,
    utmPrefix: undefined,
    targetTestId: undefined,
    noFollowTestId: undefined,
    errorTestId: undefined,
    removeTestId: undefined,
    showType: true,
    showTarget: true,
    showUtm: true,
    showAction: false,
    showRemove: false,
    actionLabel: undefined,
    removeLabel: undefined,
    compact: false,
  },
);

const messages = useEditorMessages();
const resolvedActionLabel = computed(() => props.actionLabel ?? messages.value.link);
const resolvedRemoveLabel = computed(() => props.removeLabel ?? messages.value.removeLink);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'update:targetValue', value: LinkTarget): void;
  (e: 'update:noFollow', value: boolean): void;
  (e: 'submit', value: { url: string; target: LinkTarget; noFollow: boolean }): void;
  (e: 'remove'): void;
}>();

function inferLinkType(value: string): LinkType {
  const lower = value.trim().toLowerCase();
  if (lower.startsWith('mailto:')) return 'email';
  if (lower.startsWith('tel:')) return 'tel';
  if (lower.startsWith('sms:')) return 'sms';
  if (lower.startsWith('#') || value.includes('{{')) return 'special';
  return 'web';
}

function initialUtm(value: string) {
  const parsed = parseUtmParams(value);
  return {
    source: parsed.source ?? '',
    medium: parsed.medium ?? '',
    campaign: parsed.campaign ?? '',
    term: parsed.term ?? '',
    content: parsed.content ?? '',
  };
}

const urlValue = ref(stripUtmParams(props.modelValue));
const typeValue = ref<LinkType>(props.linkType ?? inferLinkType(props.modelValue));
const targetLocal = ref<LinkTarget>(props.targetValue);
const noFollowLocal = ref(props.noFollow);
const utm = ref(initialUtm(props.modelValue));
const touched = ref(false);
const submitAttempted = ref(false);
let lastEmitted: string | null = null;

const typeId = computed(() => props.typeTestId ?? `${props.testIdPrefix}-type`);
const urlId = computed(() => props.urlTestId ?? `${props.testIdPrefix}-url`);
const buttonId = computed(() => props.buttonTestId ?? `${props.testIdPrefix}-apply`);
const utmBase = computed(() => props.utmPrefix ?? `${props.testIdPrefix}-utm`);
const targetId = computed(() => props.targetTestId ?? `${props.testIdPrefix}-target`);
const noFollowId = computed(() => props.noFollowTestId ?? `${props.testIdPrefix}-nofollow`);
const errorId = computed(() => props.errorTestId ?? `${props.testIdPrefix}-error`);
const removeId = computed(() => props.removeTestId ?? `${props.testIdPrefix}-remove`);

const placeholder = computed(
  () => LINK_TYPES.find((type) => type.id === typeValue.value)?.placeholder ?? 'https://example.com',
);

const validationError = computed(() => {
  const raw = urlValue.value.trim();
  if (!raw) return '';
  const typed = applyLinkType(raw, typeValue.value);
  const result = validateLinkUrl(typed);
  if (!result.valid) return result.reason || messages.value.invalidUrl;
  return '';
});

const showError = computed(
  () => Boolean(validationError.value) && (touched.value || submitAttempted.value),
);

function hydrateFromModel(value: string) {
  urlValue.value = stripUtmParams(value);
  utm.value = initialUtm(value);
  if (!props.showAction) typeValue.value = props.linkType ?? inferLinkType(value);
}

watch(
  () => props.modelValue,
  (value) => {
    if (value === lastEmitted) return;
    hydrateFromModel(value);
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
watch(
  () => props.linkType,
  (value) => {
    if (value) typeValue.value = value;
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
  touched.value = true;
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
  submitAttempted.value = true;
  if (validationError.value) return;
  const built = buildValue();
  emit('submit', { url: built, target: targetLocal.value, noFollow: noFollowLocal.value });
  if (built && built !== '#') {
    urlValue.value = '';
    utm.value = initialUtm('');
    lastEmitted = '';
    touched.value = false;
    submitAttempted.value = false;
    emit('update:modelValue', '');
  }
}

function remove() {
  emit('remove');
}
</script>

<template>
  <div class="omb-link-editor" :class="{ 'is-compact': compact }">
    <form class="omb-inline-form" novalidate @submit.prevent="submit">
      <select
        v-if="showType"
        :value="typeValue"
        :aria-label="messages.linkType"
        :data-testid="typeId"
        @change="onTypeChange"
      >
        <option v-for="type in LINK_TYPES" :key="type.id" :value="type.id">
          {{ localizedLinkTypeLabel(messages, type.id) }}
        </option>
      </select>
      <input
        type="text"
        :value="urlValue"
        :placeholder="placeholder"
        :aria-label="messages.linkUrl"
        :aria-invalid="showError"
        :aria-describedby="showError ? errorId : undefined"
        :data-testid="urlId"
        @input="onUrlInput"
      />
      <button
        v-if="showAction"
        type="submit"
        class="omb-btn omb-btn-small"
        :data-testid="buttonId"
      >
        {{ resolvedActionLabel }}
      </button>
      <button
        v-if="showRemove"
        type="button"
        class="omb-btn omb-btn-small omb-btn-ghost"
        :aria-label="resolvedRemoveLabel"
        :data-testid="removeId"
        @click="remove"
      >
        {{ resolvedRemoveLabel }}
      </button>
    </form>
    <p
      v-if="showError"
      :id="errorId"
      class="omb-error omb-link-error"
      role="alert"
      :data-testid="errorId"
    >
      {{ validationError }}
    </p>
    <template v-if="showTarget">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.target }}</span>
          <select :value="targetLocal" :data-testid="targetId" @change="onTargetChange">
            <option value="_blank">{{ messages.newTab }}</option>
            <option value="_self">{{ messages.sameTab }}</option>
          </select>
        </label>
        <label class="omb-toggle">
          <input
            type="checkbox"
            :checked="noFollowLocal"
            :data-testid="noFollowId"
            @change="onNoFollowChange"
          />
          <span>{{ messages.noFollow }}</span>
        </label>
      </div>
    </template>
    <template v-if="showUtm">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.utmSource }}</span>
          <input
            v-model="utm.source"
            type="text"
            :placeholder="messages.utmSourcePlaceholder"
            :data-testid="`${utmBase}-source`"
            @input="onUtmInput"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.utmMedium }}</span>
          <input
            v-model="utm.medium"
            type="text"
            :placeholder="messages.utmMediumPlaceholder"
            :data-testid="`${utmBase}-medium`"
            @input="onUtmInput"
          />
        </label>
      </div>
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.utmCampaign }}</span>
          <input
            v-model="utm.campaign"
            type="text"
            :placeholder="messages.utmCampaignPlaceholder"
            :data-testid="`${utmBase}-campaign`"
            @input="onUtmInput"
          />
        </label>
        <label class="omb-field">
          <span>{{ messages.utmTerm }}</span>
          <input
            v-model="utm.term"
            type="text"
            :placeholder="messages.utmTermPlaceholder"
            :data-testid="`${utmBase}-term`"
            @input="onUtmInput"
          />
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.utmContent }}</span>
        <input
          v-model="utm.content"
          type="text"
          :placeholder="messages.utmContentPlaceholder"
          :data-testid="`${utmBase}-content`"
          @input="onUtmInput"
        />
      </label>
    </template>
  </div>
</template>
