<script>
  import { iconSheet } from '../utils/iconSheet.js';

  const sheets = import.meta.glob('../../icons/*.svg', { query: '?no-inline', import: 'default', eager: true });

  let { name } = $props();
</script>

<svg class="camp-icon" width="24" height="24" aria-hidden="true">
  <use href={`${sheets[`../../icons/${iconSheet(name)}.svg`]}#${name}`} />
</svg>
