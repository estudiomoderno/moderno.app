import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license || /[\r\n"\\]/.test(license)) throw Error('Se necesita la licencia de ReUI Pro del entorno.');

function original(url, name, file, hash, licensed = false) {
  const registry = JSON.parse(execFileSync('curl', [
    '--fail', '--silent', '--show-error', '--location', '--proto-redir', '=https', '--max-time', '30',
    ...(licensed ? ['--config', '-'] : []), url,
  ], { encoding: 'utf8', input: licensed ? `header = "Authorization: Bearer ${license}"\n` : undefined }));
  const source = registry.files?.find(entry => entry.path === file)?.content;
  if (registry.name !== name || !source || createHash('sha256').update(source).digest('hex') !== hash) {
    throw Error('Cambió el código original de ' + name);
  }
  return source;
}

const empty = original('https://ui.shadcn.com/r/styles/base-nova/empty.json', 'empty', 'registry/base-nova/ui/empty.tsx',
  '5cac88b6f80f40cf4aa5e4c3d5a6810f43e132a24032d1c55a7aecdae446cf15');
const block = original('https://reui.io/r/base-nova/empty-state-14.json', 'empty-state-14', 'empty-state.tsx',
  '6c2b645bf74ff8b59c2564399f873b1eee5296ac722a288661784aa9c89b990c', true)
  .replace('@/components/ui/empty', './empty')
  .replace(/@\/components\/(?:ui|reui)\//g, '../../vendor/reui/')
  .replace('import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"', 'import { Building2Icon, InfoIcon } from "lucide-react"')
  .replace(/<IconPlaceholder\s+lucide="(Building2Icon|InfoIcon)"[\s\S]*?className=/g, '<$1 className=')
  .replace('function EmptyState()', 'function TeamUpgrade({ onPlans, container }: { onPlans: () => void; container?: HTMLElement })')
  .replaceAll('organizations-heading', 'team-upgrade-heading')
  .replace('aria-labelledby="team-upgrade-heading"', 'aria-labelledby="team-upgrade-heading" data-team-upgrade')
  .replace('          Organizations\n', '          Trabajo en equipo\n')
  .replace('aria-label="Organizations setup"', 'aria-label="Planes para equipos"')
  .replace('                    Enable organizations', '                    Incorpora a tu equipo')
  .replace(/Enable your users to create organizations, manage team\s+members, and control access with role-based permissions\./,
    'Con el plan Estudio puedes trabajar con hasta tres usuarios y gestionar sus permisos desde Team.')
  .replace('<Button type="button">Enable organizations</Button>', '<Button type="button" onClick={onPlans}>Ver planes</Button>')
  .replace('<a\n                    href="#organizations-docs"', '<button\n                    type="button"\n                    onClick={onPlans}')
  .replace('Learn more about{" "}', 'Consulta los planes para{" "}')
  .replace('>Organizations</span>', '>equipos</span>')
  .replace('<TooltipContent side=', '<TooltipContent container={container} side=')
  .replace(/Organizations group users, teams, roles, and permissions under\s+one account boundary\./,
    'Consulta los usuarios incluidos en cada plan antes de elegir.');

const folder = new URL('./licensed/team-upgrade/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
await writeFile(new URL('empty.tsx', folder), empty, { mode: 0o600 });
await writeFile(new URL('team-upgrade.tsx', folder), block, { mode: 0o600 });
