<script>
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { gameStore } from './lib/stores/gameStore.js';
  import { GameManager } from '../js/GameManager.js';
  import { downloadText } from './lib/utils/download.js';
  import { telemetry } from './lib/utils/telemetry.js';
  import { scenes } from './lib/scenes.js';
  import PrivacySettings from './lib/components/PrivacySettings.svelte';

  import DesktopLayout from './lib/components/DesktopLayout.svelte';
  import PhoneLayout from './lib/components/PhoneLayout.svelte';
  import Modal from './lib/components/Modal.svelte';
  import SaveSettings from './lib/components/SaveSettings.svelte';
  import AchievementGrid from './lib/components/AchievementGrid.svelte';
  import PrestigePanel from './lib/components/PrestigePanel.svelte';
  import LogPanel from './lib/components/LogPanel.svelte';
  import NotificationToast from './lib/components/NotificationToast.svelte';
  import CivSpecializationPanel from './lib/components/CivSpecializationPanel.svelte';
  import TradeRoutePanel from './lib/components/TradeRoutePanel.svelte';
  import WonderPanel from './lib/components/WonderPanel.svelte';
  import ProductionPlanner from './lib/components/ProductionPlanner.svelte';

  const roomy = new MediaQuery('(width >= 48rem) and (height >= 36rem)');
  let loading = $state(true);
  let startupFailed = $state(false);
  let startupIssue = $state('');
  let recoveryError = $state('');
  let manager;
  let menu = $state(null);
  let achievementCategory = $state('all');
  let scene = $derived(scenes[$gameStore.currentEra]);
  const menuTitles = {
    civilization: 'Civilization',
    production: 'Production planner',
    prestige: 'Prestige',
    achievements: 'Achievements',
    log: 'Log',
    settings: 'Settings',
  };

  function downloadRejectedSave() {
    if (typeof manager?.rejectedSave === 'string') downloadText(manager.rejectedSave, 'artificial-recovery.json');
  }

  function startFresh() {
    if (!manager?.persistence.confirm('Discard the rejected local save and start fresh? Download a recovery copy first. This cannot be undone.')) return;
    try {
      manager.persistence.removeSave();
      manager.persistence.removeLastActive();
      retryStartup();
    } catch {
      recoveryError = 'Browser storage is unavailable. The rejected save has not been replaced.';
    }
  }

  function retryStartup() {
    window.location.reload();
  }

  function openMenu(id, category = 'all') {
    achievementCategory = category;
    menu = id;
  }

  onMount(() => {
    const gm = new GameManager();
    manager = gm;
    let destroyed = false;

    gm.initPromise
      .then(() => {
        if (destroyed) {
          gm.destroy();
          return;
        }

        gameStore.initialize(gm);
        void telemetry.send("count", "app_open", "game");
        loading = false;
      })
      .catch((error) => {
        if (destroyed) return;

        console.error('Game startup failed:', error);
        gm.destroy();
        void telemetry.send("error", gm.startupIssue === "save" ? "validation_failed" : gm.startupIssue === "storage" ? "storage_failed" : "unexpected_error", "game");
        startupIssue = gm.startupIssue || "unknown";
        startupFailed = true;
        loading = false;
      });

    if (import.meta.env.DEV) {
      window.game = gm;
    }

    return () => {
      destroyed = true;
      if (window.game === gm) {
        delete window.game;
      }
      gameStore.dispose(gm);
      gm.destroy();
    };
  });
</script>

{#if loading || startupFailed}
  <div class="flex items-center justify-center min-h-screen p-4">
    <div class="flex flex-col items-center gap-4">
      {#if startupFailed}
        <main class="card max-w-md p-6 text-center" role="alert" aria-labelledby="startup-error-title">
          <h1 id="startup-error-title" class="text-xl font-bold text-paper">{startupIssue === "save" ? "Your save needs recovery" : "Game could not start"}</h1>
          <p class="mt-2 text-ink-muted">{startupIssue === 'save' ? 'This save is unreadable or from a newer game version. It has been preserved; no fresh game or autosave has started.' : startupIssue === 'storage' ? 'Browser storage is unavailable. Allow local storage for this game, then try again.' : 'Reload the game to try again.'}</p>
          {#if startupIssue === 'save'}
            <div class="mt-4 flex flex-col gap-2">
              <button class="btn btn-secondary" onclick={downloadRejectedSave}>Download recovery copy</button>
              <button class="btn btn-danger" onclick={startFresh}>Discard save and start fresh</button>
            </div>
          {/if}
          <p role="status" class="mt-2 text-warning">{recoveryError}</p>
          <button type="button" class="btn btn-primary mt-5" onclick={retryStartup}>Try again</button>
        </main>
      {:else}
        <div class="w-12 h-12 border-4 border-accent/30 border-t-accent rounded-full animate-spin" aria-hidden="true"></div>
        <p class="text-ink-muted text-lg" role="status">Loading game...</p>
      {/if}
    </div>
  </div>
{:else}
  <div data-era={$gameStore.currentEra}>
    <div class={{ camp: scene }}>
      {#if roomy.current}
        <DesktopLayout onOpen={openMenu} />
      {:else}
        <PhoneLayout onOpen={openMenu} />
      {/if}
      <NotificationToast />
    </div>

    {#each Object.entries(menuTitles) as [id, title] (id)}
      <Modal {title} bind:open={() => menu === id, (value) => (menu = value ? id : null)}>
        {#if id === 'civilization'}
          <div class="space-y-6">
            <CivSpecializationPanel />
            <TradeRoutePanel />
            <WonderPanel />
          </div>
        {:else if id === 'prestige'}
          <PrestigePanel />
        {:else if id === 'achievements'}
          <AchievementGrid initialCategory={achievementCategory} />
        {:else if id === 'production'}
          <ProductionPlanner />
        {:else if id === 'log'}
          <LogPanel />
        {:else}
          <SaveSettings />
          <PrivacySettings />
        {/if}
      </Modal>
    {/each}
  </div>
{/if}
