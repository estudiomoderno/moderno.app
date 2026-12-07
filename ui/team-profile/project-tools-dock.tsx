import { Tabs } from '@base-ui/react/tabs';
import { projectToolIcons, type ProjectTool, type ProjectTools } from './project-tool-icons';

const toolGroups = [
  ['planos', 'tareas'],
  ['listas', 'fin'],
  ['obra', 'diario'],
  ['notas', 'archivos'],
  ['conversaciones'],
] as const;

export function ProjectToolsDock({ section, tools }: ProjectTools) {
  const available = new Map(tools.map(tool => [tool.key, tool]));
  const groups = toolGroups.filter(group => group.some(key => available.has(key)));
  const selected = tools.some(tool => tool.key === section) ? section : null;

  function button(tool: ProjectTool, column: number, row: number) {
    const Icon = projectToolIcons[tool.key];
    return (
      <Tabs.Tab key={tool.key} value={tool.key} id={'project-tab-' + tool.key}
        className="workbench-tool" style={{ gridColumn: column, gridRow: row }}
        aria-label={tool.label} aria-controls="project-tab-panel" aria-expanded={tool.expanded}
        aria-description={tool.unread ? tool.unread + ' sin leer' : undefined}
        onClick={tool.key === 'planos' && selected === 'planos' ? tool.open : undefined}>
        <Icon aria-hidden="true" size={19} strokeWidth={1.65} />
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
      <Tabs.List className="workbench-dock" aria-label="Herramientas del proyecto"
        style={{ gridTemplateColumns: `repeat(${groups.length}, var(--project-dock-tile))` }}>
        {groups.slice(1).map((group, index) => (
          <span key={group[0]} className="workbench-divider" aria-hidden="true" style={{ gridColumn: index + 2 }} />
        ))}
        {[0, 1].flatMap(row => groups.map((group, column) => {
          const key = group[row];
          const tool = key && available.get(key);
          return tool ? button(tool, column + 1, row + 1) : null;
        }))}
      </Tabs.List>
    </Tabs.Root>
  );
}
