import { computed, inject, unref, type ComputedRef, type InjectionKey, type Ref } from 'vue';
import {
  EDITOR_MESSAGES_EN,
  socialNetworkLabel,
  type ButtonIconName,
  type ConditionOperator,
  type EditorMessages,
  type LinkType,
  type SocialNetwork,
} from '@openmailbuilder/core';

type EditorMessagesSource = EditorMessages | Ref<EditorMessages> | ComputedRef<EditorMessages>;

export const EDITOR_MESSAGES_KEY: InjectionKey<EditorMessagesSource> = Symbol('omb-editor-messages');

/** Access the active editor message catalog, falling back to English outside `<EmailEditor>`. */
export function useEditorMessages(): ComputedRef<EditorMessages> {
  const injected = inject(EDITOR_MESSAGES_KEY, null);
  return computed(() => unref(injected) ?? EDITOR_MESSAGES_EN);
}

/** Fill `{name}` placeholders in localized copy. */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

const LINK_TYPE_KEYS: Record<LinkType, keyof EditorMessages> = {
  web: 'linkTypeWeb',
  email: 'linkTypeEmail',
  tel: 'linkTypePhone',
  sms: 'linkTypeSms',
  file: 'linkTypeFile',
  special: 'linkTypeSpecial',
};

const BUTTON_ICON_KEYS: Record<ButtonIconName, keyof EditorMessages> = {
  'arrow-right': 'buttonIconArrowRight',
  'arrow-left': 'buttonIconArrowLeft',
  calendar: 'buttonIconCalendar',
  cart: 'buttonIconCart',
  check: 'buttonIconCheck',
  'chevron-right': 'buttonIconChevronRight',
  download: 'buttonIconDownload',
  email: 'buttonIconEmail',
  external: 'buttonIconExternal',
  heart: 'buttonIconHeart',
  link: 'buttonIconLink',
  lock: 'buttonIconLock',
  phone: 'buttonIconPhone',
  play: 'buttonIconPlay',
  search: 'buttonIconSearch',
  send: 'buttonIconSend',
  star: 'buttonIconStar',
  user: 'buttonIconUser',
};

const OPERATOR_KEYS: Record<ConditionOperator, keyof EditorMessages> = {
  equals: 'operatorEquals',
  notEquals: 'operatorNotEquals',
  contains: 'operatorContains',
  notContains: 'operatorNotContains',
  startsWith: 'operatorStartsWith',
  endsWith: 'operatorEndsWith',
  gt: 'operatorGt',
  lt: 'operatorLt',
  exists: 'operatorExists',
  notExists: 'operatorNotExists',
};

/** Localized display label for a link type option. */
export function localizedLinkTypeLabel(messages: EditorMessages, type: LinkType): string {
  return messages[LINK_TYPE_KEYS[type]];
}

/** Localized display label for a display-condition operator option. */
export function localizedConditionOperatorLabel(
  messages: EditorMessages,
  operator: ConditionOperator,
): string {
  return messages[OPERATOR_KEYS[operator]];
}

/** Localized display label for a built-in button icon option. */
export function localizedButtonIconLabel(messages: EditorMessages, name: ButtonIconName): string {
  return messages[BUTTON_ICON_KEYS[name]];
}

/** Localized display label for a social network option or rendered link. */
export function localizedSocialNetworkLabel(
  messages: EditorMessages,
  network: SocialNetwork,
): string {
  if (network === 'website') return messages.socialWebsite;
  if (network === 'email') return messages.socialEmail;
  return socialNetworkLabel(network);
}
