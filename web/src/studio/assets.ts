import genericIcon from './images/overdrive_icon.png?url';
import defaultVesselArtwork from './images/light_gunboat_lines.png?url';
import defaultOverdriveArtwork from './images/corvette_ambush.jpg?url';
import defaultArtwork from './images/gunship_exploration.jpg?url';
import defaultObjectiveArtwork from './images/minefield_vertical.jpg?url';
import trade from '../../../trade_trait.png?url';
import military from '../../../military_trait.png?url';
import exploration from '../../../exploration_trait.png?url';
import science from '../../../science_trait.png?url';
import industry from '../../../industry_trait.png?url';
import heading from './fonts/Orbitron-Variable.ttf?url';
import regular from '../../../fonts/TitilliumWeb-Regular.ttf?url';
import semibold from '../../../fonts/TitilliumWeb-SemiBold.ttf?url';
import bold from '../../../fonts/TitilliumWeb-Bold.ttf?url';
import { traits } from './model';
import { prepareArtwork } from './image-geometry';
export type Assets = { icons: Record<string, string>; css: string; defaultArtwork?: string; defaultObjectiveArtwork?: string; defaultOverdriveArtwork?: string; defaultVesselArtwork?: string };
export function dataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => { const source = String(r.result); if (source.startsWith('data:image/')) prepareArtwork(source).then(resolve, reject); else resolve(source); }; r.onerror = () => reject(new Error('Could not read the file.')); r.readAsDataURL(blob); });
}
let cachedAssets: Promise<Assets> | undefined;
export function loadAssets(): Promise<Assets> {
  return cachedAssets ??= loadAssetsOnce().catch(error => { cachedAssets = undefined; throw error; });
}
async function loadAssetsOnce(): Promise<Assets> {
  const urls = [trade, military, exploration, science, industry, heading, regular, bold, semibold, defaultArtwork, defaultObjectiveArtwork, defaultOverdriveArtwork, defaultVesselArtwork, genericIcon];
  const data = await Promise.all(urls.map(async url => { const response = await fetch(url); if (!response.ok) throw new Error('Could not load local fonts or symbols.'); return dataURL(await response.blob()); }));
  const css = `@font-face{font-family:StudioHeading;src:url('${data[5]}');font-weight:400 900}@font-face{font-family:StudioBody;src:url('${data[6]}');font-weight:400}@font-face{font-family:StudioBody;src:url('${data[7]}');font-weight:700}@font-face{font-family:StudioBody;src:url('${data[8]}');font-weight:600}`;
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  await Promise.all([document.fonts.load('700 48px StudioHeading'), document.fonts.load('400 30px StudioBody'), document.fonts.load('700 30px StudioBody'), document.fonts.load('600 30px StudioBody')]);
  return { icons: { ...Object.fromEntries(traits.map((t, i) => [t, data[i]])), Generic: data[13] }, css, defaultArtwork: data[9], defaultObjectiveArtwork: data[10], defaultOverdriveArtwork: data[11], defaultVesselArtwork: data[12] };
}
