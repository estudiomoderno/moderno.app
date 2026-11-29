import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const sourceHashes = {
  'page.tsx': '28ba42836ffefa5b2212a52776ed60622fed0894b663d1a6956ac3bfc66e5013',
  'components/data.tsx': 'bb5fc20ef411a4c92374673bf10ddf284665d0ac496dffe2cacbb858beee1663',
  'components/onboarding-header.tsx': '5cb19a7ef4878480863614a7eb1c83424ea8b6e13b44db0555627fdd52de9b0f',
  'components/onboarding-logo.tsx': '137b5f7d85f7afa4899e962cd2d9d6b14e0fed823ef31c4ce992e44f1c21385e',
  'components/onboarding-stepper.tsx': '5edfb779bf95a5b9a753b351de57996c7545af66779a51f6a4010fef8ecf16ca',
  'components/onboarding.tsx': '01ee767c43c501b2d207078d4e4063dd48b75c4c7c1b22175d4013c6e3e563b9',
};

function replaceSection(source, start, end, replacement = '') {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error('No se encontró una sección de onboarding-7: ' + start);
  return source.slice(0, from) + replacement + source.slice(to);
}

function translate(source, copy) {
  for (const [original, translation] of Object.entries(copy)) source = source.replaceAll(original, translation);
  return source;
}

function adaptData(source) {
  source = replaceSection(source, 'export type RoleValue', 'export type TeamSizeValue', 'export type RoleValue = "interiorismo" | "arquitectura" | "construccion"\n\n');
  source = replaceSection(source, 'export type GoalValue', 'export type OnboardingPreviewMedia');
  source = replaceSection(source, '  {\n    id: "goals"', ']\n\nexport const DISCOVERY_SOURCE_OPTIONS', `  {
    id: "create",
    value: 5,
    label: "Crear espacio de trabajo",
    title: "Crear espacio de trabajo",
    description: "",
  },
`);
  source = replaceSection(source, 'export const ROLE_OPTIONS', 'export const TEAM_SIZE_OPTIONS', `export const ROLE_OPTIONS: OnboardingChoice<RoleValue>[] = [
  { value: "interiorismo", label: "Interiorismo", description: "" },
  { value: "arquitectura", label: "Arquitectura", description: "" },
  { value: "construccion", label: "Construcción", description: "" },
]

`);
  source = replaceSection(source, 'export const GOAL_OPTIONS', 'export const ONBOARDING_PREVIEW_MEDIA');
  let image = 0;
  source = source.replace(/(light:\s*)"https:[^"]+",\s*dark: "https:[^"]+",/g,
    (_, field) => field + '"/brand/reui-onboarding-' + ++image + '.jpg?v=2020",').replace('  dark: string\n', '');
  return translate(source, {
    '"Profile"': '"Perfil"', 'Set up your profile': 'Configuración del estudio',
    'Add the details teammates will see across the workspace.': 'Introduce tu nombre y la zona horaria en la que trabajas.',
    '"Role"': '"Tipo de estudio"', 'Choose your role': 'Tipo de estudio',
    'Starter views will match your daily work.': 'Selecciona la actividad principal de tu estudio.',
    '"Source"': '"Cómo nos conociste"', 'How did you hear about us?': '¿Cómo nos has conocido?',
    'Tell us where ReUI first showed up for you. This step is optional.': 'Cuéntanos dónde descubriste Moderno.app.',
    '"Workspace"': '"Estudio"', 'Create your workspace': 'Tu estudio',
    'Name the shared space your team will use first.': 'Personaliza el espacio de trabajo de tu equipo.',
    '"Podcast"': '"Pódcast"', '"Newsletter"': '"Boletín"', '"Friend / coworker"': '"Amistad o colega"',
    '"AI assistant"': '"Asistente de IA"', '"Billboard / outside"': '"Evento o publicidad exterior"', '"Other"': '"Otro"',
    '"Just myself"': '"Solo yo"', '"501-1,000"': '"501–1000"', '"1,001-5,000"': '"1001–5000"', '"5,000+"': '"Más de 5000"',
  });
}

function adaptOnboarding(source) {
  source = source.replace('useEffect, useState,','useEffect, useRef, useState,')
    .replace('import { Checkbox } from "@/components/ui/checkbox"\n', '')
    .replace('import { Switch } from "@/components/ui/switch"\n', '')
    .replace(/^  (?:DEFAULT_INVITES|GOAL_OPTIONS|INVITE_ROLE_OPTIONS|type GoalValue|type InviteRoleValue|type InviteRow),\n/gm, '')
    .replace('  optional?: boolean\n}) {\n  return (', '  optional?: boolean\n}) {\n  const heading = useRef<HTMLHeadingElement>(null)\n  useEffect(() => heading.current?.focus({ preventScroll: true }), [])\n  return (')
    .replace('<h1 className="text-foreground text-xl', '<h1 ref={heading} tabIndex={-1} className="text-foreground text-xl')
    .replace('  FieldContent,\n', '').replace('  FieldDescription,\n', '')
    .replace('<p className="text-muted-foreground text-sm leading-5">{description}</p>', '{description && <p className="text-muted-foreground text-sm leading-5">{description}</p>}')
    .replace('ONBOARDING_PREVIEW_MEDIA.flatMap(\n      ({ light, dark }) => [light, dark]\n    )', 'ONBOARDING_PREVIEW_MEDIA.map(({ light }) => light)');
  source = replaceSection(source, '                    {/* Dark */}', '                  </motion.div>');
  source = replaceSection(source, 'const TIMEZONE_GROUPS', 'const STACK_LAYERS', `const timezones = ["UTC", ...Intl.supportedValuesOf("timeZone")]
const TIMEZONE_GROUPS = Array.from(new Set(timezones.map(zone => zone.split("/")[0]))).map(value => ({
  value,
  items: timezones.filter(zone => zone.split("/")[0] === value),
}))
const timeZoneGroups: Record<string, string> = {
  Africa: "África", America: "América", Antarctica: "Antártida", Asia: "Asia",
  Atlantic: "Atlántico", Australia: "Australia", Europe: "Europa", Indian: "Índico",
  Pacific: "Pacífico", UTC: "Tiempo universal",
}
const timeZoneLabel = (zone: string) => {
  const [region, ...places] = zone.split("/")
  return [timeZoneGroups[region] ?? region, ...places].join(" · ").replaceAll("_", " ")
}
export type OnboardingDraft = {
  step: number
  fullName: string
  timezone: string
  role: RoleValue | ""
  discoverySource: DiscoverySourceValue | ""
  discoveryOther: string
  workspaceName: string
  teamSize: TeamSizeValue | ""
}
export type OnboardingProps = {
  initial: OnboardingDraft
  autoCreate?: boolean
  onDraft: (draft: OnboardingDraft) => void
  onCreate: (draft: OnboardingDraft) => Promise<void>
  onCancel: () => void
}
`);
  source = replaceSection(source, '  jobTitle,', '}) {\n  return (\n    <FieldSet>', `  timezone,
  onFullNameChange,
  onTimezoneChange,
}: {
  fullName: string
  timezone: string
  onFullNameChange: (name: string) => void
  onTimezoneChange: (timezone: string) => void
`);
  source = replaceSection(source, '          <Field className="gap-2">\n            <FieldLabel htmlFor="onboarding-7-title">', '          <Field className="gap-2">\n            <FieldLabel htmlFor="onboarding-7-timezone">');
  source = replaceSection(source, '        <Field orientation="horizontal" className="gap-2.5">', '      </FieldGroup>\n    </FieldSet>');
  source = source.replace('<Combobox items={TIMEZONE_GROUPS}>', `<Combobox items={TIMEZONE_GROUPS} value={timezone || null}
              itemToStringLabel={timeZoneLabel} onValueChange={(zone) => onTimezoneChange(zone ?? "")}>`)
    .replace('<ComboboxLabel>{group.value}</ComboboxLabel>', '<ComboboxLabel>{timeZoneGroups[group.value]}</ComboboxLabel>')
    .replace('                            {item}', '                            {timeZoneLabel(item)}')
    .replace('              autoComplete="name"', '              autoComplete="name" maxLength={120} required')
    .replace('  role: RoleValue\n', '  role: RoleValue | ""\n')
    .replace('  teamSize: TeamSizeValue\n', '  teamSize: TeamSizeValue | ""\n')
    .replace('  workspaceSlug,\n', '').replace('  workspaceSlug: string\n', '')
    .replace('  onWorkspaceSlugChange,\n', '').replace('  onWorkspaceSlugChange: (slug: string) => void\n', '')
    .replace('              autoComplete="organization"', '              autoComplete="organization" maxLength={120} required')
    .replace('            autoComplete="off"', '            autoComplete="off" maxLength={160}');
  source = replaceSection(source, '          <Field className="gap-2">\n            <FieldLabel htmlFor="onboarding-7-url">', '        </FieldGroup>\n\n        <FieldSet');
  source = replaceSection(source, 'function GoalsStep', 'export function Onboarding()');
  source = replaceSection(source, 'import {\n  Select,', 'import { Spinner }');
  source = replaceSection(source, 'export function Onboarding()', '  function handleAddInvite()', `export function Onboarding({ initial, autoCreate, onDraft, onCreate, onCancel }: OnboardingProps) {
  const [currentStep, setCurrentStep] = useState(initial.step)
  const [fullName, setFullName] = useState(initial.fullName)
  const [timezone, setTimezone] = useState(initial.timezone)
  const [role, setRole] = useState<RoleValue | "">(initial.role)
  const [discoverySource, setDiscoverySource] = useState<DiscoverySourceValue | "">(initial.discoverySource)
  const [discoveryOther, setDiscoveryOther] = useState(initial.discoveryOther)
  const [workspaceName, setWorkspaceName] = useState(initial.workspaceName)
  const [teamSize, setTeamSize] = useState<TeamSizeValue | "">(initial.teamSize)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [transitionDirection, setTransitionDirection] = useState<1 | -1>(1)
  const submitting = useRef(false)
  const autoCreatePending = useRef(autoCreate)
  const shouldReduceMotion = useReducedMotion()

  const currentStepMeta = ONBOARDING_STEPS[currentStep - 1]
  const canContinue = currentStep === 1 ? Boolean(fullName.trim() && timezone)
    : currentStep === 2 ? Boolean(role)
    : currentStep === 4 ? Boolean(workspaceName.trim() && teamSize) : true
  const isFinalStep = currentStep === TOTAL_STEPS
  const canSkip = currentStep === 3
  const draft = { step: currentStep, fullName, timezone, role, discoverySource, discoveryOther, workspaceName, teamSize }

  function goToStep(step: number, change: Partial<OnboardingDraft> = {}) {
    const nextStep = Math.min(Math.max(step, 1), TOTAL_STEPS)
    onDraft({ ...draft, ...change, step: nextStep })
    setError("")
    setTransitionDirection(nextStep >= currentStep ? 1 : -1)
    setCurrentStep(nextStep)
  }

`);
  source = replaceSection(source, '  function handleAddInvite()', '  return (\n    <div className="relative flex min-h-svh', `  async function completeOnboarding() {
    if (submitting.current) return
    submitting.current = true
    setIsSubmitting(true)
    setError("")
    setTransitionDirection(1)
    onDraft(draft)
    try {
      await onCreate(draft)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo configurar el estudio. Vuelve a intentarlo.")
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  useEffect(() => {
    if (autoCreatePending.current && isFinalStep) {
      autoCreatePending.current = false
      void completeOnboarding()
    }
  }, [])

  function handleSkip() {
    if (!canSkip) return
    setDiscoverySource("")
    setDiscoveryOther("")
    goToStep(currentStep + 1, { discoverySource: "", discoveryOther: "" })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canContinue || submitting.current) return
    if (!isFinalStep) {
      goToStep(currentStep + 1)
      return
    }
    void completeOnboarding()
  }

`);
  source = replaceSection(source, '              {isComplete ? (', '                <motion.form');
  source = source.replace('                </motion.form>\n              )}', '                </motion.form>');
  source = replaceSection(source, '                          jobTitle={jobTitle}', '                        />',
    '                          timezone={timezone}\n                          onFullNameChange={setFullName}\n                          onTimezoneChange={setTimezone}\n');
  source = source.replace('                          workspaceSlug={workspaceSlug}\n', '').replace('                          onWorkspaceSlugChange={setWorkspaceSlug}\n', '');
  source = replaceSection(source, '                      {currentStepMeta.id === "goals"', '                    </div>\n                  </div>\n\n                  <footer');
  source = source
    .replace('                      <StepHeading', '                      {!isFinalStep && <StepHeading')
    .replace('optional={currentStepMeta.optional}\n                      />', 'optional={currentStepMeta.optional}\n                      />}')
    .replace('disabled={!canContinue || isSubmitting}', 'disabled={!canContinue || isSubmitting}\n                      autoFocus={isFinalStep}')
    .replace('                  <footer className="flex shrink-0 flex-col gap-2 pt-8">', '                  <footer className="flex shrink-0 flex-col gap-2 pt-8">\n                    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}');
  const toolbarStart = '      {/* Sticky toolbar */}';
  const toolbarEnd = '      {/* Content */}';
  const toolbar = source.slice(source.indexOf(toolbarStart), source.indexOf(toolbarEnd))
    .replace(toolbarStart + '\n', '')
    .trimEnd()
    .replace('currentStep={isComplete ? TOTAL_STEPS : currentStep}', 'currentStep={currentStep}')
    .replace('steps={ONBOARDING_STEPS}', 'steps={REGISTRATION_STEPS}')
    .replace('          statusLabel={isComplete ? "Workspace ready" : undefined}\n', '')
    .replace('canGoBack={!isComplete && currentStep > 1}', 'canGoBack={canGoBack}')
    .replace('onBack={() => goToStep(currentStep - 1)}', 'onBack={onBack}');
  source = replaceSection(source, toolbarStart, toolbarEnd, `      <RegistrationToolbar
        currentStep={currentStep}
        canGoBack={!isSubmitting}
        onBack={() => currentStep > 1 ? goToStep(currentStep - 1) : onCancel()}
      />

`);
  source += `

const REGISTRATION_STEPS = [
  { id: "account", value: 0, label: "Cuenta", title: "Crea tu cuenta gratis", description: "" },
  ...ONBOARDING_STEPS,
]

export function RegistrationToolbar({ currentStep, onBack, canGoBack = true }: {
  currentStep: number
  onBack: () => void
  canGoBack?: boolean
}) {
  return (
${toolbar}
  )
}
`;
  return translate(source, {
    'Optional': 'Opcional', 'Profile details': 'Datos de la persona', 'Full name': 'Nombre completo',
    '>Timezone<': '>Zona horaria<', 'Select a timezone': 'Selecciona una zona horaria',
    'No timezones found.': 'No se encontraron zonas horarias.',
    'Select one': 'Selecciona una opción', 'Select your role': 'Tipo de estudio',
    'Discovery source': 'Cómo nos conociste', 'How did you hear about us?': '¿Cómo nos has conocido?',
    'Where did you hear about ReUI?': '¿Dónde conociste Moderno.app?', 'Type the source': 'Escribe cómo nos conociste',
    'Workspace setup': 'Configuración del estudio', 'Workspace name': 'Nombre del estudio',
    'How many people will use this workspace?': '¿Cuántas personas trabajan en tu estudio?',
    'Workspace team size': 'Tamaño del equipo',
    '"Create workspace"': '"Crear espacio de trabajo"', '"Continue"': '"Continuar"', '>\n                        Skip': '>\n                        Omitir',
  });
}

export async function writeOnboardingSources(destination, cwd) {
  await mkdir(join(destination, 'components'), { recursive: true });
  for (const [file, expected] of Object.entries(sourceHashes)) {
    let source = await readFile(join(cwd, 'vendor/onboarding-7', file), 'utf8');
    if (createHash('sha256').update(source).digest('hex') !== expected) throw Error('El registro oficial de onboarding-7 ha cambiado: ' + file);
    if (file.endsWith('/data.tsx')) source = adaptData(source);
    if (file.endsWith('/onboarding.tsx')) source = adaptOnboarding(source);
    if (file.endsWith('/onboarding-header.tsx')) source = translate(source, {
      'Back to previous step': 'Volver al paso anterior', 'Step {currentStep} of {totalSteps}': 'Paso {currentStep + 1} de {totalSteps + 1}',
    });
    if (file.endsWith('/onboarding-stepper.tsx')) source = translate(source, {
      'Onboarding progress': 'Progreso del registro',
      'currentStep / steps.length': '(currentStep + 1) / steps.length',
    });
    if (file.endsWith('/onboarding-logo.tsx')) {
      source = replaceSection(source, '          <svg', '        </ItemMedia>',
        '          <img src="/brand/moderno_app_simbolo_negro.svg?v=201" alt="" className="size-[0.95rem] object-contain" />\n');
      source = translate(source, { 'bg-primary text-primary-foreground ': '', '>ReUI<': '>Moderno.app<' });
    }
    if (file === 'page.tsx') source = translate(source, {
      'import { Onboarding }': 'import { Onboarding, type OnboardingProps }',
      'function Page()': 'function Page(props: OnboardingProps)',
      'Workspace onboarding': 'Registro de Moderno.app',
      '<Onboarding />': '<Onboarding {...props} />',
    });
    await writeFile(join(destination, file), source);
  }
}
