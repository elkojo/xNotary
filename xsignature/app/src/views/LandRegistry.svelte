<!--
  "For the Czech land registry": the conditions the registry publishes for an electronic
  contract, each met, missing or not checkable here. Folded away, and asks the trusted lists only
  once opened. The rules are in land-registry.ts.
-->
<script lang="ts">
  import Info from '../../../../app/src/site/Info.svelte';
  import { DirectoryUnreachable, siteDirectory } from '../lib/document/certificate/read/directory';
  import { ONLY_YOU_CAN_CONFIRM, conditions, gather, type Condition, type Standing } from '../lib/document/verify/land-registry';
  import type { CheckedSignature } from '../lib/document/verify/verify';

  interface Props {
    results: readonly CheckedSignature[];
    /** Each result's heading on the screen, in the same order. */
    titles: readonly string[];
    /** What it found, for the report. Null while it is folded away or still looking. */
    lines?: readonly Condition[] | null;
  }
  let { results, titles, lines = $bindable(null) }: Props = $props();

  let open = $state(false);
  let failed = $state(false);
  let run = 0;

  const MARKS: Record<Standing, { label: string; tone: string }> = {
    met: { label: 'Met', tone: 'good' },
    missing: { label: 'Missing', tone: 'bad' },
    cannot: { label: 'Cannot be checked here', tone: 'waiting' },
  };

  async function look() {
    const mine = ++run;
    lines = null;
    failed = false;
    try {
      const found = conditions(await gather(results, titles, siteDirectory(import.meta.env.BASE_URL)));
      if (mine === run) lines = found;
    } catch (error) {
      if (!(error instanceof DirectoryUnreachable)) throw error;
      if (mine === run) failed = true;
    }
  }

  $effect(() => {
    void results;
    if (open) void look();
  });
</script>

<details class="explain" bind:open>
  <summary>For the Czech land registry</summary>
  <div>
    {#if failed}
      <p>
        <strong>Could not reach this site's copy of the trusted lists.</strong> So nothing was checked.
        <button class="button secondary small" type="button" onclick={() => void look()}>Try again</button>
      </p>
    {:else if !lines}
      <p>Checking…</p>
    {:else}
      <ul class="conditions">
        {#each lines as line (line.id)}
          <li>
            <span class="pill {MARKS[line.standing].tone}">{MARKS[line.standing].label}</span>
            <span>
              <strong>{line.title}</strong>
              {#each line.details as detail}<span class="condition-detail">{detail}</span>{/each}
            </span>
          </li>
        {/each}
      </ul>
      <p>
        <strong>This does not mean the land registry will accept it.</strong> Only you can confirm {ONLY_YOU_CAN_CONFIRM.join('; ')}.
        Whether a certificate had been revoked is under each signature below.<Info
          >The conditions are those of Decree 357/2013 Coll., §§ 64 and 65, and of the land registry's own
          guidance, read on 28 December 2026. The application for the entry is a separate document with its own
          signature. This is information, not legal advice.</Info
        >
      </p>
    {/if}
  </div>
</details>

<style>
  .conditions {
    display: grid;
    gap: 12px;
    margin: 0 0 14px;
    padding: 0;
    list-style: none;
  }

  .conditions li {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: baseline;
  }

  .conditions li > span:last-child {
    flex: 1 1 260px;
  }

  .condition-detail {
    display: block;
  }
</style>
