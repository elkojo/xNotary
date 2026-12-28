<!--
  Keep what this check found: a PDF for people, JSON for programs. Both are made here, from what
  the screen shows and only once every lookup has answered, and neither is sent anywhere.
-->
<script lang="ts">
  import Info from '../../../../app/src/site/Info.svelte';
  import { markdownToPdf } from '../lib/document/convert/markdown-to-pdf';
  import { loadFace } from '../lib/document/fonts/faces';
  import { reportJson, reportMarkdown, type CheckReport } from '../lib/document/verify/report';
  import { downloadBlob, downloadText } from '../lib/signature/download';
  import { unsupportedCharacters } from '../lib/signature/type/coverage';

  interface Props {
    /** Null until everything on the screen has settled. */
    make: (() => Promise<CheckReport>) | null;
    fileName: string;
  }
  let { make, fileName }: Props = $props();

  let failed = $state(false);

  const stem = $derived(`${fileName.replace(/\.[a-z0-9]{2,6}$/i, '') || 'file'}-check`);

  async function savePdf() {
    failed = false;
    try {
      const report = await make!();
      const { font } = await loadFace('regular');
      const lettersMissing = unsupportedCharacters(font, reportMarkdown(report)).length > 0;
      const pdf = await markdownToPdf(reportMarkdown(report, { lettersMissing }), { title: `Check of ${report.file.name}` });
      downloadBlob(new Blob([pdf], { type: 'application/pdf' }), `${stem}.pdf`);
    } catch {
      failed = true;
    }
  }

  async function saveJson() {
    failed = false;
    try {
      downloadText(reportJson(await make!()), `${stem}.json`, 'application/json');
    } catch {
      failed = true;
    }
  }
</script>

<div class="flow-panel">
  <h2 class="panel-title">
    Save this report<Info
      >Made on this device from what is shown here: each signature, what was checked, what could not be, and which
      copy of a trusted list was used. The JSON version is for programs and AI assistants. Neither is signed, so
      anybody who doubts one should check the file itself.</Info
    >
  </h2>
  <p class="panel-copy">It contains personal data: the names in the certificates. It does not say that a signature is valid.</p>
  <div class="action-group">
    <button class="button secondary small" type="button" disabled={!make} onclick={() => void savePdf()}>Save as PDF</button>
    <button class="button secondary small" type="button" disabled={!make} onclick={() => void saveJson()}>Save as JSON</button>
  </div>
  {#if !make}<p class="field-note">Available once every check above has finished.</p>{/if}
  {#if failed}<div class="notice bad">The report could not be made. Try again.</div>{/if}
</div>
