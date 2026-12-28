<!--
  The ranked guide to qualified providers (src/site/providers.ts): one question, then the ones
  that accept that document, best first. The country chosen stays in this page.
-->
<script lang="ts">
  import { pick, site } from '../src/site/lang.svelte';
  import { COUNTRIES, GUIDE, OTHER_COUNTRY, SHOWN, WEIGHTS, guideChecked, rank, score, type Criterion, type Ranking } from '../src/site/providers';
  import { pageHref } from '../src/site/services';

  let country = $state('');
  const t = $derived(pick(GUIDE));
  const names = $derived(new Intl.DisplayNames([site.lang], { type: 'region' }));
  const countries = $derived(
    COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, site.lang)),
  );
  const found = $derived(country ? rank(country) : null);
  const criteria = Object.keys(WEIGHTS) as Criterion[];
</script>

{#snippet entries(items: Ranking['ranked'], start: number)}
  <ol class="provider-list" {start}>
    {#each items as { provider, documents } (provider.id)}
      {@const words = provider.words![site.lang]}
      <li>
        <a href={provider.url} target="_blank" rel="noopener noreferrer" translate="no">{provider.name}</a>
        <span class="provider-score">{score(provider)}/100</span>
        <dl>
          <div><dt>{t.facts.documents}</dt><dd>{t.documents[documents]}</dd></div>
          {#each ['identity', 'price', 'time', 'pdf', 'language'] as const as fact}
            <div><dt>{t.facts[fact]}</dt><dd>{words[fact] ?? t.unknown}</dd></div>
          {/each}
        </dl>
        {#if words.note}<p>{words.note}</p>{/if}
      </li>
    {/each}
  </ol>
{/snippet}

<div class="situation-examples provider-guide">
  <strong>{t.title}</strong>
  <div class="field">
    <label for="provider-country">{t.question}</label>
    <select id="provider-country" class="input" bind:value={country}>
      <option value="">{t.choose}</option>
      {#each countries as c (c.code)}
        <option value={c.code}>{c.name}</option>
      {/each}
      <option value={OTHER_COUNTRY}>{t.other}</option>
    </select>
  </div>

  {#if found}
    <div aria-live="polite">
      {#if found.ranked.length}
        {@render entries(found.ranked.slice(0, SHOWN), 1)}
      {:else}
        <p>{t.none}</p>
      {/if}
      {#if found.ranked.length > SHOWN}
        <details class="explain">
          <summary>{t.more} ({found.ranked.length - SHOWN})</summary>
          <div>{@render entries(found.ranked.slice(SHOWN), SHOWN + 1)}</div>
        </details>
      {/if}
      {#if found.ask.length}
        <details class="explain">
          <summary>{t.ask} ({found.ask.length})</summary>
          <div>
            <p>{t.askWhy}</p>
            <ul>
              {#each found.ask as provider (provider.id)}
                <li>
                  <a href={provider.url} target="_blank" rel="noopener noreferrer" translate="no">{provider.name}</a>: {provider.ask![site.lang]}
                </li>
              {/each}
            </ul>
          </div>
        </details>
      {/if}
    </div>
    <p class="provider-note">{t.note(guideChecked([...found.ranked.map((r) => r.provider), ...found.ask]))}</p>
  {/if}

  <details class="explain">
    <summary>{t.how}</summary>
    <div>
      <p>{t.howIntro}</p>
      <ul>
        {#each criteria as c}
          <li>{t.rubric[c]} ({WEIGHTS[c]})</li>
        {/each}
      </ul>
      <p>{t.howUnknown}</p>
    </div>
  </details>
  <p class="provider-own">{t.own.text} <a href={pageHref('xsignature', 'document')}>{t.own.link}</a></p>
</div>
