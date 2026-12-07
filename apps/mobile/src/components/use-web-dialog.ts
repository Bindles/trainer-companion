import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import type { ComponentRef } from 'react';

/**
 * Full-screen modal behaviour on the web: focus the dialog, keep Tab inside
 * it, close on Escape, and return focus to where it came from. Native screens
 * keep their own back handling; this is a no-op there.
 *
 * The label is the accessible name. `onDismiss` is optional: a modal with no
 * dismiss path (before it has a close control) simply traps focus.
 */
export function useWebDialog(options: { label: string; onDismiss?: () => void }) {
  const ref = useRef<ComponentRef<typeof View> | null>(null);
  const dismiss = useRef(options.onDismiss);
  dismiss.current = options.onDismiss;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node) return;
    const previous = document.activeElement as HTMLElement | null;
    node.focus?.();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismiss.current) {
        event.preventDefault();
        dismiss.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        node.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (active === first || !node.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !node.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    node.addEventListener('keydown', onKeyDown);
    return () => {
      node.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
  }, []);

  return {
    ref,
    props: {
      accessibilityViewIsModal: true,
      accessibilityLabel: options.label,
      ...(Platform.OS === 'web'
        ? { role: 'dialog', 'aria-modal': true, 'aria-label': options.label, tabIndex: -1 }
        : {}),
    },
  };
}
