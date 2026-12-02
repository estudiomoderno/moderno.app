import { useId } from 'react';
import { Button } from '../vendor/reui/button';
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem,
  ComboboxList, ComboboxTrigger, ComboboxValue,
} from '../vendor/reui/combobox';
import { Field, FieldLabel } from '../vendor/reui/field';
import { Item, ItemContent, ItemDescription, ItemTitle } from './files/item';
import type { Project } from './types';

const noProject = { id: '', name: 'Sin proyecto', title: 'Sin proyecto', reference: '' };
type ProjectOption = Pick<Project, 'id' | 'name' | 'title' | 'reference'>;

/* Adaptation of @reui/c-combobox-16 with a single stored project ID. */
export function ProjectChoice({ projects, value, onChange, container }: {
  projects: Project[]; value: string; onChange: (id: string) => void; container: HTMLElement;
}) {
  const id = useId();
  return (
    <Field>
      <FieldLabel id={id + '-label'} htmlFor={id}>Proyecto</FieldLabel>
      <Combobox<ProjectOption> items={[noProject, ...projects]} value={value ? projects.find(project => project.id === value) ?? null : noProject}
        onValueChange={project => { if (project) onChange(project.id); }}
        itemToStringLabel={project => project.name} itemToStringValue={project => project.id}
        isItemEqualToValue={(project, selected) => project.id === selected.id} autoHighlight>
        <ComboboxTrigger id={id} aria-labelledby={id + '-label'} render={<Button type="button" variant="outline"
          className="h-auto min-h-8 w-full justify-between text-start font-normal whitespace-normal" />}>
          <ComboboxValue>{(project: ProjectOption | null) => <span className="min-w-0 wrap-anywhere">{project?.name ?? 'Selecciona un proyecto'}</span>}</ComboboxValue>
        </ComboboxTrigger>
        <ComboboxContent container={container} aria-label="Elegir proyecto"
          className="min-w-0 max-w-[min(var(--anchor-width),var(--available-width))]">
          <ComboboxInput aria-label="Buscar proyecto" placeholder="Código o nombre…" showTrigger={false} />
          <ComboboxEmpty>No se encontraron proyectos.</ComboboxEmpty>
          <ComboboxList>
            {(project: ProjectOption) => (
              <ComboboxItem key={project.id} value={project} aria-label={project.name}>
                <Item size="xs" className="min-w-0 p-0">
                  <ItemContent className="min-w-0 wrap-anywhere">
                    <ItemTitle className="line-clamp-none w-auto whitespace-normal wrap-anywhere">{project.title || project.name}</ItemTitle>
                    {project.reference && <ItemDescription>{project.reference}</ItemDescription>}
                  </ItemContent>
                </Item>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
}
