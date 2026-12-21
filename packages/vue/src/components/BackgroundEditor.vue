<script setup lang="ts">
import { computed } from 'vue';
import {
  BACKGROUND_GRADIENT_TYPES,
  BACKGROUND_IMAGE_POSITIONS,
  BACKGROUND_IMAGE_REPEATS,
  BACKGROUND_IMAGE_SIZES,
  MAX_BACKGROUND_GRADIENT_STOPS,
  MIN_BACKGROUND_GRADIENT_STOPS,
  type BackgroundGradient,
  type BackgroundGradientStop,
  type BackgroundGradientType,
  type BackgroundImage,
  type BackgroundImagePosition,
  type BackgroundImageRepeat,
  type BackgroundImageSize,
} from '@openmailbuilder/core';
import { previewBackgroundStyle } from '../background.js';
import { formatMessage, useEditorMessages } from '../messages.js';
import AppIcon from './AppIcon.vue';
import ColorField from './ColorField.vue';

const props = withDefaults(
  defineProps<{
    backgroundImage?: BackgroundImage;
    backgroundGradient?: BackgroundGradient;
    color?: string;
    testIdPrefix?: string;
    canChooseImage?: boolean;
  }>(),
  {
    backgroundImage: undefined,
    backgroundGradient: undefined,
    color: undefined,
    testIdPrefix: 'background',
    canChooseImage: false,
  },
);

const emit = defineEmits<{
  (e: 'update:backgroundImage', value: BackgroundImage | undefined): void;
  (e: 'update:backgroundGradient', value: BackgroundGradient | undefined): void;
  (e: 'choose-image'): void;
}>();

const messages = useEditorMessages();
const image = computed(() => props.backgroundImage);
const gradient = computed(() => props.backgroundGradient);

const previewStyle = computed(() =>
  previewBackgroundStyle(props.color, {
    backgroundImage: props.backgroundImage,
    backgroundGradient: props.backgroundGradient,
  }),
);
const hasPreview = computed(
  () =>
    !!(
      props.backgroundImage?.url.trim() ||
      (props.backgroundGradient && props.backgroundGradient.stops.length > 0)
    ),
);

const sizeLabels: Record<BackgroundImageSize, keyof typeof messages.value> = {
  cover: 'sizeCover',
  contain: 'sizeContain',
  auto: 'auto',
};
const repeatLabels: Record<BackgroundImageRepeat, keyof typeof messages.value> = {
  'no-repeat': 'repeatNoRepeat',
  repeat: 'repeatRepeat',
  'repeat-x': 'repeatRepeatX',
  'repeat-y': 'repeatRepeatY',
};
const positionLabels: Record<BackgroundImagePosition, keyof typeof messages.value> = {
  center: 'center',
  top: 'top',
  bottom: 'bottom',
  left: 'left',
  right: 'right',
  'top left': 'positionTopLeft',
  'top right': 'positionTopRight',
  'bottom left': 'positionBottomLeft',
  'bottom right': 'positionBottomRight',
};
const gradientTypeLabels: Record<BackgroundGradientType, keyof typeof messages.value> = {
  linear: 'gradientLinear',
  radial: 'gradientRadial',
};

function setImage(next: BackgroundImage | undefined) {
  emit('update:backgroundImage', next);
}

function setGradient(next: BackgroundGradient | undefined) {
  emit('update:backgroundGradient', next);
}

function onImageUrlInput(event: Event) {
  const url = (event.target as HTMLInputElement).value;
  if (!url.trim()) {
    setImage(undefined);
    return;
  }
  setImage({ ...(props.backgroundImage ?? {}), url });
}

function updateImage(patch: Partial<BackgroundImage>) {
  const current = props.backgroundImage;
  if (!current) return;
  setImage({ ...current, ...patch });
}

function removeImage() {
  setImage(undefined);
}

function chooseImage() {
  emit('choose-image');
}

function addGradient() {
  setGradient({
    type: 'linear',
    angle: 180,
    stops: [{ color: '#0f766e' }, { color: '#1e293b' }],
  });
}

function removeGradient() {
  setGradient(undefined);
}

function updateGradient(patch: Partial<BackgroundGradient>) {
  const current = props.backgroundGradient;
  if (!current) return;
  setGradient({ ...current, ...patch });
}

function updateGradientType(event: Event) {
  updateGradient({ type: (event.target as HTMLSelectElement).value as BackgroundGradientType });
}

function updateGradientAngle(event: Event) {
  const raw = (event.target as HTMLInputElement).value.trim();
  if (!raw) {
    const next = { ...props.backgroundGradient! };
    delete next.angle;
    setGradient(next);
    return;
  }
  const value = Number(raw);
  if (Number.isFinite(value)) updateGradient({ angle: value });
}

function updateStop(index: number, patch: Omit<Partial<BackgroundGradientStop>, 'position'> & {
  position?: number | null;
}) {
  const current = props.backgroundGradient;
  if (!current) return;
  const stops = current.stops.map((stop, stopIndex) => {
    if (stopIndex !== index) return stop;
    const next = { ...stop, ...patch };
    if (patch.position === null) delete next.position;
    else if (patch.position !== undefined) next.position = patch.position;
    return next as BackgroundGradientStop;
  });
  updateGradient({ stops });
}

function updateStopColor(index: number, color: string) {
  updateStop(index, { color });
}

function updateStopPosition(index: number, event: Event) {
  const current = props.backgroundGradient?.stops[index];
  if (!current) return;
  const raw = (event.target as HTMLInputElement).value.trim();
  if (!raw) {
    updateStop(index, { position: null });
    return;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) return;
  updateStop(index, { position: Math.max(0, Math.min(100, value)) });
}

function addStop() {
  const current = props.backgroundGradient;
  if (!current || current.stops.length >= MAX_BACKGROUND_GRADIENT_STOPS) return;
  const stops = [...current.stops, { color: '#ffffff' }];
  updateGradient({ stops });
}

function removeStop(index: number) {
  const current = props.backgroundGradient;
  if (!current || current.stops.length <= MIN_BACKGROUND_GRADIENT_STOPS) return;
  updateGradient({ stops: current.stops.filter((_, stopIndex) => stopIndex !== index) });
}

</script>

<template>
  <div class="omb-bg-editor" :data-testid="`${testIdPrefix}-bg-editor`">
    <div class="omb-field">
      <span>{{ messages.backgroundImage }}</span>
      <div class="omb-bg-url-row">
        <input
          type="text"
          :value="image?.url ?? ''"
          :placeholder="messages.backgroundImageUrlPlaceholder"
          :aria-label="messages.backgroundImageUrl"
          :data-testid="`${testIdPrefix}-image-url`"
          @input="onImageUrlInput"
        />
        <button
          v-if="image?.url"
          type="button"
          class="omb-icon-btn omb-danger"
          :title="messages.removeBackgroundImage"
          :aria-label="messages.removeBackgroundImage"
          :data-testid="`${testIdPrefix}-image-remove`"
          @click="removeImage"
        >
          <AppIcon name="trash" :size="14" />
        </button>
      </div>
      <button
        v-if="canChooseImage"
        type="button"
        class="omb-btn omb-btn-small omb-bg-library-btn"
        :data-testid="`${testIdPrefix}-image-library`"
        @click="chooseImage"
      >
        <AppIcon name="image" :size="14" />
        {{ messages.chooseImage }}
      </button>
    </div>

    <template v-if="image">
      <div class="omb-field-grid">
        <label class="omb-field">
          <span>{{ messages.backgroundImageSize }}</span>
          <select
            :value="image.size ?? 'cover'"
            :aria-label="messages.backgroundImageSize"
            :data-testid="`${testIdPrefix}-image-size`"
            @change="updateImage({ size: ($event.target as HTMLSelectElement).value as BackgroundImageSize })"
          >
            <option v-for="size in BACKGROUND_IMAGE_SIZES" :key="size" :value="size">
              {{ messages[sizeLabels[size]] }}
            </option>
          </select>
        </label>
        <label class="omb-field">
          <span>{{ messages.backgroundImageRepeat }}</span>
          <select
            :value="image.repeat ?? 'no-repeat'"
            :aria-label="messages.backgroundImageRepeat"
            :data-testid="`${testIdPrefix}-image-repeat`"
            @change="updateImage({ repeat: ($event.target as HTMLSelectElement).value as BackgroundImageRepeat })"
          >
            <option v-for="repeat in BACKGROUND_IMAGE_REPEATS" :key="repeat" :value="repeat">
              {{ messages[repeatLabels[repeat]] }}
            </option>
          </select>
        </label>
      </div>
      <label class="omb-field">
        <span>{{ messages.backgroundImagePosition }}</span>
        <select
          :value="image.position ?? 'center'"
          :aria-label="messages.backgroundImagePosition"
          :data-testid="`${testIdPrefix}-image-position`"
          @change="updateImage({ position: ($event.target as HTMLSelectElement).value as BackgroundImagePosition })"
        >
          <option v-for="position in BACKGROUND_IMAGE_POSITIONS" :key="position" :value="position">
            {{ messages[positionLabels[position]] }}
          </option>
        </select>
      </label>
    </template>

    <div class="omb-field">
      <span>{{ messages.backgroundGradient }}</span>
      <button
        v-if="!gradient"
        type="button"
        class="omb-btn omb-btn-small omb-bg-add-gradient"
        :data-testid="`${testIdPrefix}-gradient-add`"
        @click="addGradient"
      >
        <AppIcon name="plus" :size="14" /> {{ messages.addBackgroundGradient }}
      </button>
      <template v-else>
        <div class="omb-field-grid">
          <label class="omb-field">
            <span>{{ messages.gradientType }}</span>
            <select
              :value="gradient.type"
              :aria-label="messages.gradientType"
              :data-testid="`${testIdPrefix}-gradient-type`"
              @change="updateGradientType"
            >
              <option v-for="type in BACKGROUND_GRADIENT_TYPES" :key="type" :value="type">
                {{ messages[gradientTypeLabels[type]] }}
              </option>
            </select>
          </label>
          <label v-if="gradient.type === 'linear'" class="omb-field">
            <span>{{ messages.gradientAngle }}</span>
            <input
              type="number"
              min="0"
              max="360"
              step="1"
              :value="gradient.angle ?? 180"
              :aria-label="messages.gradientAngle"
              :data-testid="`${testIdPrefix}-gradient-angle`"
              @input="updateGradientAngle"
            />
          </label>
        </div>
        <div class="omb-gradient-stops">
          <div
            v-for="(stop, index) in gradient.stops"
            :key="index"
            class="omb-gradient-stop-row"
            :data-testid="`${testIdPrefix}-gradient-stop-${index}`"
          >
            <ColorField
              :model-value="stop.color"
              :label="formatMessage(messages.gradientStopColor, { index: index + 1 })"
              :test-id="`${testIdPrefix}-gradient-stop-${index}-color`"
              @update:model-value="updateStopColor(index, $event)"
            />
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              :value="stop.position ?? ''"
              :placeholder="messages.auto"
              :aria-label="formatMessage(messages.gradientStopPosition, { index: index + 1 })"
              :data-testid="`${testIdPrefix}-gradient-stop-${index}-position`"
              @input="updateStopPosition(index, $event)"
            />
            <button
              v-if="gradient.stops.length > MIN_BACKGROUND_GRADIENT_STOPS"
              type="button"
              class="omb-icon-btn omb-danger"
              :title="formatMessage(messages.removeGradientStop, { index: index + 1 })"
              :aria-label="formatMessage(messages.removeGradientStop, { index: index + 1 })"
              :data-testid="`${testIdPrefix}-gradient-stop-remove-${index}`"
              @click="removeStop(index)"
            >
              <AppIcon name="close" :size="13" />
            </button>
          </div>
          <button
            v-if="gradient.stops.length < MAX_BACKGROUND_GRADIENT_STOPS"
            type="button"
            class="omb-btn omb-btn-small omb-bg-add-stop"
            :data-testid="`${testIdPrefix}-gradient-stop-add`"
            @click="addStop"
          >
            <AppIcon name="plus" :size="14" /> {{ messages.addGradientStop }}
          </button>
        </div>
        <button
          type="button"
          class="omb-btn omb-btn-small omb-bg-remove-gradient"
          :data-testid="`${testIdPrefix}-gradient-remove`"
          @click="removeGradient"
        >
          {{ messages.removeBackgroundGradient }}
        </button>
      </template>
    </div>

    <div
      v-if="hasPreview"
      class="omb-bg-preview"
      :style="previewStyle"
      :data-testid="`${testIdPrefix}-preview`"
      aria-hidden="true"
    />
  </div>
</template>
