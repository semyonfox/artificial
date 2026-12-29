<script>
  import icons from '../../camp.svg?no-inline';

  let { name } = $props();
</script>

<svg class="camp-icon" width="24" height="24" aria-hidden="true">
  <use href={`${icons}#${name}`} />
</svg>
