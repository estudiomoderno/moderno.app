import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const hashes = {
  'ai-chat.tsx':'8b2838e229eb2504fc6eda05a0a3c2e2602d12fe09d9f24a2e3c5f7b53564632',
  'answer-parts.tsx':'8c9938002b7ae2b760bf3edf9b09be0309a328481d0390a2c3a7e8c3fcf2e13e',
  'chat-history.tsx':'65404719181bc6fe5aa08bdf2ed020d80a78102621a6a3e6032468e28944e9b9',
  'chat-starters.tsx':'ec4a1b7cc4cee3e13d3b41f5f001dd06138b942dcdcff0e806e824a3c7d6614f',
  'chat-thread.tsx':'3fd37908902d03b6c13fef7a04db79eef76898915a2a95047e386dfb9fe3720d',
  'composer.tsx':'5762befba8c6db1093619a465f80a14140c4b0c81567bc67d436d3307ee731ea',
  'context-chips.tsx':'becdb34b2270383806c9006c58623adaf82ffa9df197a5ddbca98f1dececbd93',
  'data.tsx':'75eadebab684336416b3e3b97f14b781f8804a49fd9b967749f335d1d1b47f29',
  'icons.tsx':'7bd4ab487daefe607ecc300a299f01b9aa2514660446c8379d4f5d6d9f2e6764',
  'reveal.ts':'b34eb5ae73c614be6814ce3ca6bff86d2975934d274e3d176a93ce846f4a1584',
  'scroll-region.ts':'31ae10d42e15b61580cb5bfef688a9f0ae4d7b0c142ca019635d7294b607cbfd',
  'window-header.tsx':'d6de234a6e1fd7899f74d558b2e2444dd9e640111108e903a865c727dcf23f94',
  'window-motion.ts':'5916113944d46a421b40e8989446dd6991cf63fdd91d26c0a3eef7d8eb4f0daf',
};

function section(source,start,end,replacement='') {
  const from=source.indexOf(start),to=source.indexOf(end,from+start.length);
  if(from<0||to<0)throw Error('Cambió la estructura del bloque ai-chat-13: '+start);
  return source.slice(0,from)+replacement+source.slice(to);
}

const copy = {
  'Try Asking':'Prueba a pedirle', 'New Chat':'Nueva conversación', 'New chat':'Nueva conversación',
  'Chat history':'Historial', 'Delete Chat':'Eliminar conversación', 'Delete Chat?':'¿Eliminar la conversación?',
  'Answers from {PAGE_NAME} and what you attach.':'Conversación sobre {PAGE_NAME}.',
  'and its replies leave your history.':'y sus respuestas se eliminarán de tu historial.', 'Delete chat':'Eliminar conversación', 'Expand chat':'Expandir chat',
  'Collapse':'Reducir', 'Expand':'Expandir', 'Restore chat':'Restaurar chat', 'Minimize chat':'Plegar chat', 'Restore':'Restaurar',
  'Minimize':'Plegar', 'End chat':'Cerrar conversación', 'Chat deleted':'Conversación eliminada', 'Undo':'Deshacer',
  'Replying':'Respondiendo', 'New Reply':'Nueva respuesta', 'Ask a question':'Escribe un mensaje',
  'Attach context':'Añadir contexto', 'Attached context':'Contexto adjunto', 'Send question':'Enviar mensaje',
  '\n                Stop\n':'\n                Detener\n', '\n                  Send\n':'\n                  Enviar\n',
  'Helpful':'Útil', 'Not helpful':'Poco útil', 'Glad that helped.':'Gracias por tu valoración.',
  'Thanks, noted.':'Gracias por tu valoración.', 'Reply stopped':'Respuesta detenida', 'Response ready':'Respuesta lista',
  'Conversation':'Conversación', 'Copy answer':'Copiar respuesta', 'Copy code':'Copiar código', 'Copied':'Copiado',
  'Copy':'Copiar', 'Context':'Contexto', 'All':'Todas', 'Pinned':'Fijadas', 'Today':'Hoy', 'Yesterday':'Ayer',
  'Earlier':'Anteriores', 'Today and earlier':'Recientes', 'All chats':'Todas', 'No chats yet':'Aún no hay conversaciones',
  'No pinned chats':'Aún no hay conversaciones fijadas', 'Cancel':'Cancelar', '>Delete<':'>Eliminar<',
  'Pin ${title}':'Fijar ${title}', 'Delete ${title}':'Eliminar ${title}',
};

// Translate complete strings and JSX copy. Imported identifiers and style classes stay intact.
const copySource=source=>Object.entries(copy).reduce((text,[old,value])=>{
  if(old.includes('\n')||old.startsWith('>')||old.includes('${'))return text.replaceAll(old,value);
  return text.replaceAll('"'+old+'"','"'+value+'"').replaceAll('>'+old+'<','>'+value+'<')
    .split('\n').map(line=>line.trim()===old?line.replace(old,value):line).join('\n');
},source);

function adaptData(source) {
  source=section(source,'export const ORG_NAME','export type SourceRecord',`export const PAGE_NAME = "Página actual"
export const ASSISTANT_NAME = "Secretario"
export const LAUNCHER_LABEL = "Secretario"
export const COMPOSER_PLACEHOLDER = "Escribe un mensaje…"
export const FOOTNOTE = "Moderno AI se puede equivocar. Los datos del área de trabajo no se utilizan para entrenar modelos."
export const GREETING = { title: "¿En qué puedo ayudarte?", lead: "Abre una sección o consulta el proyecto que tienes abierto." }

`);
  source=section(source,'  {\n    id: "incident"','export const DEFAULT_SOURCES',']\n\n');
  source=section(source,'export const STARTERS','export type TableColumn',
    'export const STARTERS = ["Abre Tareas", "Abre el Calendario", "Abre Agenda", "Abre Proyectos"]\n\n');
  source=source.slice(0,source.indexOf('const LATENCY_ANSWER'));
  return source.replace('hint: "The page you have open"','hint: "La página que tienes abierta"')
    .replace('  lead: string\n','  lead: string\n  actions?: { label: string; run: () => void }[]\n');
}

function adaptChat(source) {
  for(const line of ['  composeReply,','  NEW_THREAD_ID,','  readingLabel,','  THREADS,','  type AnswerBody,','  type TurnRecord,',
    'import { PageBody } from "./page-body"','import { highlightCode } from "@/components/reui/code-block/code-block-highlight"'])
    source=source.replace(line+'\n','');
  source=section(source,'/** The beat between a send','/** Breathing room');
  source=section(source,'type PendingReply = {','/** Escape is the chat');
  source=section(source,'/** Marks the last question','  /** The answer currently typing',`export function AiChat({ session }: { session: SecretaryCornerSession }) {
  const { threads, activeId, draft, pending, carryFromHome, navigation } = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const [open, setOpen] = useState(carryFromHome)
  const [expanded, setExpanded] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [sources, setSources] = useState<string[]>(DEFAULT_SOURCES)
  const newestAnswer = useRef<string | null>(null)

`);
  source=source.replace('  /** Counts replies, so the fallback lines take turns. */\n  const replyCount = useRef(0)\n','');
  source=section(source,'  // The beat before an answer.','  // The settle waits',`  useEffect(() => {
    if (carryFromHome) {
      setOpen(true)
      setMinimized(false)
    }
  }, [navigation, carryFromHome])

  useEffect(() => {
    const latest = lastTurn?.kind === "answer" ? lastTurn.id : null
    if (latest === newestAnswer.current) return
    const mayReveal = latest && !hidden && newestAnswer.current !== null
    newestAnswer.current = latest
    if (mayReveal) setArrivingId(latest)
  }, [lastTurn, hidden])

`);
  source=section(source,'  /** Drops whatever is in flight:', '  function newChat()',`  function stop() {
    session.stop()
    setArrivingId(null)
  }

  function send(text: string) {
    if (streaming) return
    setReadyId(null)
    void session.send(text, sources)
  }

  function startFresh() {
    stop()
    session.newChat()
    setSources(DEFAULT_SOURCES)
  }

`);
  source=source.replace('newestAnswer.current !== null','!pending')
    .replace('}, [lastTurn, hidden])','}, [lastTurn, hidden, pending])')
    .replace('  const serial = useRef(0)\n','')
    .replace(/  \/\*\* Monotonic counter[^\n]*\*\/\n/,'')
    .replace(/\x60th_\$\{\+\+serial.current\}\x60/g,'crypto.randomUUID()')
    .replace('      setPending(null)\n','')
    .replace('const focused = document.activeElement','const focused = (panel?.getRootNode() as ShadowRoot | undefined)?.activeElement ?? document.activeElement')
    .replace('      <div className="bg-background text-foreground relative flex h-svh w-full flex-col">\n        <PageBody />','      <div className="contents">')
    .replace('onValueChange={setDraft}','onValueChange={session.setDraft}')
    .replaceAll('setThreads(', 'session.setThreads(').replaceAll('setActiveId(', 'session.setActiveId(')
    .replaceAll('at: "Now"','at: "Ahora"');
  return source.replace('useRef, useState }','useRef, useState, useSyncExternalStore }')
    .replace('import { cn }', 'import type { SecretaryCornerSession } from "@/secretary-corner-entry"\nimport { cn }');
}

function adaptThread(source) {
  // A real action or source uses the same ReUI follow-up row as a suggested question.
  source=section(source,'          {view.code ? (','          {turn.draft && view.draft ? (')
    .replace('  CodePart,\n','')
    .replace(/^  const codeStreaming[^\n]*\n/m,'');
  return source
    .replace('{newest && !arriving && landed > 0 ? (','{!arriving && (Boolean(turn.actions?.length) || newest && landed > 0) ? (')
    .replace('{followUps.slice(0, landed).map((prompt) => (',`{[
            ...(turn.actions ?? []),
            ...(newest ? followUps.slice(0, landed).map(label => ({ label, run: () => onSend(label) })) : []),
          ].map(({ label, run }, index) => (`)
    .replace('key={prompt}', 'key={index}').replace('onClick={() => onSend(prompt)}','onClick={run}')
    .replace('{prompt}</span>', '{label}</span>');
}

export async function writeCornerSources(destination,cwd) {
  await mkdir(destination,{recursive:true});
  for(const [file,hash] of Object.entries(hashes)){
    let source=await readFile(join(cwd,'vendor/ai-chat-13/components',file),'utf8');
    if(createHash('sha256').update(source).digest('hex')!==hash)throw Error('El registro oficial de ai-chat-13 ha cambiado: '+file);
    if(file==='ai-chat.tsx')source=adaptChat(source);
    if(file==='data.tsx')source=adaptData(source);
    if(file==='chat-thread.tsx')source=adaptThread(source);
    if(file==='answer-parts.tsx'){
      source=section(source,'import {\n  CodeBlock,','import { cn }');
      source=section(source,'export const CodePart =','export function DraftPart');
    }
    await writeFile(join(destination,file),copySource(source));
  }
}
