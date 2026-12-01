import { CheckIcon, XIcon } from 'lucide-react';
import type { Editor } from '@tiptap/react';
import { Badge } from '../../vendor/reui/badge';
import { Button } from '../../vendor/reui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '../files/item';
import { ChangeNavigator } from './change-navigator';
import { useRichTextChanges, useRichTextChangesPosition } from './rich-text-changes';

export function Review({ editor, author }: { editor: Editor | null; author: string }) {
  const { changes, activeId } = useRichTextChanges(editor);
  const position = useRichTextChangesPosition(editor);
  const reveal = (id: string) => editor?.chain().focus().selectChange(id).scrollIntoView().run();
  return <section className="border-b px-4 py-2" aria-label="Revisión de cambios">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Badge variant="outline">Sugerencias de texto</Badge>
      <ChangeNavigator editor={editor} position={position} onReveal={reveal} />
    </div>
    {!!changes.length && <ul className="mt-1 max-h-52 overflow-auto">
      {changes.map(change => <li key={change.id}>
        <Item size="sm" className={change.id === activeId ? 'bg-muted' : 'hover:bg-muted/50'}>
          <ItemContent>
            <ItemTitle><Button size="xs" variant="ghost" onClick={() => reveal(change.id)}>{author || 'Tu edición'}</Button></ItemTitle>
            <ItemDescription className="flex flex-wrap gap-2 break-all">
              {change.deleted && <del>{change.deleted}</del>}
              {change.inserted && <ins>{change.inserted}</ins>}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button size="icon-xs" variant="ghost" aria-label="Aceptar sugerencia" onClick={() => editor?.commands.acceptChange(change.id)}><CheckIcon /></Button>
            <Button size="icon-xs" variant="ghost" aria-label="Rechazar sugerencia" onClick={() => editor?.commands.rejectChange(change.id)}><XIcon /></Button>
          </ItemActions>
        </Item>
      </li>)}
    </ul>}
  </section>;
}
