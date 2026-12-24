import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import BackgroundEditor from '../src/components/BackgroundEditor.vue';
import LinkEditor from '../src/components/LinkEditor.vue';

describe('link editor', () => {
  it.each([
    ['mailto:a@b.test', 'email'],
    ['tel:+15550100', 'tel'],
    ['sms:+15550100', 'sms'],
    ['#section', 'special'],
    ['{{unsubscribe_url}}', 'special'],
    ['https://a.test', 'web'],
  ])('recognises what kind of link %s is', async (value, type) => {
    const wrapper = mount(LinkEditor, { props: { modelValue: '', showType: true, showAction: false, typeTestId: 'kind' } });
    await wrapper.setProps({ modelValue: value });
    expect((wrapper.find('[data-testid="kind"]').element as HTMLSelectElement).value).toBe(type);
  });
});

describe('background gradient editor', () => {
  const gradient = {
    type: 'linear' as const,
    angle: 90,
    stops: [{ color: '#000000', position: 0 }, { color: '#ffffff', position: 100 }],
  };

  it('clears the angle and stop positions, and ignores non-numbers', async () => {
    const wrapper = mount(BackgroundEditor, { props: { backgroundGradient: gradient } });
    const numbers = wrapper.findAll('input[type="number"]');
    expect(numbers.length).toBeGreaterThan(2);
    for (const input of numbers) {
      for (const value of ['45', '', 'x']) {
        (input.element as HTMLInputElement).value = value;
        await input.trigger('input');
        await input.trigger('change');
      }
    }
    const changes = wrapper.emitted('update:backgroundGradient') as Array<[typeof gradient]>;
    expect(changes.some(([next]) => !('angle' in next))).toBe(true);
    expect(changes.some(([next]) => next.stops.some((stop) => stop.position == null))).toBe(true);
    for (const [next] of changes) expect(next.stops.length).toBeGreaterThanOrEqual(2);
  });

  it('adds and removes color stops within limits', async () => {
    const wrapper = mount(BackgroundEditor, { props: { backgroundGradient: gradient } });
    for (const button of wrapper.findAll('button')) await button.trigger('click');
    for (const [next] of (wrapper.emitted('update:backgroundGradient') ?? []) as Array<[typeof gradient | undefined]>) {
      if (next) expect(next.stops.length).toBeGreaterThanOrEqual(2);
    }
  });
});
