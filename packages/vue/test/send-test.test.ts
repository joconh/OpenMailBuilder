import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { EmailEditor, createBrowserEditor } from '../src/index.js';
import type { TestEmailMessage } from '@openmailbuilder/core';

function setup(sendTestPort?: { send: (message: TestEmailMessage) => Promise<void> }) {
  let n = 0;
  const editor = createBrowserEditor({
    idGenerator: (prefix) => `${prefix}-${++n}`,
    sendTestPort,
  });
  const wrapper = mount(EmailEditor, {
    props: { editor, autosave: false, confirmAction: () => true },
    attachTo: document.body,
  });
  return { editor, wrapper };
}

describe('send test email UI', () => {
  it('hides the action when no send port is configured', () => {
    const { wrapper } = setup();
    expect(wrapper.find('[data-testid="send-test-btn"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('validates the recipient and sends through the configured port', async () => {
    const sent: TestEmailMessage[] = [];
    const send = vi.fn(async (message: TestEmailMessage) => {
      sent.push(message);
    });
    const { editor, wrapper } = setup({ send });
    await wrapper.find('[data-testid="palette-text"]').trigger('click');
    await wrapper.find('[data-testid="prop-content"]').setValue('<p>Hello {{first_name}}</p>');
    editor.setMergeTags(['first_name']);
    await wrapper.find('[data-testid="send-test-btn"]').trigger('click');
    expect(wrapper.find('[data-testid="modal"]').text()).toContain('Send test email');

    await wrapper.find('[data-testid="send-test-to"]').setValue('not-an-email');
    await wrapper.find('.omb-send-test-form').trigger('submit');
    await flushPromises();
    const error = wrapper.find('[data-testid="send-test-error"]');
    expect(error.exists()).toBe(true);
    expect(error.attributes('role')).toBe('alert');
    expect(error.text()).toContain('Enter a valid email address');
    expect(send).not.toHaveBeenCalled();

    await wrapper.find('[data-testid="send-test-to"]').setValue('ada@example.com');
    await wrapper.find('.omb-send-test-form').trigger('submit');
    await flushPromises();
    expect(send).toHaveBeenCalledTimes(1);
    expect(sent[0]).toMatchObject({ to: 'ada@example.com', subject: 'Untitled email' });
    expect(sent[0]!.html).toContain('Hello {{first_name}}');
    expect(sent[0]!.text).toContain('Hello {{first_name}}');
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="toast"]').text()).toContain('Test email sent to ada@example.com');
    wrapper.unmount();
  });

  it('keeps the modal open and reports port failures', async () => {
    const send = vi.fn(async () => {
      throw new Error('SMTP offline');
    });
    const { wrapper } = setup({ send });
    await wrapper.find('[data-testid="send-test-btn"]').trigger('click');
    await wrapper.find('[data-testid="send-test-to"]').setValue('ada@example.com');
    await wrapper.find('.omb-send-test-form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-testid="send-test-error"]').text()).toContain('SMTP offline');
    expect(wrapper.find('[data-testid="modal"]').exists()).toBe(true);
    wrapper.unmount();
  });
});
