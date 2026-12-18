import { Tabs } from '@base-ui/react/tabs';
import { projectToolIcons, type ProjectTool, type ProjectTools } from './project-tool-icons';

const toolGroups = [
  ['planos', 'obra', 'diario'],
  ['tareas', 'listas'],
  ['fin', 'notas', 'conversaciones', 'archivos'],
] as const;

const toolsWithSuppliedIcons = new Set<ProjectTool['key']>([
  'planos', 'obra', 'diario', 'tareas', 'listas', 'notas', 'conversaciones', 'archivos',
]);

export function ProjectToolsDock({ section, tools }: ProjectTools) {
  const available = new Map(tools.map(tool => [tool.key, tool]));
  const groups = toolGroups.map(group => group
    .map(key => available.get(key))
    .filter((tool): tool is ProjectTool => tool !== undefined))
    .filter(group => group.length > 0);
  const selected = tools.some(tool => tool.key === section) ? section : null;

  function button(tool: ProjectTool) {
    const Icon = projectToolIcons[tool.key];
    const suppliedIcon = toolsWithSuppliedIcons.has(tool.key);
    const reopen = tool.key === selected && (tool.key === 'planos' || tool.key === 'listas');
    return (
      <Tabs.Tab key={tool.key} value={tool.key} id={'project-tab-' + tool.key}
        className="workbench-tool"
        aria-label={tool.label} aria-controls="project-tab-panel" aria-expanded={tool.expanded}
        aria-description={tool.unread ? tool.unread + ' sin leer' : undefined}
        onClick={reopen ? tool.open : undefined}>
        {suppliedIcon
          ? <img className="workbench-icon" src={`/brand/project-tool-icons/${tool.key}.svg`} width={19} height={19}
              alt="" aria-hidden="true" draggable={false} />
          : <Icon aria-hidden="true" size={19} strokeWidth={1.65} />}
        {!!tool.unread && <span className="workbench-unread" aria-hidden="true" />}
        <span className="workbench-tooltip" aria-hidden="true">{tool.label}</span>
      </Tabs.Tab>
    );
  }

  return (
    <Tabs.Root value={selected} onValueChange={(key, event) => {
      // The selected tool changes only after the existing navigation guards accept it.
      event.cancel();
      available.get(key as ProjectTool['key'])?.open();
    }}>
      <Tabs.List className="workbench-dock" aria-label="Herramientas del proyecto">
        {groups.map(group => (
          <div className="workbench-group" key={group[0].key}>{group.map(button)}</div>
        ))}
      </Tabs.List>
    </Tabs.Root>
  );
}
