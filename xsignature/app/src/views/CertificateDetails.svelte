<!--
  What the signer's certificate says to identify them, and a way to save its public part. The
  same on Check a signed file and beside a key file on Sign a PDF.

  The number is personal data, so it is hidden until asked for: a check is often done with
  somebody else looking at the screen.
-->
<script lang="ts">
  import type { Certificate } from 'pkijs';

  import Fresh from '../../../../app/src/site/Fresh.svelte';
  import Info from '../../../../app/src/site/Info.svelte';
  import { identifiersOf, masked, publicPem, type IdentifierKind } from '../lib/document/verify/identifiers';
  import { downloadText, fileNameFor } from '../lib/signature/download';

  interface Props {
    certificate: Certificate;
    /** The holder's name, for the file name. */
    name: string | null;
  }
  let { certificate, name }: Props = $props();

  const LABELS: Record<IdentifierKind, string> = {
    mpsv: 'Czech identifier IK MPSV',
    'identity-card': 'Identity card number',
    passport: 'Passport number',
    personal: 'Personal number',
    tax: 'Tax number',
    other: "The issuer's own number",
  };

  const identifiers = $derived(identifiersOf(certificate));
  const czechDocument = $derived(identifiers.some((one) => one.country === 'CZ' && (one.kind === 'identity-card' || one.kind === 'passport')));
  /** Shown for one certificate only: choosing another one hides again. */
  let shownFor = $state.raw<Certificate | null>(null);
  const shown = $derived(shownFor === certificate);

  function save() {
    downloadText(publicPem(certificate), fileNameFor(name ?? '', 'pem').replace(/signature\.pem$/, 'certificate.pem'), 'application/x-pem-file');
  }
</script>

<div class="facts">
  {#each identifiers as identifier}
    <div>
      <span>{LABELS[identifier.kind]}{identifier.country && identifier.kind !== 'mpsv' ? ` (${identifier.country})` : ''}</span>
      <strong translate="no">{shown ? identifier.stated : masked(identifier)}</strong>
    </div>
  {:else}
    <div><span>Identifying number</span><strong>None in this certificate</strong></div>
  {/each}
</div>
{#if czechDocument}
  <p class="field-note">
    A Czech authority can match this number to the signer, until that document is replaced.<Info
      >Czech law lets a recognised electronic signature replace an officially verified one if the authority can
      confirm in the population register whose certificate it is. A Czech identity document's number in the
      certificate can do that without registering the certificate first. Once the document is replaced the
      number no longer matches, so registering the certificate in Portál občana is the lasting way. This
      page does not check the register.</Info
    >
  </p>
{/if}
<div class="action-group actions">
  {#if identifiers.length > 0}
    <button class="button secondary small" type="button" onclick={() => (shownFor = shown ? null : certificate)}>
      <Fresh text={shown ? 'Hide the number' : 'Show the number'} />
    </button>
  {/if}
  <button class="button secondary small" type="button" onclick={save}>Save public certificate</button>
  <Info label="About the public certificate"
    >A .pem file with the certificate only, never a private key: nobody can sign with it. An authority may ask for
    it, and Portál občana takes it to register your own certificate. It does contain the holder's name and
    any number shown here.</Info
  >
</div>

<style>
  .actions {
    margin-top: 10px;
  }
</style>
