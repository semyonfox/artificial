<script>
  let { name } = $props();
</script>

<svg class="camp-icon" width="24" height="24" aria-hidden="true">
  <use href={`/camp.svg#${name}`} />
</svg>
