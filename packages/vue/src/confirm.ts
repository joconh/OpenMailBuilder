import type { Design } from '@openmailbuilder/core';

export interface ConfirmActionRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
}

export type ConfirmActionHandler = (
  request: ConfirmActionRequest,
) => boolean | Promise<boolean>;

export function designHasWork(design: Design): boolean {
  return design.rows.length > 0 || design.mergeTags.length > 0;
}
