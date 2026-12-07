import { createSignal, onMount, onCleanup } from 'solid-js';
import { consoleCardDefaults } from './studio/console-model';
/** Screen dimensions follow the rendered 210 mm console, not CSS border widths. */
export function SheetShellFrame() {
  let svg!: SVGSVGElement;
  const [separators, setSeparators] = createSignal<number[]>([]);
  const [bounds, setBounds] = createSignal({width: 1200, height: 800, divider: 440, fleetDivider: 900, headerHeight: 54, scale: 4});
  onMount(() => {
    const parent = svg.parentElement!;
    const update = () => {
      const preview = parent.querySelector('.ship-preview-wrapper');
      const fleetAnchor = parent.parentElement!.querySelector('.fleet-junction-anchor')!.getBoundingClientRect();
      const scale = (preview?.getBoundingClientRect().width || 840)/210;
      const app = parent.parentElement!;
      const parentTop = parent.getBoundingClientRect().top;
      const list = parent.querySelector('.section-list')!.getBoundingClientRect();
      setSeparators(Array.from(parent.querySelectorAll('.shell-separator')).flatMap(node => {
        const rect = node.getBoundingClientRect();
        const cy = rect.top + rect.height/2;
        return node.closest('.section-list') && (cy < list.top || cy > list.bottom) ? [] : [cy-parentTop];
      }));
      app.style.setProperty('--shell-frame-stroke', `${consoleCardDefaults.line*scale}px`);
      app.style.setProperty('--shell-cross-size', `${2*consoleCardDefaults.cross*scale}px`);
      app.style.setProperty('--shell-cross-gap', `${consoleCardDefaults.crossGap*scale}px`);
      setBounds({headerHeight: app.querySelector('.ship-tabs-bar')!.getBoundingClientRect().height, fleetDivider: fleetAnchor.left+fleetAnchor.width/2-parent.getBoundingClientRect().left, width: parent.clientWidth, height: parent.clientHeight,
        divider: parent.querySelector('.left-pane')!.getBoundingClientRect().width,
        scale: (preview?.getBoundingClientRect().width || 840)/210});
    };
    const observer = new ResizeObserver(update); observer.observe(parent);
    const preview = parent.querySelector('.ship-preview-wrapper'); if (preview) observer.observe(preview);
    const leftPane = parent.querySelector('.left-pane')!;
    observer.observe(leftPane);
    parent.querySelectorAll('.sidebar-mode-dock, .section-list, .toolbar, .ship-header').forEach(node => observer.observe(node));
    parent.querySelectorAll('.shell-separator').forEach(node => observer.observe(node));
    // Tab switches replace section controls without resizing the outer pane.
    // Rebind observations to the current groups and measure after DOM layout.
    let frame = 0;
    const groups = new Set<Element>();
    const refreshGroups = () => {
      for (const node of groups) if (!leftPane.contains(node)) { observer.unobserve(node); groups.delete(node); }
      leftPane.querySelectorAll('.section-group, .shell-separator').forEach(node => {
        if (!groups.has(node)) { groups.add(node); observer.observe(node); }
      });
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const mutations = new MutationObserver(refreshGroups);
    mutations.observe(leftPane, {childList:true, subtree:true, characterData:true});
    leftPane.addEventListener('scroll', update, true);
    refreshGroups(); update();
    onCleanup(() => { cancelAnimationFrame(frame); mutations.disconnect(); observer.disconnect(); leftPane.removeEventListener('scroll', update, true); });
  });
  const x = () => bounds().divider, y = 0;
  const arm = () => consoleCardDefaults.cross*bounds().scale;
  const gap = () => consoleCardDefaults.crossGap*bounds().scale;
  return <svg ref={svg} class="sheet-shell-frame" aria-hidden="true" viewBox={`0 0 ${bounds().width} ${bounds().height}`}>
    <path d={`M0 ${y}H${x()-arm()-gap()}M${x()+arm()+gap()} ${y}H${bounds().fleetDivider-arm()-gap()}M${bounds().fleetDivider+arm()+gap()} ${y}H${bounds().width}M${bounds().fleetDivider-arm()} ${y}H${bounds().fleetDivider+arm()}M${bounds().fleetDivider} ${-bounds().headerHeight}V${y-arm()-gap()}M${bounds().fleetDivider} ${y-arm()}V${y+arm()}M${x()} ${y+arm()+gap()}V${bounds().height}M${x()-arm()} ${y}H${x()+arm()}M${x()} ${y-arm()}V${y+arm()}`}
      fill="none" stroke="var(--shell-light)" stroke-width={consoleCardDefaults.line*bounds().scale}/>
    {separators().map(cy => <g>
      <rect x={x()-arm()-gap()} y={cy-arm()-gap()} width={2*(arm()+gap())} height={2*(arm()+gap())} fill="var(--shell-black)"/>
      <path d={`M0 ${cy}H${x()-arm()-gap()}M${x()-arm()} ${cy}H${x()+arm()}M${x()} ${cy-arm()}V${cy+arm()}`} fill="none" stroke="var(--shell-light)" stroke-width={consoleCardDefaults.line*bounds().scale}/>
    </g>)}
  </svg>;
}

export function ShellSeparator() {
  return <div class="shell-separator" aria-hidden="true"/>;
}
