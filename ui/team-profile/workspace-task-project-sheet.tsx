import { useId, useState } from 'react';
import { RelaySheet } from './licensed/relay-sheet';
import { Field, FieldLabel } from './vendor/reui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './vendor/reui/select';

type ProjectOption = { value: string; label: string };

export function WorkspaceTaskProjectSheet({ container, projects, onClose, onContinue }: {
  container: HTMLElement;
  projects: ProjectOption[];
  onClose: () => void;
  onContinue: (projectId: string) => void;
}) {
  const formId = useId();
  const [projectId, setProjectId] = useState(projects[0]?.value || '');
  return <RelaySheet title="Nueva tarea" formId={formId} container={container} fullScreenMobile
    onClose={onClose} onSubmit={() => onContinue(projectId)} submitLabel="Continuar" disabled={!projectId}>
    <Field>
      <FieldLabel htmlFor={formId + '-project'}>Proyecto</FieldLabel>
      <Select items={projects} value={projectId} onValueChange={value => { if (value) setProjectId(value); }}>
        <SelectTrigger id={formId + '-project'} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent alignItemWithTrigger={false} container={container}>
          {projects.map(project => <SelectItem key={project.value} value={project.value}>{project.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  </RelaySheet>;
}
