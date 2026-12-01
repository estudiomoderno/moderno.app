import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '../../vendor/reui/button';
import { ButtonGroup } from '../../vendor/reui/button-group';
import type { Layout } from '../types';

export function PageLayout({ layout, zoom, children }: {
  layout: Layout; zoom: string; children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(1);
  const [current, setCurrent] = useState(1);

  useLayoutEffect(() => {
    const paper = surface.current;
    const viewport = scroller.current;
    const content = paper?.querySelector('.office-page-content');
    if (!viewport || !paper || !content) return;
    let live = true;
    let scheduled = 0;
    const measure = () => {
      const first = paper.querySelector<HTMLElement>('.office-page-sheet');
      const text = content.querySelector<HTMLElement>('.tiptap');
      if (!first || !text?.clientWidth) return;
      const columnGap = parseFloat(getComputedStyle(text).columnGap) || 0;
      const step = text.clientWidth + columnGap;
      const total = Math.max(1, Math.round((text.scrollWidth - text.clientWidth) / step) + 1);
      const firstRect = first.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      const scaledStep = step * (firstRect.width / first.offsetWidth);
      const page = scaledStep ? Math.round((bounds.left - firstRect.left) / scaledStep) + 1 : 1;
      setCount(total);
      setCurrent(Math.min(total, Math.max(1, page)));
    };
    const update = () => {
      if (!live) return;
      cancelAnimationFrame(scheduled);
      scheduled = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(content);
    const mutations = new MutationObserver(update);
    mutations.observe(content, { childList: true, subtree: true, characterData: true, attributes: true });
    viewport.addEventListener('scroll', update, { passive: true });
    paper.addEventListener('load', update, true);
    document.fonts?.ready.then(update);
    update();
    return () => {
      live = false;
      cancelAnimationFrame(scheduled);
      observer.disconnect();
      mutations.disconnect();
      viewport.removeEventListener('scroll', update);
      paper.removeEventListener('load', update, true);
    };
  }, [layout, zoom]);

  function reveal(page: number) {
    surface.current?.querySelector('[data-page-sheet="' + page + '"]')?.scrollIntoView({
      block: 'nearest', inline: 'center', behavior: 'instant',
    });
  }

  return <>
    <div className="office-paper-workspace" ref={scroller} tabIndex={0} role="region" aria-label="Páginas editables">
      <div className="office-paper" ref={surface} data-orientation={layout.orientation} data-zoom={zoom}
        style={{
          '--paper-border-left': layout.margins[0] + 'mm', '--paper-border-top': layout.margins[1] + 'mm',
          '--paper-border-right': layout.margins[2] + 'mm', '--paper-border-bottom': layout.margins[3] + 'mm',
        } as CSSProperties}>
        <div className="office-page-background" aria-hidden="true">
          {Array.from({ length: count }, (_, index) => <div key={index} className="office-page-sheet" data-page-sheet={index + 1}>
            {layout.header && <p className="office-page-header">{layout.header}</p>}
            {(layout.footer || layout.pageNumbers) && <p className="office-page-footer"><span>{layout.footer}</span>
              {layout.pageNumbers && <span>{index + 1} / {count}</span>}</p>}
          </div>)}
        </div>
        <div className="office-page-content">{children}</div>
      </div>
    </div>
    <div className="flex items-center justify-end gap-2 border-t px-3 py-1.5">
      <span className="text-muted-foreground text-xs tabular-nums" aria-live="polite">Página {current} de {count}</span>
      <ButtonGroup aria-label="Navegar por las páginas editables">
        <Button size="icon-sm" variant="outline" aria-label="Página anterior del editor" disabled={current <= 1} onClick={() => reveal(current - 1)}><ChevronLeftIcon /></Button>
        <Button size="icon-sm" variant="outline" aria-label="Página siguiente del editor" disabled={current >= count} onClick={() => reveal(current + 1)}><ChevronRightIcon /></Button>
      </ButtonGroup>
    </div>
  </>;
}
