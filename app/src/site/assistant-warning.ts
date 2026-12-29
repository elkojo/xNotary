/**
 * What somebody must know before they use xNotary through an AI assistant: the site never gets
 * the document, but a chat does. Said on /ai/ and by the hosted guide (mcp/), in the same words.
 */
import type { Lang } from './lang.svelte';

export const ASSISTANT_WARNING: Readonly<Record<Lang, string>> = {
  en:
    'Do not put the document itself into a chat: the company that runs the assistant would receive it. ' +
    'xNotary never needs it there. Open it on xNotary.digital instead, where it stays on your device. ' +
    'Never tell an assistant a password, a PIN or a code from your phone.',
  cs:
    'Samotný dokument do chatu nevkládejte: dostala by ho firma, která asistenta provozuje. ' +
    'xNotary ho tam nikdy nepotřebuje. Otevřete ho raději na xNotary.digital, kde zůstane ve vašem zařízení. ' +
    'Asistentovi nikdy neříkejte heslo, PIN ani kód z telefonu.',
};
