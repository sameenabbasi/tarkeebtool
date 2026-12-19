import { type GraphLayout, type GraphView, graphSvg, viewFile } from '@tarkeeb/core';
import { publicOrigin } from '../app/mobile.ts';
import { embeddedAmiriCss } from '../render/fonts.ts';
import { download } from '../ui/download.ts';
import { layoutFor } from './layouts.ts';
import { viewPath } from './routes.ts';

/**
 * A view as the original SVG file (the same drawing as `npm run graph`), whatever is open or zoomed
 * on screen: every family and word class drawn, at full size. Its links open this page's views.
 */
export function graphSvgFile(view: GraphView, layout: GraphLayout, origin: string, fontCss = '') {
  return graphSvg(view, layout, { link: (to) => `${origin}${viewPath(to)}`, fontCss });
}

/** The file name: grammar.svg, overview.svg, sarf.svg, the construction's slug or the term's. */
export const svgFileName = (view: GraphView) => viewFile(view).split('/').pop() as string;

export async function downloadGraphSvg(view: GraphView) {
  const [layout, fontCss] = await Promise.all([layoutFor(view), embeddedAmiriCss()]);
  await download(
    svgFileName(view),
    graphSvgFile(view, layout, publicOrigin(), fontCss),
    'image/svg+xml',
  );
}
