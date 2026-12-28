<script lang="ts">
  /**
   * Signing a document: take a file in, put a signature on it, give a PDF back.
   *
   * The screen holds no geometry. Where the signature lands is a rectangle in
   * fractions of the displayed page, and turning that into marks on the page is
   * `lib/document/place` and `lib/document/stamp` — including the awkward part,
   * which is that a page may be stored rotated and cropped and the reader is
   * dragging a box on neither of those.
   *
   * The preview is drawn by PDF.js and the file is written by the PDF writer,
   * and the two never meet: nothing rasterized for the screen goes into the
   * saved document. What is saved is the original bytes with a path drawn on
   * top, so the text in the document stays text.
   */
  import Info from '../../../../app/src/site/Info.svelte';
  import SignatureLevel from '../../../../app/src/site/SignatureLevel.svelte';
  import SupportLink from '../../../../app/src/site/SupportLink.svelte';
  import type { Certificate } from 'pkijs';
  import FindIssuers from './FindIssuers.svelte';
  import { holdRefresh } from '../../../../app/src/site/update-check';
  import { formatBytes } from '../../../../app/src/site/size';
  import { openPdf, UnreadablePdf, type OpenPdf } from '../lib/document/pdf/inspect';
  import { renderPage } from '../lib/document/pdf/render';
  import { fitInside, displayedSize } from '../lib/document/place/placement';
  import { applyStamp } from '../lib/document/stamp/stamp';
  import { accept, HEAD_BYTES, type Accepted } from '../lib/document/accept';
  import { markdownToPdf } from '../lib/document/convert/markdown-to-pdf';
  import { textToPdf } from '../lib/document/convert/text-to-pdf';
  import Fresh from '../../../../app/src/site/Fresh.svelte';
  import {
    AUTHORITIES,
    AUTOMATIC,
    authorityById,
    automaticOrder,
    checkAuthorityUrl,
    CUSTOM,
    DEFAULT_CHOICE,
    STANDINGS,
    summary,
  } from '../lib/document/timestamp/authorities';
  import { applyDocTimeStamp, type Outgoing } from '../lib/document/timestamp/apply';
  import type { Candidate, Passed } from '../lib/document/timestamp/in-turn';
  import type { Timestamp } from '../lib/document/timestamp/response';
  import { applyImageStamp } from '../lib/document/stamp/stamp';
  import {
    looksLikeJpeg,
    looksLikePng,
    readSignatureImage,
    readSignatureSvg,
    UnreadableSignature,
    type Signature,
  } from '../lib/document/signature/read';
  import {
    describeDpi,
    pixelsNeededFor,
    resolutionFor,
  } from '../lib/document/signature/resolution';
  import { clipboardCanBeRead, readSignatureFromClipboard } from '../lib/signature/clipboard';
  import { downloadBlob } from '../lib/signature/download';
  import CertificateDetails from './CertificateDetails.svelte';
  import MakeCertificate from './MakeCertificate.svelte';
  import { toPathData } from '../lib/signature/path';
  import { PDFDocument } from '@cantoo/pdf-lib';
  import { checkLinks, isSelfSigned, orderChain, readCertificates, type ChainLink } from '../lib/document/certificate/read/chain';
  import { checkSignatures, type CheckedSignature } from '../lib/document/verify/verify';
  import { claimsOf } from '../lib/document/verify/claims';
  import {
    detectKeyFile,
    readKeyFile,
    UnreadableKeyFile,
    validityAt,
    type DetectedKeyFile,
    type Identity,
  } from '../lib/document/certificate/read/read';
  import {
    applyCertificateSignature,
    fromAuthorities,
    SignatureTooLarge,
    type SignedPdf,
    type TimestampSource,
  } from '../lib/document/certificate/sign/apply';
  import { buildAppearance, fitBlock } from '../lib/document/certificate/appearance/block';
  import { loadAppearanceFont } from '../lib/document/certificate/appearance/font';
  import { blockHeightFor, detailLines } from '../lib/document/certificate/appearance/layout';
  import { viewRectFromUserSpace, widgetRect } from '../lib/document/place/placement';
  import { occupantsOn, overlapping, type Occupant } from '../lib/document/pdf/annotations';
  import { unsupportedCharacters } from '../lib/signature/type/coverage';
  import type { Font } from 'opentype.js';
  import { untrack } from 'svelte';
  import { collect, handoff } from '../handoff.svelte';

  /**
   * False while another screen is showing. The screen is hidden rather than
   * unmounted then, so that what is open here survives a trip to make a
   * signature — see App.svelte.
   */
  let { active = true }: { active?: boolean } = $props();

  /** How wide the page preview is drawn, in CSS pixels. */
  const PREVIEW_WIDTH = 520;

  // ---- step 1: the document -------------------------------------------------

  let fileName = $state('');
  let verdict = $state<Accepted | null>(null);
  let bytes = $state<Uint8Array<ArrayBuffer> | null>(null);
  let opened = $state<OpenPdf | null>(null);
  let openError = $state('');
  /** True when what is being stamped was made here rather than dropped in. */
  let converted = $state(false);
  /** Size of the file as dropped, which is the one the reader recognises. */
  let sourceSize = $state(0);
  let over = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);

  async function take(file: File | undefined) {
    if (!file) return;
    reset();
    fileName = file.name;

    const all = new Uint8Array(await file.arrayBuffer());
    sourceSize = all.length;
    verdict = accept(file.name, all.subarray(0, HEAD_BYTES));

    if (verdict.route === 'text') {
      // Laid out here rather than fetched for: plain text has no structure to
      // preserve, so this costs nothing and happens immediately.
      try {
        const source = new TextDecoder().decode(all);
        const isMarkdown = /\.(md|markdown)$/i.test(file.name);
        bytes = isMarkdown
          ? await markdownToPdf(source, { title: file.name })
          : await textToPdf(source, { title: file.name });
        converted = true;
      } catch {
        openError = 'This file could not be laid out as a PDF.';
        return;
      }
    } else if (verdict.route === 'stamp') {
      bytes = all;
    } else {
      return;
    }

    try {
      opened = await openPdf(bytes!);
      page = 0;
      // Located by `openPdf`, judged here: whether they still hold decides what
      // the reader is told, and it is the one thing worth knowing before adding
      // a name to a document somebody else has already signed.
      // Asked of every file: one another program saved again hides its signatures from `openPdf`.
      existing = await checkSignatures(bytes!);
    } catch (cause) {
      openError =
        cause instanceof UnreadablePdf
          ? cause.message
          : 'This document could not be opened, and the reason was not one the app recognises.';
    }
  }

  function reset() {
    existing = [];
    verdict = null;
    converted = false;
    bytes = null;
    opened = null;
    openError = '';
    preview = null;
    saved = false;
  }

  function startOver() {
    reset();
    fileName = '';
    if (fileInput) fileInput.value = '';
  }

  /**
   * Signatures the document already carried, checked.
   *
   * A document that is already signed can still be signed again — that is what
   * counter-signing is, and it is how a contract gets a second party's name on
   * it. What it cannot survive is being *rewritten*, which is what putting ink
   * on the page would do: the writer reassembles the file, and the earlier
   * signature dictionaries do not survive that. So when there is something
   * here, the only thing offered is an appended signature.
   */
  let existing = $state<CheckedSignature[]>([]);

  /** True when this document already carries a signature or a timestamp. */
  let alreadySigned = $derived(existing.length > 0);

  /** A first signer may forbid any later change. Then there is nothing to do. */
  let sealed = $derived(existing.some((e) => e.permits === 1));

  /** Counter-signing a document that has already been tampered with. */
  let brokenBefore = $derived(existing.filter((e) => e.verdict === 'altered' || e.verdict === 'broken'));

  // ---- step 2: the signature ------------------------------------------------

  /**
   * The signature is made on the other screen and brought here.
   *
   * There was a second, cut-down signature builder on this screen once, which
   * could type a name and nothing else. Taking it out removed the duplication
   * and gained drawn signatures at the same time: whatever the signature screen
   * can make — typed, drawn, any face, any ink — can be pasted here, because
   * what travels is the finished file rather than the controls that made it.
   */
  let signature = $state<Signature | null>(null);
  let signatureName = $state('');
  let signatureError = $state('');
  let signatureInput = $state<HTMLInputElement | null>(null);
  let signatureOver = $state(false);

  /** The ink's own box, whichever flavour arrived. */
  let box = $derived(
    signature
      ? { width: signature.width, height: signature.height }
      : null,
  );

  let pathData = $derived(
    signature?.kind === 'vector' ? toPathData(signature.commands) : '',
  );

  /** Take a signature from a file, a drop or a paste. */
  async function takeSignature(file: File | Blob, name = ''): Promise<void> {
    signatureError = '';
    const bytes = new Uint8Array(await file.arrayBuffer());

    try {
      if (looksLikePng(bytes)) {
        signature = readSignatureImage(bytes, 'image/png');
      } else if (looksLikeJpeg(bytes)) {
        signature = readSignatureImage(bytes, 'image/jpeg');
      } else {
        signature = readSignatureSvg(new TextDecoder().decode(bytes));
      }
      signatureName = name || (file instanceof File ? file.name : 'pasted signature');
    } catch (cause) {
      signature = null;
      signatureName = '';
      signatureError =
        cause instanceof UnreadableSignature
          ? cause.message
          : 'That could not be read as a signature. A PNG or an SVG from the signature screen will work.';
    }
  }

  // ---- across screens -------------------------------------------------------

  /** Tell the signature screen there is a document to send a signature to. */
  $effect(() => {
    handoff.waiting = opened ? fileName : null;
  });

  /** And take one when it arrives, the same way a dropped SVG is taken. */
  let signaturePanel = $state<HTMLElement | null>(null);
  $effect(() => {
    if (!active || !handoff.delivery) return;
    const delivery = collect();
    if (!delivery) return;
    untrack(() => {
      void takeSignature(new Blob([delivery.svg], { type: 'image/svg+xml' }), delivery.name).then(
        () => signaturePanel?.scrollIntoView({ block: 'start' }),
      );
    });
  });

  /**
   * The key goes when the screen is left. Everything else here waits for the
   * reader to come back; key material is held no longer than it is needed,
   * and someone off making a signature does not need it.
   */
  $effect(() => {
    if (!active) untrack(forgetKey);
  });

  /**
   * Take whatever the clipboard is offering.
   *
   * An image flavour is preferred when there is one, because a paste carrying
   * both is usually a picture with a filename attached as text. Failing that,
   * text is tried as SVG markup — which is how a signature copied from the
   * other screen arrives, since browsers disagree about carrying SVG as an
   * image.
   */
  async function onPaste(event: ClipboardEvent): Promise<void> {
    const items = [...(event.clipboardData?.items ?? [])];

    const image = items.find((item) => item.type === 'image/png' || item.type === 'image/jpeg');
    if (image) {
      const file = image.getAsFile();
      if (file) {
        event.preventDefault();
        await takeSignature(file, 'pasted image');
        return;
      }
    }

    const text = event.clipboardData?.getData('text/plain')?.trim();
    if (text?.startsWith('<svg') || text?.startsWith('<?xml')) {
      event.preventDefault();
      await takeSignature(new Blob([text]), 'pasted SVG');
    }
  }

  /**
   * The same, from a tap: a phone has no Ctrl+V, so its paste event never comes.
   * Offered wherever the browser can read the clipboard. The keyboard hint goes
   * only where touch is the main pointer — asking for a fine one instead would
   * hide it wherever the browser cannot say what the pointer is.
   */
  const canPaste = clipboardCanBeRead();
  const hasKeyboard = !(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

  async function pasteSignature(): Promise<void> {
    signatureError = '';
    const result = await readSignatureFromClipboard();
    if (result.ok) await takeSignature(result.blob, result.name);
    else signatureError = result.reason;
  }

  /**
   * A URL for showing the picture, made once per file and given back when it is
   * replaced. Without the revoke every pasted signature leaks its bytes for as
   * long as the page is open.
   */
  let rasterUrl = $state('');
  $effect(() => {
    if (signature?.kind !== 'raster') {
      rasterUrl = '';
      return;
    }
    const url = URL.createObjectURL(new Blob([signature.bytes], { type: signature.type }));
    rasterUrl = url;
    return () => URL.revokeObjectURL(url);
  });

  function clearSignature() {
    signature = null;
    signatureName = '';
    signatureError = '';
    if (signatureInput) signatureInput.value = '';
  }

  // ---- step 3: placing it ---------------------------------------------------

  let page = $state(0);
  let preview = $state<HTMLCanvasElement | null>(null);
  let previewHost = $state<HTMLElement | null>(null);
  let rendering = $state(false);

  /** Top-left corner of the signature, in fractions of the displayed page. */
  let at = $state({ x: 0.55, y: 0.78 });
  /** How much of the page's width the signature spans. */
  let span = $state(0.32);

  let geometry = $derived(opened?.pages[page] ?? null);

  /**
   * The signature's box in fractions of the page.
   *
   * The height follows from the width and the ink's own proportions, so the
   * rectangle handed to the stamp is exactly the one drawn here — no fitting
   * happens twice, and the preview cannot drift from the result.
   */
  let rect = $derived.by(() => {
    if (!box || !geometry) return null;
    const view = displayedSize(geometry);
    const width = span * view.width;

    // What is being placed is either the ink or the whole block, and they are
    // different shapes. The block's height is derived rather than dragged, so
    // that what the preview draws is the size the page gets.
    const height = placingBlock
      ? blockHeightFor({
          width,
          signature: box,
          lines: blockLines.length,
          hasLogo: logoSize !== null,
        })
      : (box.height / box.width) * width;

    return { x: at.x, y: at.y, width: span, height: height / view.height };
  });

  /**
   * What is already on this page, and where.
   *
   * A signature added beside an earlier one must not land *on* it: validators
   * report overlapping annotations as a way of hiding what an earlier signature
   * covered, and DSS says so out loud beside an otherwise valid signature. The
   * earlier block does get drawn into the preview — it is an annotation with an
   * appearance, so PDF.js paints it like any other ink — but nothing marks it
   * as a thing that must not be covered, which is the whole of why it gets
   * covered.
   */
  let occupied = $derived.by(() => {
    if (!opened) return [];
    return occupantsOn(opened.doc, page);
  });

  /** Where each of those sits on the preview, in the pixels it is shown at. */
  let occupiedOnScreen = $derived.by(() => {
    if (!geometry || !shown) return [];
    return occupied.map((occupant) => {
      const view = viewRectFromUserSpace(geometry!, occupant.rect);
      return {
        occupant,
        x: view.x * shown!.width,
        y: view.y * shown!.height,
        width: view.width * shown!.width,
        height: view.height * shown!.height,
      };
    });
  });

  /**
   * The ones the signature would land on, if it went where it is now.
   *
   * Only for a visible certificate signature: that is the only thing this app
   * writes as an annotation. Ink drawn on the page is page content and overlaps
   * nothing, and an invisible signature has no rectangle to overlap with.
   */
  let collisions = $derived.by(() => {
    if (!placingBlock || !rect || !geometry) return [];
    return overlapping(widgetRect(geometry, rect), occupied);
  });

  /** What to call an occupant in a sentence. */
  function nameOf(occupant: Occupant): string {
    if (occupant.kind === 'signature') {
      return occupant.label ? `the signature by ${occupant.label}` : 'a signature already here';
    }
    if (occupant.kind === 'empty-signature') {
      return occupant.label ? `the signature field "${occupant.label}"` : 'an empty signature field';
    }
    if (occupant.kind === 'field') {
      return occupant.label ? `the form field "${occupant.label}"` : 'a form field';
    }
    return occupant.label ? `a ${occupant.label.toLowerCase()} annotation` : 'an annotation';
  }

  // Keep the signature on the sheet when it is resized near an edge.
  $effect(() => {
    if (!rect) return;
    const x = Math.min(at.x, 1 - rect.width);
    const y = Math.min(at.y, 1 - rect.height);
    if (x !== at.x || y !== at.y) at = { x: Math.max(0, x), y: Math.max(0, y) };
  });

  $effect(() => {
    const source = bytes;
    const which = page;
    if (!source || !opened) return;

    let current = true;
    rendering = true;
    void renderPage(source, which + 1, PREVIEW_WIDTH)
      .then((rendered) => {
        if (current) preview = rendered;
      })
      .catch(() => {
        if (current) openError = 'This PDF opened, but its pages could not be drawn on screen.';
      })
      .finally(() => {
        if (current) rendering = false;
      });
    return () => {
      current = false;
    };
  });

  // Swapping the canvas element in by hand: it is made by the renderer rather
  // than by this template, because PDF.js needs to own the drawing surface.
  $effect(() => {
    const host = previewHost;
    const canvas = preview;
    if (!host || !canvas) return;
    host.replaceChildren(canvas);
  });

  /**
   * How big the page is *on screen*, which is not how big it was drawn.
   *
   * The canvas is rendered at a fixed width for sharpness and then sized by
   * CSS, so on a narrow window it is displayed smaller than it was drawn. Every
   * position here is a fraction of the page, and turning a fraction into pixels
   * has to use the size the reader is actually looking at — measuring against
   * the drawn width instead put the signature in one place on screen and
   * another on the page, which is the one thing this app is built not to do.
   *
   * Observed rather than measured once, so it stays right when the window is
   * resized or the phone is turned.
   */
  let shown = $state<{ width: number; height: number } | null>(null);

  $effect(() => {
    const canvas = preview;
    if (!canvas) {
      shown = null;
      return;
    }

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      if (box.width > 0) shown = { width: box.width, height: box.height };
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  });

  function onPointerDown(event: PointerEvent) {
    if (!rect || !shown) return;
    const surface = event.currentTarget as HTMLElement;
    surface.setPointerCapture(event.pointerId);

    // Where in the signature the pointer took hold, so it does not jump.
    const grabX = event.clientX;
    const grabY = event.clientY;
    const from = { ...at };

    const move = (moved: PointerEvent) => {
      const dx = (moved.clientX - grabX) / shown!.width;
      const dy = (moved.clientY - grabY) / shown!.height;
      at = {
        x: Math.min(Math.max(from.x + dx, 0), 1 - rect!.width),
        y: Math.min(Math.max(from.y + dy, 0), 1 - rect!.height),
      };
    };

    const up = () => {
      surface.removeEventListener('pointermove', move);
      surface.removeEventListener('pointerup', up);
      surface.removeEventListener('pointercancel', up);
    };

    surface.addEventListener('pointermove', move);
    surface.addEventListener('pointerup', up);
    surface.addEventListener('pointercancel', up);
  }

  /** Nudge with the arrow keys, for placement finer than a drag allows. */
  function onOverlayKey(event: KeyboardEvent) {
    if (!rect) return;
    const step = event.shiftKey ? 0.05 : 0.004;
    const by: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const delta = by[event.key];
    if (!delta) return;

    event.preventDefault();
    at = {
      x: Math.min(Math.max(at.x + delta[0], 0), 1 - rect.width),
      y: Math.min(Math.max(at.y + delta[1], 0), 1 - rect.height),
    };
  }

  // ---- step 4: the certificate ----------------------------------------------

  /**
   * Off by default, like the timestamp, and for a related reason.
   *
   * Everything up to here puts a picture on a page, which proves nothing and
   * says so. This step makes a different and much larger claim — that a named
   * key signed these exact bytes — and a claim that size is one somebody has to
   * ask for.
   */
  let wantCertificate = $state(false);

  let keyName = $state('');
  let keyBytes = $state<Uint8Array | null>(null);
  let keyKind = $state<DetectedKeyFile | null>(null);
  let keyPassword = $state('');
  let keyError = $state('');
  let opening = $state(false);
  let identities = $state<Identity[] | null>(null);
  let chosen = $state(0);
  let keyInput = $state<HTMLInputElement | null>(null);

  let identity = $derived(identities?.[chosen] ?? null);

  /** What a reader would see in a signature's properties panel. */
  let signerName = $state('');
  let signerReason = $state('');
  let signerLocation = $state('');
  /** Visible puts a block on the page; invisible signs and shows nothing. */
  let visibleBlock = $state(true);

  /**
   * Issuer certificates, when the key file did not bring its own.
   *
   * A signature is meant to carry the certificates a reader needs to trace it
   * back — and plenty of key files hold only the signer's. Supplying them here
   * is not this app vouching for anybody: they are included in the signature,
   * and the judgement stays with whatever opens the document, which is where a
   * maintained list of authorities and a working revocation check actually
   * exist.
   */
  let issuerName = $state('');
  /** Where the directory found them, said once they are added. */
  let issuerFrom = $state('');
  let issuerError = $state('');
  let supplied = $state<Awaited<ReturnType<typeof readKeyFile>>[number]['chain']>([]);
  let links = $state<ChainLink[]>([]);

  /** The chain that will actually be embedded: the file's own, or what was added. */
  let chain = $derived(identity ? (identity.chain.length > 0 ? identity.chain : supplied) : []);

  /** From the issuer directory, already walked and verified (FindIssuers). */
  async function takeFoundIssuers(found: Certificate[], from: string) {
    if (!identity) return;
    issuerError = '';
    supplied = found;
    issuerName = 'The issuer directory';
    issuerFrom = from;
    links = await checkLinks(identity.certificate, found);
  }

  async function takeIssuers(file: File | undefined) {
    if (!file || !identity) return;
    issuerError = '';
    issuerFrom = '';
    const found = readCertificates(new Uint8Array(await file.arrayBuffer()));

    if (found.length === 0) {
      issuerError =
        'No certificate could be read from that file. A .pem bundle, a .crt or a .p7b from your ' +
        'certificate authority will work.';
      return;
    }

    const ordered = orderChain(identity.certificate, found);
    if (ordered.length === 0) {
      issuerError =
        'None of the certificates in that file signed yours, so they do not continue this chain. ' +
        'It may be for a different certificate.';
      return;
    }

    supplied = ordered;
    issuerName = file.name;
    links = await checkLinks(identity.certificate, ordered);
  }

  function clearIssuers() {
    supplied = [];
    links = [];
    issuerName = '';
    issuerFrom = '';
    issuerError = '';
  }

  // A different key means a different chain; keeping the old one would embed
  // certificates that have nothing to do with the new signer.
  $effect(() => {
    void identity;
    clearIssuers();
  });

  let logoBytes = $state<Uint8Array<ArrayBuffer> | null>(null);
  let logoType = $state('');
  let logoName = $state('');
  let logoSize = $state<{ width: number; height: number } | null>(null);
  let logoError = $state('');
  let logoInput = $state<HTMLInputElement | null>(null);
  let logoUrl = $state('');

  /** The face the block is set in, fetched once the step is opened. */
  let blockFont = $state<Font | null>(null);
  let fontError = $state('');

  $effect(() => {
    if (!wantCertificate || blockFont) return;
    void loadAppearanceFont()
      .then((font) => (blockFont = font))
      .catch(() => (fontError = 'The face the signature block is set in could not be loaded.'));
  });

  /** A picture URL for the logo, given back when it is replaced. */
  $effect(() => {
    if (!logoBytes) {
      logoUrl = '';
      return;
    }
    const url = URL.createObjectURL(new Blob([logoBytes], { type: logoType }));
    logoUrl = url;
    return () => URL.revokeObjectURL(url);
  });

  /** Take the key file, and say what it is before asking for a password. */
  async function takeKeyFile(file: File | undefined) {
    if (!file) return;
    clearKey();
    keyName = file.name;
    keyBytes = new Uint8Array(await file.arrayBuffer());
    keyKind = detectKeyFile(file.name, keyBytes);
    if (keyKind.reason) keyError = keyKind.reason;
  }

  function clearKey() {
    keyBytes = null;
    keyKind = null;
    keyError = '';
    identities = null;
    chosen = 0;
    keyPassword = '';
    signerName = '';
  }

  function forgetKey() {
    clearKey();
    keyName = '';
    if (keyInput) keyInput.value = '';
  }

  async function openKey() {
    if (!keyBytes || !keyKind) return;
    opening = true;
    keyError = '';
    try {
      identities = await readKeyFile(keyName, keyBytes, keyPassword, keyKind);
      chosen = 0;
      // Offered, not imposed: the certificate's own name is the obvious
      // starting point, and the reader may say something else.
      signerName = identities[0]?.subject ?? '';
    } catch (cause) {
      identities = null;
      keyError =
        cause instanceof UnreadableKeyFile
          ? cause.message
          : 'That key file could not be opened, and the reason was not one the app recognises.';
    } finally {
      opening = false;
      // The password is not kept a moment longer than it takes to open the
      // file. What survives is a key the browser owns and will not hand back.
      keyPassword = '';
    }
  }

  /** One just made here opens as any other key file does, from the bytes that were saved. */
  function takeMade(name: string, bytes: Uint8Array, password: string) {
    clearKey();
    keyName = name;
    keyBytes = bytes;
    keyKind = detectKeyFile(name, bytes);
    keyPassword = password;
    void openKey();
  }

  async function takeLogo(file: File | undefined) {
    if (!file) return;
    logoError = '';
    const bytes = new Uint8Array(await file.arrayBuffer());

    if (!looksLikePng(bytes) && !looksLikeJpeg(bytes)) {
      logoError = 'A logo has to be a PNG or a JPEG. An SVG cannot be embedded in a PDF as a picture.';
      return;
    }
    try {
      const read = readSignatureImage(bytes, looksLikePng(bytes) ? 'image/png' : 'image/jpeg');
      logoBytes = bytes;
      logoType = read.type;
      logoSize = { width: read.width, height: read.height };
      logoName = file.name;
    } catch {
      logoError = 'That picture could not be read.';
    }
  }

  function clearLogo() {
    logoBytes = null;
    logoSize = null;
    logoName = '';
    logoError = '';
    if (logoInput) logoInput.value = '';
  }

  /** The lines the block will show, which decide how tall it is. */
  let blockLines = $derived(
    detailLines({
      name: signerName,
      reason: signerReason,
      location: signerLocation,
      date: new Date(),
    }),
  );

  /** Characters the block's face cannot draw, so they are said rather than shown. */
  let blockUnsupported = $derived(
    blockFont ? unsupportedCharacters(blockFont, blockLines.join(' ')) : [],
  );

  /**
   * What the chosen certificate declares about itself.
   *
   * Read out of the certificate's own QCStatements, not decided here — the same
   * parsing the Check screen has always shown about somebody else's signature,
   * pointed at the one about to be made. It settles at signing time the
   * question the limits note below can otherwise only assert: whether this is
   * an advanced signature, or an advanced signature made with a qualified
   * certificate, which is a different and better thing.
   */
  let signerClaims = $derived(identity ? claimsOf(identity.certificate) : null);

  /** True when what gets placed is the block rather than the signature alone. */
  let placingBlock = $derived(wantCertificate && visibleBlock && identity !== null);

  /**
   * Whether the file may only be appended to, never rewritten.
   *
   * True for a visible certificate signature, whose ink lives in the block —
   * and true for any document that already carries a signature, whatever else
   * is being done to it.
   */
  let appendOnly = $derived(placingBlock || alreadySigned);

  // ---- the timestamp --------------------------------------------------------

  /**
   * Off, and it stays off until it is asked for.
   *
   * Every other thing this app does runs without a network. This one cannot: a
   * timestamp is somebody else's assertion about when a file existed, so
   * somebody else has to see a digest of it. That is a real departure from the
   * promise the rest of the app makes, so it is never the default and it is
   * never quiet.
   */
  let wantTimestamp = $state(false);
  /** `AUTOMATIC`, `CUSTOM`, or an authority's id. */
  let choice = $state(DEFAULT_CHOICE);
  let customUrl = $state('');
  let customError = $state('');
  let stamped = $state<Timestamp | null>(null);
  /** The request in flight, then the one that was answered. */
  let sent = $state<Outgoing | null>(null);
  let answeredBy = $state<Candidate | null>(null);
  let passedOver = $state<readonly Passed[]>([]);
  let timestampError = $state('');

  let useCustom = $derived(choice === CUSTOM);
  let authority = $derived(authorityById(choice) ?? null);

  /**
   * Where the request will go, in the order it will be tried, or null if the
   * typed address is not valid. Everything the request could reach is listed
   * on screen from this before anything is sent.
   */
  let candidates = $derived.by((): readonly Candidate[] | null => {
    if (choice === AUTOMATIC) return automaticOrder().map((a) => ({ name: a.signedBy, url: a.url }));
    if (authority) return [{ name: authority.signedBy, url: authority.url }];
    const checked = checkAuthorityUrl(customUrl);
    return 'url' in checked ? [{ name: new URL(checked.url).host, url: checked.url }] : null;
  });

  // ---- saving ---------------------------------------------------------------

  let saving = $state(false);
  let saved = $state(false);
  let saveError = $state('');

  /**
   * What the saved file turned out to carry, read back from the bytes that were downloaded by
   * the Check screen's own reader — the level shown after saving is evidence, not intent.
   */
  let produced = $state<
    | { readonly kind: 'signed'; readonly qualified: boolean }
    | { readonly kind: 'none' }
    | { readonly kind: 'unreadable'; readonly detail: string }
    | null
  >(null);

  async function finish(out: Uint8Array<ArrayBuffer>) {
    downloadBlob(new Blob([out], { type: 'application/pdf' }), signedName());
    saved = true;
    savedFor = destination;
    if (!(wantCertificate && identity)) {
      produced = { kind: 'none' };
      return;
    }
    // Appended last, so the last signature of identity is the one just made.
    const ours = (await checkSignatures(out)).filter((c) => c.kind === 'signature').at(-1);
    produced =
      ours?.verdict === 'intact' && ours.claims
        ? { kind: 'signed', qualified: ours.claims.qualified }
        : { kind: 'unreadable', detail: ours?.detail ?? 'No signature was found in it.' };
  }

  /**
   * Once a timestamp is saved, the notice about what will be sent has done its
   * job and the result says what was. Change where it would go, and the result
   * no longer describes the next save — so it goes, and the notice comes back
   * before anything else is sent.
   */
  let destination = $derived(wantTimestamp ? JSON.stringify(candidates) : '');
  let savedFor = $state('');
  $effect(() => {
    if (saved && destination !== savedFor) saved = false;
  });

  /** Until it is saved, the document and any key exist only in this page. */
  $effect(() => {
    if (opened && !saved) return holdRefresh();
  });

  /**
   * Put the certificate signature on, building the visible block if asked.
   *
   * The block has to exist in the document *before* it is signed — it is part
   * of what the signature covers, which is the whole difference between a
   * signature and a picture that happens to sit near one. So it is written as
   * an incremental update, the file is committed, and only then signed.
   */
  async function signWithCertificate(
    input: Uint8Array,
    timestamp?: TimestampSource,
  ): Promise<SignedPdf> {
    // The file's own chain when it has one, otherwise whatever was added here.
    const material = { ...identity!, chain };
    const details = {
      name: signerName || undefined,
      reason: signerReason || undefined,
      location: signerLocation || undefined,
    };

    if (!placingBlock) {
      return applyCertificateSignature(input, material, { ...details, page, timestamp });
    }

    const doc = await PDFDocument.load(input, {
      updateMetadata: false,
      forIncrementalUpdate: true,
    });

    const logo = logoBytes
      ? logoType === 'image/png'
        ? await doc.embedPng(logoBytes)
        : await doc.embedJpg(logoBytes)
      : undefined;

    const ink =
      signature!.kind === 'vector'
        ? ({
            kind: 'vector',
            commands: signature!.commands,
            width: signature!.width,
            height: signature!.height,
            color: signature!.color,
          } as const)
        : ({
            kind: 'raster',
            image:
              signature!.type === 'image/png'
                ? await doc.embedPng(signature!.bytes)
                : await doc.embedJpg(signature!.bytes),
            width: signature!.width,
            height: signature!.height,
          } as const);

    const view = displayedSize(geometry!);
    const appearance = buildAppearance(doc, {
      width: rect!.width * view.width,
      height: rect!.height * view.height,
      signature: ink,
      logo,
      details: { ...details, date: new Date() },
      font: blockFont!,
      fontSize: BLOCK_FONT_SIZE,
      rotation: geometry!.rotation,
    });

    const withBlock = await doc.commit({ useObjectStreams: false });
    return applyCertificateSignature(withBlock, material, {
      ...details,
      page,
      rect: widgetRect(geometry!, rect!),
      appearance,
      timestamp,
    });
  }

  async function save() {
    if (!bytes || (signature && !rect)) return;
    if (wantTimestamp && !candidates) {
      customError = 'Enter a valid https address, or choose one of the authorities above.';
      return;
    }
    saving = true;
    saveError = '';
    timestampError = '';
    stamped = null;
    sent = null;
    answeredBy = null;
    passedOver = [];
    customError = '';
    produced = null;
    try {
      // Re-open from the original bytes so that saving twice does not stamp a
      // document that was already stamped.
      const fresh = await openPdf(bytes);

      if (appendOnly || !signature) {
        // Nothing is drawn on the page. Without a picture there is nothing to
        // draw: the timestamp or the certificate is the whole of what is added. For a visible certificate signature
        // that is because the ink belongs inside the block, where it is part
        // of what the signature covers. For an already-signed document it is
        // because drawing anything would mean rewriting the file, and the
        // signatures already on it would not survive that.
      } else if (signature!.kind === 'vector') {
        applyStamp(fresh.doc, fresh.pages[page], {
          page,
          rect: rect!,
          commands: signature!.commands,
          width: signature!.width,
          height: signature!.height,
          color: signature!.color,
        });
      } else {
        const image =
          signature!.type === 'image/png'
            ? await fresh.doc.embedPng(signature!.bytes)
            : await fresh.doc.embedJpg(signature!.bytes);
        applyImageStamp(fresh.doc, fresh.pages[page], {
          page,
          rect: rect!,
          image,
          width: signature!.width,
          height: signature!.height,
        });
      }

      // A visible certificate signature carries the picture itself, so the
      // page is left alone above and the block is built instead. An invisible
      // one, or no certificate at all, means the picture goes on the page.
      // `save()` reassembles the file. On a document that already carries
      // signatures, none of them would match the result, so it is never reached
      // in that case.
      // Nothing drawn means nothing to reassemble: the timestamp or signature is
      // appended to the bytes exactly as they arrived.
      let out = appendOnly || !signature ? bytes : await fresh.doc.save();

      if (wantCertificate && identity) {
        // With a certificate, a timestamp belongs *inside* the signature rather
        // than appended after it: the authority stamps the signature value, so
        // what is dated is the act of signing. It is also the same request,
        // filed differently — not a second kind of one.
        const source = wantTimestamp
          ? fromAuthorities(candidates!, {
              onOutgoing: (o) => (sent = o),
              onAnswered: (a) => {
                answeredBy = a.by;
                passedOver = a.passed;
              },
            })
          : undefined;

        try {
          const result = await signWithCertificate(out, source);
          out = result.bytes;
          stamped = result.timestamp;
        } catch (cause) {
          // The signature is the part worth keeping. If the authority cannot be
          // reached, sign again without it and say so, rather than losing the
          // signature over the optional half of it.
          if (!source) throw cause;
          timestampError =
            cause instanceof Error
              ? cause.message
              : 'The timestamp could not be fetched, and the reason was not one the app recognises.';
          sent = null;
          out = (await signWithCertificate(out)).bytes;
        }

        await finish(out);
        return;
      }

      if (!wantTimestamp) {
        await finish(out);
        return;
      }

      // If the authority cannot be reached, the document is still perfectly
      // good — it simply has no timestamp on it. Saying so and offering it is
      // better than failing the whole save for the optional half of it.
      try {
        const result = await applyDocTimeStamp(out, candidates!, {
          onOutgoing: (outgoing) => (sent = outgoing),
        });
        stamped = result.timestamp;
        answeredBy = result.by;
        passedOver = result.passed;
        await finish(result.bytes);
      } catch (cause) {
        timestampError =
          cause instanceof Error
            ? cause.message
            : 'The timestamp could not be fetched, and the reason was not one the app recognises.';
        await finish(out);
      }
    } catch (cause) {
      saveError =
        cause instanceof SignatureTooLarge
          ? cause.message
          : cause instanceof UnreadableKeyFile
            ? cause.message
            : 'The signed PDF could not be written. The document may be damaged.';
    } finally {
      saving = false;
    }
  }

  /** Written out plainly, because a wall of hex is not a disclosure. */
  function groupHex(hex: string): string {
    return (hex.match(/.{1,8}/g) ?? []).join(' ');
  }

  function signedName(): string {
    const base = fileName.replace(/\.pdf$/i, '');
    // Only a timestamp on it: calling it signed would claim what it is not.
    const suffix = !signature && !(wantCertificate && identity) ? 'timestamped' : 'signed';
    return `${base || 'document'}-${suffix}.pdf`;
  }

  /**
   * Whether anything would be added at all.
   *
   * The picture is optional: a timestamp, or an invisible certificate
   * signature, is a complete thing to add to a document on its own. Saving
   * with none of the three would only write out a copy.
   */
  let addsSomething = $derived(
    Boolean(signature || wantTimestamp || (wantCertificate && identity)),
  );

  /** A visible certificate signature shows the picture, so it needs one. */
  let blockWithoutPicture = $derived(placingBlock && !signature);

  let ready = $derived(
    Boolean(
      opened &&
        addsSomething &&
        (!signature || rect) &&
        !blockWithoutPicture &&
        // Nothing can be added to a document whose first signer forbade it.
        !sealed &&
        // A certificate that was asked for but not opened is not a reason to
        // write an unsigned file quietly.
        (!wantCertificate || (identity && (!visibleBlock || blockFont))) &&
        // On an already-signed document a certificate is the only thing this
        // app can add. Without one there is nothing to save that would not
        // destroy what is there.
        (!alreadySigned || (wantCertificate && identity)),
    ),
  );

  /**
   * How the placed picture works out in dots per inch.
   *
   * Only meaningful for a raster: outlines have no resolution to run out of.
   * Measured against the width it is actually placed at, so the answer changes
   * as the size slider moves rather than being a property of the file alone.
   */
  let placedResolution = $derived.by(() => {
    if (!signature || signature.kind !== 'raster' || !rect || !geometry) return null;
    const view = displayedSize(geometry);
    return resolutionFor(signature.width, rect.width * view.width);
  });

  let neededPixels = $derived.by(() => {
    if (!rect || !geometry) return 0;
    return pixelsNeededFor(rect.width * displayedSize(geometry).width);
  });

  /** Where to draw the overlay, in the pixels the page is shown at. */
  let overlay = $derived.by(() => {
    if (!rect || !shown) return null;
    const dragged = {
      x: rect.x * shown.width,
      y: rect.y * shown.height,
      width: rect.width * shown.width,
      height: rect.height * shown.height,
    };

    // A block is exactly its rectangle — its own height was computed from its
    // width, so there is nothing left to fit. Loose ink keeps its proportions
    // inside the box instead.
    return placingBlock
      ? { ...dragged, scale: 1 }
      : fitInside(dragged, box?.width ?? 1, box?.height ?? 1);
  });

  /**
   * The block's insides at preview size.
   *
   * Computed by the same function that lays out the real thing, at the pixel
   * size it is shown, so the preview is the result rather than a drawing of it.
   */
  let blockPreview = $derived.by(() => {
    if (!placingBlock || !overlay || !box || !geometry || !blockFont) return null;

    // The block is laid out in points on the page and shown in pixels on
    // screen. One ratio carries sizes across, so the preview's proportions are
    // the page's — and the layout itself is the same function the page uses,
    // which is what keeps the two from drifting apart.
    const onPage = span * displayedSize(geometry).width;
    const toScreen = onPage > 0 ? overlay.width / onPage : 1;

    const fitted = fitBlock({
      width: overlay.width / toScreen,
      height: overlay.height / toScreen,
      signature: box,
      logo: logoSize ?? undefined,
      lines: blockLines,
      font: blockFont,
      fontSize: BLOCK_FONT_SIZE,
    });

    // Back into screen pixels, once, at the end.
    const scale = (value: number) => value * toScreen;
    return {
      signature: scaleBox(fitted.layout.signature, scale),
      logo: fitted.layout.logo ? scaleBox(fitted.layout.logo, scale) : null,
      baselines: fitted.layout.baselines.map((b) => ({ x: scale(b.x), y: scale(b.y) })),
      fontSize: scale(fitted.fontSize),
      fits: fitted.fits,
    };
  });

  const scaleBox = (box: { x: number; y: number; width: number; height: number }, by: (n: number) => number) => ({
    x: by(box.x),
    y: by(box.y),
    width: by(box.width),
    height: by(box.height),
  });

  /** In points, the size the block's details are set at on the page. */
  const BLOCK_FONT_SIZE = 7;
</script>

<!--
  Paste is caught on the window rather than on the drop zone, because a reader
  who has just copied a signature will press Ctrl+V wherever they happen to be
  looking, not after clicking a particular box first.
-->
<!-- Only while showing: hidden, a paste belongs to the screen that is. -->
<svelte:window onpaste={(event) => active && void onPaste(event)} />

<section class="product-view">
  <div class="workspace">
    <div class="page-head">
      <div>
        <h1>Put a signature on a document</h1>
      </div>
      <span class="secure-note"
        >Processed in this browser<Info
          >The document, the signature and any key file are read here and never sent. The only
          thing that can leave is a 32-byte digest, if you ask for a timestamp.</Info
        ></span
      >
    </div>

    <div class="flow-shell">
      <div class="flow-main">
        <div class="flow-panel">
          <h2 class="panel-title">
            1 · Choose a document<Info
              >Plain text and Markdown are converted into a PDF on this device. For anything else,
              save it as a PDF first.</Info
            >
          </h2>

          {#if verdict}
            <div class="picked">
              <div class="picked-name" translate="no">{fileName}</div>
              <div class="picked-facts">
                {verdict.format} · {formatBytes(sourceSize)}{#if opened} · {opened.pages
                    .length} page{opened.pages.length === 1 ? '' : 's'}{/if}{#if converted} · laid
                  out here as a PDF{/if}
              </div>
            </div>

            {#if openError}
              <div class="notice bad"><strong>Cannot use this file.</strong> {openError}</div>
            {:else if verdict.route === 'text'}
              <div class="notice ok">
                <strong>Laid out as a PDF.</strong> Check it reads the way you want before signing.<Info
                  >Set on this device in faces embedded in the file, so it reads the same anywhere —
                  accents included. Plain setting rather than typesetting.</Info
                >
              </div>
            {:else if verdict.route === 'reject'}
              <div class="notice bad"><strong>Cannot read this one.</strong> {verdict.reason}</div>
            {/if}

            <div class="action-group">
              <button class="button secondary small" type="button" onclick={startOver}>
                Choose a different file
              </button>
            </div>
          {:else}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <label
              class="dropzone"
              class:over
              ondragover={(event) => {
                event.preventDefault();
                over = true;
              }}
              ondragleave={() => (over = false)}
              ondrop={(event) => {
                event.preventDefault();
                over = false;
                void take(event.dataTransfer?.files?.[0]);
              }}
            >
              <div>
                <div class="file-icon" aria-hidden="true">PDF</div>
                <strong>Drop a document here</strong>
                <div class="drop-hint">or click to choose one — PDF, plain text or Markdown</div>
              </div>
              <input
                bind:this={fileInput}
                type="file"
                accept=".pdf,.txt,.text,.log,.md,.markdown"
                onchange={(event) => void take(event.currentTarget.files?.[0])}
              />
            </label>
          {/if}
        </div>

        {#if opened}
          <div class="flow-panel" bind:this={signaturePanel}>
            <h2 class="panel-title">
              2 · Bring in a signature <span class="panel-optional">Optional</span>
            </h2>

            {#if signature}
              <div class="picked">
                <div class="picked-name" translate="no">{signatureName}</div>
                <div class="picked-facts">
                  {#if signature.kind === 'vector'}
                    SVG · outlines · sharp at any size
                  {:else}
                    {signature.type === 'image/png' ? 'PNG' : 'JPEG'} · {signature.width}×{signature.height}
                    {#if placedResolution} · about {describeDpi(placedResolution.dpi)} as placed{/if}
                  {/if}
                </div>
              </div>

              <div class="signature-preview" class:checks={signature.kind === 'raster'}>
                {#if signature.kind === 'vector'}
                  <svg viewBox="0 0 {signature.width} {signature.height}" aria-label="The signature">
                    <path d={pathData} fill={signature.color} />
                  </svg>
                {:else}
                  <img src={rasterUrl} alt="The signature" />
                {/if}
              </div>

              {#if signature.kind === 'raster' && !signature.hasAlpha}
                <!--
                  The one failure that looks fine on screen and wrong on paper:
                  a JPEG has no transparency, so it lands as a solid rectangle
                  over whatever the document says underneath it.
                -->
                <div class="notice bad">
                  <strong>This picture has no transparent background.</strong>
                  It will cover the document with a solid rectangle. Use a PNG from the signature
                  screen.
                </div>
              {:else if placedResolution?.sharpness === 'soft'}
                <div class="notice warn">
                  <strong>Small for the size it is placed at.</strong>
                  About {describeDpi(placedResolution.dpi)}, soft in print. Make it smaller, or copy it
                  again at 4× — around {neededPixels.toLocaleString()} pixels wide prints cleanly.
                </div>
              {/if}

              <!--
                The limit, next to the thing it is about, and only while it is
                the whole story: with a certificate, the note at the foot of the
                page says what proves what.
              -->
              {#if !(wantCertificate && identity)}
                <div class="notice warn">
                  <strong>A picture of a signature</strong>, not an electronic signature.<Info
                    >It proves nothing about who put it there — anyone holding the image can do the
                    same to any file. Use it for letterheads, forms and returning paperwork, not as
                    evidence that you agreed to something. Signing with a certificate in step 4 is
                    what proves who signed.</Info
                  >
                </div>
              {/if}

              <div class="action-group">
                <button class="button secondary small" type="button" onclick={clearSignature}>
                  Use a different signature
                </button>
              </div>
            {:else}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <label
                class="dropzone compact"
                class:over={signatureOver}
                ondragover={(event) => {
                  event.preventDefault();
                  signatureOver = true;
                }}
                ondragleave={() => (signatureOver = false)}
                ondrop={(event) => {
                  event.preventDefault();
                  signatureOver = false;
                  const file = event.dataTransfer?.files?.[0];
                  if (file) void takeSignature(file);
                }}
              >
                <div>
                  <strong>Paste, drop or choose a signature</strong>
                  <div class="drop-hint">
                    PNG or SVG{#if hasKeyboard}, or <kbd>Ctrl</kbd>+<kbd>V</kbd>{/if} — or
                    <a href="#/signature">make one</a> and send it back here
                  </div>
                </div>
                <input
                  bind:this={signatureInput}
                  type="file"
                  accept=".svg,.png,.jpg,.jpeg,image/svg+xml,image/png,image/jpeg"
                  onchange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void takeSignature(file);
                  }}
                />
              </label>
              {#if canPaste}
                <div class="action-group">
                  <button class="button secondary small" type="button" onclick={() => void pasteSignature()}>
                    Paste
                  </button>
                </div>
              {/if}
            {/if}

            {#if signatureError}
              <div class="notice bad"><strong>Cannot use that one.</strong> {signatureError}</div>
            {/if}
          </div>

          <div class="flow-panel">
            <h2 class="panel-title">3 · Place it</h2>
            <p class="panel-copy">
              {#if placingBlock}
                Drag the block into place; arrow keys nudge it, Shift further.
              {:else if alreadySigned}
                Already signed, so nothing is drawn on the page; a visible certificate signature
                gets a block of its own.
              {:else}
                Drag the signature into place; arrow keys nudge it, Shift further.
              {/if}
            </p>

            {#if opened.pages.length > 1}
              <div class="field">
                <label for="document-page">Page</label>
                <select
                  id="document-page"
                  class="input"
                  bind:value={page}
                >
                  {#each opened.pages as _, index}
                    <option value={index}>Page {index + 1} of {opened.pages.length}</option>
                  {/each}
                </select>
              </div>
            {/if}

            <div class="field">
              <label for="document-span">Size</label>
              <input
                id="document-span"
                class="slider"
                type="range"
                min="0.08"
                max="0.8"
                step="0.01"
                bind:value={span}
              />
            </div>

            <div class="sheet">
              {#if rendering && !preview}
                <p class="panel-copy">Drawing the page…</p>
              {/if}
              <div class="sheet-stage" bind:this={previewHost}></div>

              <!--
                What is already on this page, outlined. The earlier signature is
                painted into the preview by the renderer like any other ink, so
                without this there is nothing to say it may not be covered — and
                a rectangle nobody can see is a rectangle nobody can avoid.
              -->
              {#each occupiedOnScreen as taken}
                <div
                  class="taken"
                  class:hit={collisions.includes(taken.occupant)}
                  style="left: {taken.x}px; top: {taken.y}px; width: {taken.width}px; height: {taken.height}px"
                >
                  <span class="taken-label">
                    {taken.occupant.label ?? (taken.occupant.kind === 'annotation' ? 'annotation' : 'field')}
                  </span>
                </div>
              {/each}

              {#if overlay && signature}
                <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
                <div
                  class="overlay"
                  class:block={blockPreview !== null}
                  role="button"
                  tabindex="0"
                  aria-label={blockPreview
                    ? 'Signature block position — drag, or use the arrow keys'
                    : 'Signature position — drag, or use the arrow keys'}
                  style="left: {overlay.x}px; top: {overlay.y}px; width: {overlay.width}px; height: {overlay.height}px"
                  onpointerdown={onPointerDown}
                  onkeydown={onOverlayKey}
                >
                  {#if blockPreview}
                    <!--
                      The block, drawn from the same layout the page gets. What
                      is dragged here is the whole thing, because that is what
                      lands: the signature is inside the block, not beside it.
                    -->
                    <div
                      class="block-ink"
                      style="left: {blockPreview.signature.x}px; top: {blockPreview.signature.y}px; width: {blockPreview.signature.width}px; height: {blockPreview.signature.height}px"
                    >
                      {#if signature.kind === 'vector'}
                        <svg viewBox="0 0 {signature.width} {signature.height}" aria-hidden="true">
                          <path d={pathData} fill={signature.color} />
                        </svg>
                      {:else}
                        <img src={rasterUrl} alt="" />
                      {/if}
                    </div>

                    {#if blockPreview.logo && logoUrl}
                      <div
                        class="block-ink"
                        style="left: {blockPreview.logo.x}px; top: {blockPreview.logo.y}px; width: {blockPreview.logo.width}px; height: {blockPreview.logo.height}px"
                      >
                        <img src={logoUrl} alt="" />
                      </div>
                    {/if}

                    {#each blockLines as line, index}
                      {#if blockPreview.baselines[index]}
                        <span
                          class="block-line"
                          style="left: {blockPreview.baselines[index].x}px; top: {blockPreview
                            .baselines[index].y}px; font-size: {blockPreview.fontSize}px"
                        >
                          {line}
                        </span>
                      {/if}
                    {/each}
                  {:else if signature.kind === 'vector'}
                    <!--
                      No transform: toSvg bakes its offset into the path data,
                      so what came back is already in the box the viewBox
                      describes — the same space the stamp draws it in.
                    -->
                    <svg viewBox="0 0 {signature.width} {signature.height}" aria-hidden="true">
                      <path d={pathData} fill={signature.color} />
                    </svg>
                  {:else}
                    <img src={rasterUrl} alt="" />
                  {/if}
                </div>
              {/if}
            </div>

            {#if alreadySigned}
              <!--
                Said before anything else on this step: it changes what the
                rest of it means. The ink-on-the-page option is gone, and the
                reason is not a preference.
              -->
              {#if sealed}
                <div class="notice bad">
                  <strong>This document cannot be signed again.</strong>
                  Someone who signed it allowed no later changes, so adding a
                  signature would produce a file readers reject. They would have to sign it again
                  themselves, permitting signatures.
                </div>
              {:else}
                <div class="notice">
                  <strong>
                    This document is already signed{existing.length > 1
                      ? `, by ${existing.length} parties`
                      : ''}.
                  </strong>
                  <span class="outgoing-list">
                    {#each existing as e}
                      <span>
                        {e.verdict === 'intact' ? '✓' : '✗'}
                        <strong>{e.signedBy ?? 'unnamed signer'}</strong>
                        {e.kind === 'timestamp' ? '— a timestamp' : ''}
                        {e.verdict === 'intact' ? '' : ` — ${e.verdict}`}
                      </span>
                    {/each}
                  </span>
                  Yours is appended, so theirs keep holding.<Info
                    >Nothing can be drawn on the page: that means rewriting the file, which their
                    signatures would not survive. A certificate is the only thing that can be added
                    here.</Info
                  >
                </div>
              {/if}

              {#if brokenBefore.length > 0}
                <div class="notice bad">
                  <strong>
                    {brokenBefore.length === 1
                      ? 'The signature already on this document does not hold.'
                      : 'Signatures already on this document do not hold.'}
                  </strong>
                  It was changed after signing. Check where the file came from before adding your
                  name.
                </div>
              {/if}
            {/if}

            {#if !signature}
              <div class="notice">Bring in a signature above and it will appear on the page.</div>
            {/if}
          </div>

          <!--
            The certificate on a step of its own.

            It was the second half of "place it, and save", under the timestamp,
            in a panel that ran to four screens. They are different jobs: one
            decides where a picture goes, the other makes the only claim in this
            app that proves anything. Numbered rather than lettered, because
            every other step on every other screen is.
          -->
          <div class="flow-panel">
            <h2 class="panel-title">
              4 · Sign with a certificate <span class="panel-optional">Optional</span>
            </h2>
            <p class="panel-copy">
              The one thing here that proves anything: that whoever held the key signed this file,
              and that it has not changed since.
            </p>

            <div class="field timestamp-field">
              <label class="check">
                <input type="checkbox" bind:checked={wantCertificate} />
                <span>
                  <strong>Use a certificate</strong>
                  <span class="check-note">Never a qualified signature: a key file can be copied.</span>
                </span>
              </label>
              {#if !identities}
                <!--
                  The dead end the beta testers hit: no certificate, and nothing saying how to get
                  one. The site's own guide, not another service (CLAUDE.md, the second exception).
                -->
                <p class="field-note">
                  No certificate? <a href="/situations/#sign-nocert">How to get one</a>
                </p>
              {/if}
            </div>

            {#if wantCertificate}
              <!--
                The chooser goes once the key is open. What replaced it says the
                same things — which file, what format — and "Use a different key
                file" below is the way back, so leaving the input here as well
                put two controls for one job on the screen at once.
              -->
              {#if !identities}
                <div class="field">
                  <span class="field-label">Key file</span>
                  <input
                    bind:this={keyInput}
                    class="input"
                    type="file"
                    accept=".p12,.pfx,.pem,.key,application/x-pkcs12"
                    onchange={(event) => void takeKeyFile(event.currentTarget.files?.[0])}
                  />
                  <p class="field-note">
                    A <code translate="no">.p12</code>, <code translate="no">.pfx</code> or <code translate="no">.pem</code>. Read here, never sent;
                    the password is then forgotten.
                  </p>
                </div>
                {#if !keyBytes}
                  <MakeCertificate onmade={takeMade} />
                {/if}
              {/if}

              {#if keyKind && !keyKind.reason && !identities}
                <div class="facts">
                  <div><span>File</span><strong translate="no">{keyName}</strong></div>
                  <div><span>Format</span><strong>{keyKind.format}</strong></div>
                </div>
              {/if}

              {#if keyKind && !keyKind.reason && !identities}
                <div class="field">
                  <label for="key-password">Password</label>
                  <input
                    id="key-password"
                    class="input"
                    type="password"
                    autocomplete="off"
                    bind:value={keyPassword}
                    onkeydown={(event) => {
                      if (event.key === 'Enter') void openKey();
                    }}
                  />
                  <p class="field-note">Leave it empty if the file has no password.</p>
                </div>

                <div class="action-group">
                  <button
                    class="button dark small"
                    type="button"
                    disabled={opening}
                    onclick={() => void openKey()}
                  >
                    <Fresh text={opening ? 'Opening…' : 'Open the key file'} />
                  </button>
                </div>
              {/if}

              {#if keyError}
                <div class="notice bad">{keyError}</div>
              {/if}

              {#if identities && identities.length > 0}
                {#if identities.length > 1}
                  <div class="field">
                    <span class="field-label">Which certificate</span>
                    <div class="authority-list">
                      {#each identities as option, index}
                        <button
                          type="button"
                          class="face-option"
                          class:selected={chosen === index}
                          onclick={() => {
                            chosen = index;
                            signerName = option.subject;
                          }}
                        >
                          <strong>{option.subject}</strong>
                          <span>Issued by {option.issuer}</span>
                        </button>
                      {/each}
                    </div>
                  </div>
                {/if}

                {#if identity}
                  <div class="facts">
                    <div><span>Key file</span><strong translate="no">{keyName}</strong></div>
                    <!--
                      Kept after the chooser goes: "older encryption" is how a
                      reader learns the fallback was fetched to open it.
                    -->
                    <div><span>Format</span><strong>{keyKind?.format}</strong></div>
                    <div><span>Certificate</span><strong translate="no">{identity.subject}</strong></div>
                    <div><span>Issued by</span><strong translate="no">{identity.issuer}</strong></div>
                    <div>
                      <span>Valid</span>
                      <strong>
                        {identity.validFrom.toISOString().slice(0, 10)} to {identity.validTo
                          .toISOString()
                          .slice(0, 10)}
                      </strong>
                    </div>
                  </div>

                  <CertificateDetails certificate={identity.certificate} name={identity.subject} />

                  {#if validityAt(identity, new Date()) !== 'valid'}
                    <div class="notice warn">
                      <strong>
                        This certificate is {validityAt(identity, new Date()) === 'expired'
                          ? 'past its expiry date'
                          : 'not valid yet'}.
                      </strong>
                      The signature is still sound, but readers will say so.
                    </div>
                  {/if}

                  {#if signerClaims}
                    <!--
                      The level this signature will be, before it is made. Read from the
                      certificate's own statements, never judged (app/src/site/signature-level.ts).
                      A key file is never on a certified device, whatever the certificate
                      declares, so the top level cannot happen here.
                    -->
                    <SignatureLevel qualified={signerClaims.qualified} onQualifiedDevice={false}>
                      Made with a key file, which can be copied, so it cannot be a qualified
                      signature.
                      {#if signerClaims.purpose === 'seal'}Issued to an organisation, as a seal.{/if}
                      {#if signerClaims.purpose === 'website'}
                        It is a website certificate, which is not meant for signing documents.
                      {/if}
                      {#if signerClaims.limit}
                        It declares a transaction limit of {signerClaims.limit.value.toLocaleString()}
                        {signerClaims.limit.currency}.
                      {/if}
                    </SignatureLevel>

                    {#if signerClaims.keyUsage.stated && !signerClaims.keyUsage.digitalSignature && !signerClaims.keyUsage.nonRepudiation}
                      <div class="notice warn">
                        <strong>This certificate was not issued for signing.</strong>
                        Readers that enforce key usage will reject the signature.<Info
                          >Its key usage permits neither digital signature nor non-repudiation. The
                          signature would still be sound arithmetic.</Info
                        >
                      </div>
                    {/if}
                  {/if}

                  {#if isSelfSigned(identity.certificate)}
                    <div class="notice warn">
                      <strong>Nobody checked the name in this certificate.</strong>
                      It was made by its holder, not issued by an authority. PDF readers will show the signer as
                      unknown.
                    </div>
                  {:else if identity.chain.length > 0}
                    <div class="notice ok">
                      It carries {identity.chain.length} issuer certificate{identity.chain
                        .length === 1
                        ? ''
: 's'}, embedded so a recipient can trace your name back.
                    </div>
                  {:else if supplied.length === 0}
                    <div class="notice">
                      <strong>This file holds no issuer certificates.</strong>
                      Without them, a reader that lacks <strong translate="no">{identity.issuer}</strong> shows your
                      name with no way to check it.<Info
                        >A signature that encloses its chain does not depend on the reader being
                        online, or already holding the authority. Re-exporting the key file with its
                        full certification path does the same.</Info
                      >
                    </div>
                    {#key identity}
                      <FindIssuers
                        leaf={identity.certificate}
                        issuerUrl={signerClaims?.issuerUrl ?? null}
                        onfound={(chain, from) => void takeFoundIssuers(chain, from)}
                        onfile={(file) => void takeIssuers(file)}
                      />
                    {/key}
                  {/if}

                  {#if identity.chain.length === 0 && !isSelfSigned(identity.certificate)}
                    {#if issuerError}
                      <div class="notice bad">{issuerError}</div>
                    {/if}

                    {#if supplied.length > 0}
                      <div class="notice ok">
                        <strong>{issuerName} continues this chain.</strong>
                        {issuerFrom}
                        <span class="outgoing-list">
                          {#each links as link}
                            <span>
                              {link.holds ? '✓' : '✗'}
                              <strong translate="no">{link.subject}</strong> signed by
                              <strong translate="no">{link.issuer}</strong>
                              {link.holds ? '' : ' — but that signature does not hold'}
                            </span>
                          {/each}
                        </span>
                        Only the arithmetic is checked: whether
                        {links[links.length - 1]?.issuer ?? 'the authority at the top'} deserves
                        belief is the reader's PDF software's call.
                      </div>
                    {/if}
                  {/if}

                  <div class="action-group">
                    <button class="button small" type="button" onclick={forgetKey}>
                      Use a different key file
                    </button>
                  </div>

                  <div class="field">
                    <span class="field-label">Appearance</span>
                    <div class="authority-list">
                      <button
                        type="button"
                        class="face-option"
                        class:selected={visibleBlock}
                        onclick={() => (visibleBlock = true)}
                      >
                        <strong>Visible</strong>
                        <span>A block on the page: your signature, and what you fill in below</span>
                      </button>
                      <button
                        type="button"
                        class="face-option"
                        class:selected={!visibleBlock}
                        onclick={() => (visibleBlock = false)}
                      >
                        <strong>Invisible</strong>
                        <span>Nothing drawn. The same signature, over the same bytes</span>
                      </button>
                    </div>
                  </div>

                  <!--
                    Three short answers to one question, so they sit on one row
                    rather than stacked full width down a third of the screen.
                    They stack again below 620px, where a third of a row is no
                    longer wide enough to type a reason into.
                  -->
                  <div class="field-row">
                    <div class="field">
                      <label for="signer-name">Name</label>
                      <input id="signer-name" class="input" type="text" bind:value={signerName} />
                    </div>
                    <div class="field">
                      <label for="signer-reason">Reason</label>
                      <input
                        id="signer-reason"
                        class="input"
                        type="text"
                        placeholder="Why, if it matters"
                        bind:value={signerReason}
                      />
                    </div>
                    <div class="field">
                      <label for="signer-location">Location</label>
                      <input
                        id="signer-location"
                        class="input"
                        type="text"
                        placeholder="Where, if it matters"
                        bind:value={signerLocation}
                      />
                    </div>
                  </div>
                  <p class="field-note">
                    Optional, and written into the signature. Nothing checks they are true.
                  </p>

                  {#if visibleBlock}
                    <div class="field">
                      <label class="check">
                        <input
                          type="checkbox"
                          checked={logoBytes !== null}
                          onchange={(event) => {
                            if (!event.currentTarget.checked) clearLogo();
                            else logoInput?.click();
                          }}
                        />
                        <span>
                          <strong>Show a logo</strong>
                          <span class="check-note">
                            A picture of your own, under the signature. {logoName || 'PNG or JPEG.'}
                          </span>
                        </span>
                      </label>
                      <input
                        bind:this={logoInput}
                        class="input"
                        type="file"
                        accept="image/png,image/jpeg"
                        hidden
                        onchange={(event) => void takeLogo(event.currentTarget.files?.[0])}
                      />
                    </div>

                    {#if logoError}
                      <div class="notice bad">{logoError}</div>
                    {/if}

                    {#if fontError}
                      <div class="notice bad">{fontError}</div>
                    {/if}

                    {#if blockPreview && !blockPreview.fits}
                      <div class="notice warn">
                        <strong>More text here than the block can hold.</strong>
                        Widen the block or shorten the reason, or the text is cut off.
                      </div>
                    {/if}

                    {#if collisions.length > 0}
                      <div class="notice warn">
                        <strong>This lands on something already on the page.</strong>
                        It would cover {collisions.map(nameOf).join(', ')}, which validators flag.
                        Move clear of the outlined areas, or leave it if you mean it.<Info
                          >The signature stays valid, but an overlapping annotation is how a document
                          is made to show one thing while being signed as another, and the check
                          cannot tell your placement from it.</Info
                        >
                      </div>
                    {/if}

                    {#if blockUnsupported.length > 0}
                      <div class="notice warn">
                        <strong>Some characters cannot be drawn in the block.</strong>
                        <code translate="no">{blockUnsupported.join(' ')}</code> come out as empty boxes. They still go
                        into the signature as typed.
                      </div>
                    {/if}
                  {/if}
                {/if}
              {/if}
            {/if}

          </div>

          <div class="flow-panel">
            <h2 class="panel-title">
              5 · Add a timestamp<Info
                >{#if wantCertificate && identity}
                  An independent authority dates your signature, so its time does not rest on this
                  computer's clock. It says nothing about who you are.
                {:else}
                  An independent authority records that this exact file existed at a particular
                  time. It records nothing about who made it.
                {/if}</Info
              >
              <span class="panel-optional">Optional</span>
            </h2>

            <div class="field timestamp-field">
              <label class="check">
                <input type="checkbox" bind:checked={wantTimestamp} />
                <span><strong>Add a timestamp</strong></span>
              </label>
            </div>

            {#if wantTimestamp}
              <!--
                One choice on screen; what it means, in the ⓘ beside it. The default answers for
                almost everyone, so the explanation is there for those who change it.
              -->
              <div class="field select-row">
                <select id="tsa-choice" class="input" aria-label="Timestamp authority" bind:value={choice}>
                  <option value={AUTOMATIC}>Automatic (recommended)</option>
                  {#each STANDINGS as standing}
                    <optgroup label={standing.label}>
                      {#each AUTHORITIES.filter(standing.has) as option}
                        <option value={option.id}>{option.name}</option>
                      {/each}
                    </optgroup>
                  {/each}
                  <option value={CUSTOM}>Your own authority…</option>
                </select>
                <Info label="About the timestamp authority"
                  >{#if choice === AUTOMATIC}
                    Asks {automaticOrder()
                      .map((a) => a.signedBy)
                      .join(', then ')} in turn, and stops at the first that answers. Each is qualified
                    (eIDAS) and recognised by Acrobat.
                  {:else if authority}
                    {summary(authority)} {authority.note}
                  {:else}
                    Any RFC 3161 authority, if it allows requests from a web page.
                  {/if}
                  The authority only dates the file: it neither issues nor checks the certificate you
                  sign with.</Info
                >
              </div>

              {#if useCustom}
                <div class="field">
                  <label for="tsa-url">Timestamp authority address</label>
                  <input
                    id="tsa-url"
                    class="input"
                    type="url"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="https://tsa.example.org/tsr"
                    bind:value={customUrl}
                  />
                  <p class="field-note">
                    Many authorities refuse requests from a web page; if one fails, that is usually
                    why.
                  </p>
                </div>
              {:else if authority && !authority.adobeTrusted}
                <div class="notice">
                  Acrobat will call this timestamp of unknown origin. It is still real, and checkable
                  with {authority.signedBy}'s published certificate.
                </div>
              {/if}

              {#if !(saved && stamped)}
                <!--
                  The one request that leaves for another site. The limit stays on screen as one
                  sentence; every address it could go to is a click away, before anything is sent.
                -->
                <p class="field-note">
                  Sends a 32-byte digest to {candidates && candidates.length > 1
                    ? 'one timestamp authority at a time'
                    : 'the timestamp authority'} — never the document.
                </p>
                <details class="explain">
                  <summary>What is sent, and where</summary>
                  <div>
                    <span class="outgoing-list">
                      <span>
                        <strong>What goes:</strong>
                        32 bytes — the SHA-256 of
                        {wantCertificate && identity ? 'your signature' : 'the finished PDF'}
                      </span>
                      <span><strong>What does not:</strong> the document, your name, the signature</span>
                      <span
                        ><strong>Where:</strong>
                        {#if candidates}
                          {#each candidates as candidate, index}{index ? ', then ' : ''}<code
                              >{candidate.url}</code
                            >{/each}{#if candidates.length > 1}{' '}— each only if the one before does
                            not answer{/if}
                        {:else}
                          <code translate="no">nowhere — the address above is not valid</code>
                        {/if}</span
                      >
                    </span>
                    A timestamp cannot work without it: somebody independent has to see the file's
                    fingerprint and sign it. A digest cannot be turned back into the file, so the
                    authority learns that something existed, not what.{#if candidates && candidates.length > 1}{' '}Each
                      authority is sent the same 32 bytes, and none is asked once one has answered.{/if}
                  </div>
                </details>
              {/if}

              {#if customError}
                <div class="notice bad">{customError}</div>
              {/if}
            {/if}

            {#if saveError}
              <div class="notice bad">{saveError}</div>
            {:else if saved}
              {#if timestampError}
                <div class="notice bad">
                  <strong>Saved, without a timestamp.</strong>
                  {timestampError}
                  {wantCertificate && identity
                    ? 'The signature is unaffected; only the independent time is missing.'
                    : 'The PDF was written anyway.'}
                </div>
              {:else if stamped && wantCertificate && identity}
                <div class="notice ok">
                  <strong>Saved, signed and timestamped.</strong>
                  {answeredBy?.name} dates the signature to
                  <strong>{stamped.time.toISOString().replace('T', ' ').replace('.000Z', ' UTC')}</strong>.
                  {#if sent}
                    <span class="outgoing-list">
                      {#if passedOver.length}
                        <span
                          ><strong>Passed over:</strong>
                          {passedOver.map((p) => p.name).join(', ')} — did not answer</span
                        >
                      {/if}
                      <span><strong>Sent:</strong> <code translate="no">{groupHex(sent.digestHex)}</code></span>
                      <span><strong>To:</strong> <code translate="no">{sent.url}</code></span>
                    </span>
                  {/if}
                </div>
              {:else if saved && wantCertificate && identity}
                <div class="notice ok">
                  <strong>Saved, and signed.</strong>
                  Its time is this computer's clock, checked by nobody.
                </div>
              {:else if stamped}
                <div class="notice ok">
                  <strong>Saved, and timestamped.</strong>
                  {answeredBy?.name} states that this exact file existed at
                  <strong>{stamped.time.toISOString().replace('T', ' ').replace('.000Z', ' UTC')}</strong>.
                  Nothing about who made it.
                  {#if sent}
                    <span class="outgoing-list">
                      {#if passedOver.length}
                        <span
                          ><strong>Passed over:</strong>
                          {passedOver.map((p) => p.name).join(', ')} — did not answer</span
                        >
                      {/if}
                      <span><strong>Sent:</strong> <code translate="no">{groupHex(sent.digestHex)}</code></span>
                      <span><strong>To:</strong> <code translate="no">{sent.url}</code></span>
                    </span>
                  {/if}
                </div>
              {:else}
                <div class="notice ok">
                  <strong>Saved.</strong>
                  A copy; the original is untouched.
                </div>
              {/if}

              <!-- The level of what was saved, read back from the saved bytes (`finish`). -->
              {#if produced?.kind === 'signed'}
                <SignatureLevel qualified={produced.qualified} onQualifiedDevice={false}>
                  Read back from the saved file. Made with a key file, so it cannot be a qualified
                  signature.
                </SignatureLevel>
                <div class="notice">
                  <strong>If someone else signs next,</strong> send them this file and ask them to add their
                  signature to it: not to print it, or save it again from another program.<Info
                    >Your signature matches these exact bytes. Signing software adds a signature at the end and
                    leaves them alone. Printing, merging, compressing or editing writes the file anew, and
                    your signature then no longer matches it.</Info
                  >
                </div>
              {:else if produced?.kind === 'none'}
                <SignatureLevel certificate={false}>
                  {#if signature}The picture on it proves nothing about who put it there.{/if}
                </SignatureLevel>
              {:else if produced?.kind === 'unreadable'}
                <div class="notice bad">
                  <strong>The saved file does not read back as signed.</strong>
                  {produced.detail} Do not rely on it; sign again.
                </div>
              {/if}
              <SupportLink />
            {/if}

            {#if opened && !addsSomething && !sealed}
              <p class="field-note">Add a signature image, a certificate or a timestamp to save.</p>
            {:else if blockWithoutPicture}
              <p class="field-note">
                A visible certificate signature shows your signature image: bring one in at step 2,
                or choose Invisible.
              </p>
            {/if}

            <div class="action-group save-actions">
              <button
                class="button dark small"
                type="button"
                disabled={!ready || saving}
                onclick={() => void save()}
              >
                <Fresh text={saving
                  ? sent && !stamped
                    ? `Asking ${sent.authority}…`
                    : 'Writing…'
                  : wantCertificate && wantTimestamp
                    ? 'Sign, timestamp and save'
                    : wantCertificate
                      ? 'Sign with the certificate and save'
                      : wantTimestamp
                        ? 'Timestamp and save'
                        : 'Save signed PDF'} />
              </button>
            </div>
          </div>
        {/if}

        <!--
          What a certificate signature does and does not establish. The
          picture's own limit sits in step 2, beside the picture.
        -->
        {#if wantCertificate && identity}
          <div class="notice">
            <strong>Your certificate signs this exact file.</strong> If it is changed later, PDF
            readers will show it. This page does not check who <span translate="no">{identity.subject}</span> is.<Info
              >Whether to trust the certificate is for the reader's PDF software to decide, against
              the trust list of the framework it was issued under. The signature also carries no
              proof that <span translate="no">{identity.issuer}</span> had not withdrawn the certificate when you signed: a reader
              can ask today, but after {identity.validTo.toISOString().slice(0, 10)} perhaps not.</Info
            >
          </div>
        {/if}
      </div>
    </div>
  </div>
</section>
