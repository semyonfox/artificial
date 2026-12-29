<script>
  import { gameStore } from '../stores/gameStore.js';
  import { scenes } from '../scenes.js';

  let props = $props();
  let drawing = $state('');
  let src = $derived(scenes[$gameStore.currentEra]);
  let built = $derived(
    [...$gameStore.upgradeViews.filter((upgrade) => upgrade.isUnlocked), ...$gameStore.workerViews.filter((worker) => worker.count > 0)]
      .map(({ id }) => id)
      .join(' '),
  );

  $effect(() => {
    const request = new AbortController();
    drawing = '';
    fetch(src, { signal: request.signal })
      .then((response) => (response.ok ? response.text() : ''))
      .then((text) => (drawing = text))
      .catch(() => {});
    return () => request.abort();
  });
</script>

<!-- an image can't see the page's classes, so what the player has built is written into the drawing -->
<img
  {...props}
  src={drawing ? `data:image/svg+xml,${encodeURIComponent(drawing.replace('<svg ', `<svg class="${built}" `))}` : undefined}
  width="900"
  height="354"
  alt=""
/>
