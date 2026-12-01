import { createComputed, createSignal, onCleanup, type Accessor } from 'solid-js';

// Keep editing state immediate; only publish the latest snapshot after a pause.
export function debounced<T>(source: Accessor<T>, delay = 250) {
  const [value, setValue] = createSignal(source());
  createComputed(() => {
    const next = source();
    const timer = setTimeout(() => setValue(() => next), delay);
    onCleanup(() => clearTimeout(timer));
  });
  return value;
}
