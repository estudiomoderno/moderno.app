import { Tabs } from '@base-ui/react/tabs';
import type { CSSProperties } from 'react';
import type { ProjectTool, ProjectTools } from './project-tool-icons';

const toolGroups = [
  ['planos', 'obra', 'diario'],
  ['tareas', 'listas'],
  ['fin', 'notas', 'conversaciones', 'archivos'],
] as const;

function ToolIcon({ name, active = false }: { name: ProjectTool['key'] | 'compartir'; active?: boolean }) {
  const source = `/brand/project-tool-icons/${name}-${active ? 'activo' : 'inactivo'}.svg`;
  return (
    <span className="workbench-icon" aria-hidden="true"
      style={{ '--workbench-icon-source': `url("${source}")` } as CSSProperties}>
      <img src={source} width={19} height={19} alt="" draggable={false} />
    </span>
  );
}

export function ProjectToolsDock({ section, tools }: ProjectTools) {
  const available = new Map(tools.map(tool => [tool.key, tool]));
  const groups = toolGroups.map(group => group
    .map(key => available.get(key))
    .filter((tool): tool is ProjectTool => tool !== undefined))
    .filter(group => group.length > 0);
  const selected = tools.some(tool => tool.key === section) ? section : null;

  function button(tool: ProjectTool) {
    const active = tool.key === selected;
    const reopen = active && (tool.key === 'planos' || tool.key === 'listas');
    return (
      <Tabs.Tab key={tool.key} value={tool.key} id={'project-tab-' + tool.key}
        className="workbench-tool"
        aria-label={tool.label} aria-controls="project-tab-panel" aria-expanded={tool.expanded}
        aria-description={tool.unread ? tool.unread + ' sin leer' : undefined}
        onClick={reopen ? tool.open : undefined}>
        <ToolIcon name={tool.key} active={active} />
        {!!tool.unread && <span className="workbench-unread" aria-hidden="true" />}
        <span className="workbench-tooltip" aria-hidden="true">{tool.label}</span>
      </Tabs.Tab>
    );
  }

  return (
    <div className="workbench-dock">
      <Tabs.Root value={selected} onValueChange={(key, event) => {
        // The selected tool changes only after the existing navigation guards accept it.
        event.cancel();
        available.get(key as ProjectTool['key'])?.open();
      }}>
        <Tabs.List className="workbench-tools" aria-label="Herramientas del proyecto">
          {groups.map(group => (
            <div className="workbench-group" key={group[0].key}>{group.map(button)}</div>
          ))}
        </Tabs.List>
      </Tabs.Root>
      <div className="workbench-share">
        <button className="workbench-tool" type="button" aria-label="Compartir" disabled>
          <ToolIcon name="compartir" />
        </button>
        <span className="workbench-tooltip" aria-hidden="true">Compartir</span>
      </div>
    </div>
  );
}
