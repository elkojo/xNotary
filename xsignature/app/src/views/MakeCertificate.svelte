<!--
  "Make your own certificate": a key made on this device and saved as a password-protected file,
  for somebody who has none and whose recipient does not need one that was issued. Folded, and
  below the way to get an issued one, never above it.

  What it is worth is on screen before the button, not in a bubble.
-->
<script lang="ts">
  import Fresh from '../../../../app/src/site/Fresh.svelte';
  import Info from '../../../../app/src/site/Info.svelte';
  import { MIN_PASSWORD, makeSelfMade } from '../lib/document/certificate/make/self-made';
  import { downloadBlob, fileNameFor } from '../lib/signature/download';

  interface Props {
    /** Handed the saved file and its password, to open it like any other key file. */
    onmade: (fileName: string, bytes: Uint8Array, password: string) => void;
  }
  let { onmade }: Props = $props();

  let name = $state('');
  let password = $state('');
  let again = $state('');
  let making = $state(false);
  let error = $state('');

  const problem = $derived(
    !name.trim()
      ? 'Enter your name.'
      : password.length < MIN_PASSWORD
        ? `Choose a password of at least ${MIN_PASSWORD} characters.`
        : password !== again
          ? 'The two passwords differ.'
          : '',
  );

  async function make() {
    if (problem) return;
    making = true;
    error = '';
    try {
      const made = await makeSelfMade(name, password);
      const fileName = fileNameFor(name, 'p12').replace(/signature\.p12$/, 'self-made-certificate.p12');
      downloadBlob(new Blob([made.bytes], { type: 'application/x-pkcs12' }), fileName);
      onmade(fileName, made.bytes, password);
    } catch {
      error = 'The certificate could not be made in this browser.';
    } finally {
      making = false;
      password = '';
      again = '';
    }
  }
</script>

<details class="explain">
  <summary>Make your own certificate</summary>
  <div>
    <p>
      <strong>You make this yourself.</strong> A signature with it shows the file has not changed and which key
      signed it. Nobody checks your name. It is not a qualified certificate, so ask the recipient first.<Info
        >Useful for a private agreement where the other side knows the file came from you, or to try signing. The
        certificate itself says that nobody checked the identity, so every PDF reader shows that too. A
        recipient who needs to know who signed needs a certificate from an authority that checked.</Info
      >
    </p>
    <div class="field">
      <label for="self-made-name">Your name</label>
      <input id="self-made-name" class="input" type="text" autocomplete="off" maxlength="64" bind:value={name} />
    </div>
    <div class="field">
      <label for="self-made-password">Password for the file</label>
      <input id="self-made-password" class="input" type="password" autocomplete="new-password" bind:value={password} />
    </div>
    <div class="field">
      <label for="self-made-again">The same password again</label>
      <input id="self-made-again" class="input" type="password" autocomplete="new-password" bind:value={again} />
      <p class="field-note">
        {problem && (name || password || again) ? problem : 'Keep the file and the password: nobody can replace either, and this site keeps neither.'}
      </p>
    </div>
    <div class="action-group make">
      <button class="button secondary small" type="button" disabled={making || problem !== ''} onclick={() => void make()}>
        <Fresh text={making ? 'Making…' : 'Make it and save the file'} />
      </button>
    </div>
    {#if error}<div class="notice bad">{error}</div>{/if}
  </div>
</details>

<style>
  .make {
    margin-top: 12px;
  }
</style>
