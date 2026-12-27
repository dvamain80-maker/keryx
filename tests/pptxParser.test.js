import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { defaultStageConfig, state } from '../src/core/state.js';
import { importPptxFiles, renderPraise } from '../src/modules/praise.js';
import { renderStageIntoDom } from '../src/modules/stageRenderer.js';
import { parsePptxFile } from '../src/services/pptxParser.js';

describe('Parser PowerPoint (.pptx)', () => {
  it('rechaza archivos .ppt antiguos con code=LEGACY_PPT', async () => {
    await expect(
      parsePptxFile({ name: 'Cantico.ppt', arrayBuffer: async () => new ArrayBuffer(0) })
    ).rejects.toMatchObject({ code: 'LEGACY_PPT' });
  });

  it('extrae orden real desde presentation.xml, texto multipárrafo, fondo e imagen', async () => {
    const zip = new JSZip();
    zip.file(
      'ppt/presentation.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:sldIdLst>
          <p:sldId id="256" r:id="rId2"/>
          <p:sldId id="257" r:id="rId1"/>
        </p:sldIdLst>
      </p:presentation>`
    );
    zip.file(
      'ppt/_rels/presentation.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Target="slides/slide2.xml"/>
        <Relationship Id="rId2" Target="slides/slide1.xml"/>
      </Relationships>`
    );
    zip.file(
      'ppt/slides/slide1.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld>
          <p:bg><p:bgPr><a:solidFill><a:srgbClr val="1A2B3C"/></a:solidFill></p:bgPr></p:bg>
          <p:spTree>
            <p:sp>
              <p:txBody>
                <a:p><a:r><a:t>Cuan grande es El</a:t></a:r></a:p>
                <a:p><a:r><a:t>Canta mi alma</a:t></a:r><a:br/><a:r><a:t>A mi Salvador</a:t></a:r></a:p>
              </p:txBody>
            </p:sp>
          </p:spTree>
        </p:cSld>
      </p:sld>`
    );
    zip.file(
      'ppt/slides/slide2.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
      <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:cSld>
          <p:spTree>
            <p:pic>
              <p:blipFill><a:blip r:embed="rIdImg1"/></p:blipFill>
            </p:pic>
          </p:spTree>
        </p:cSld>
      </p:sld>`
    );
    zip.file(
      'ppt/slides/_rels/slide2.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdImg1" Target="../media/image1.png"/>
      </Relationships>`
    );
    zip.file('ppt/media/image1.png', new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));

    const buf = await zip.generateAsync({ type: 'arraybuffer' });
    const result = await parsePptxFile({
      name: 'Cuan Grande Es El.pptx',
      arrayBuffer: async () => buf
    });

    expect(result.song.title).toBe('Cuan Grande Es El');
    expect(result.song.slideCount).toBe(2);
    expect(result.song.slides[0].text).toBe('Cuan grande es El\nCanta mi alma\nA mi Salvador');
    expect(result.song.slides[0].bgColor).toBe('#1A2B3C');
    expect(result.song.slides[0].isImageOnly).toBe(false);
    expect(result.song.slides[1].isImageOnly).toBe(true);
    expect(result.song.slides[1].imageMediaId).toBeTruthy();
    expect(result.mediaEntries).toHaveLength(1);
    expect(result.mediaEntries[0].mime).toBe('image/png');
  });

  it('parsea y renderiza correctamente "245 Digno Es El Cordero.pptx" (imágenes, fondo maestro y textos en modo Original y Estilo App)', async () => {
    const samplePath = 'C:\\Users\\ixcam\\Downloads\\245 Digno Es El Cordero.pptx';
    if (!fs.existsSync(samplePath)) return;

    const buf = fs.readFileSync(samplePath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const { song, mediaEntries } = await parsePptxFile({
      name: '245 Digno Es El Cordero.pptx',
      arrayBuffer: async () => ab
    });

    expect(song.parserVersion).toBe(2);
    expect(song.slideCount).toBe(12);
    expect(mediaEntries.length).toBeGreaterThanOrEqual(16);

    const s1 = song.slides[0];
    expect(s1.hasImages).toBe(true);
    expect(s1.bgMediaId).toBeTruthy();
    expect(s1.bgOpacity).toBeCloseTo(0.4, 2);
    expect(s1.elements.filter((e) => e.kind === 'image')).toHaveLength(2);
    expect(s1.text.startsWith('Digno Es El Cordero')).toBe(true);

    // Simular resolución de media en StageRenderer para Original y Estilo App
    const mediaMap = new Map(
      mediaEntries.map((m) => [m.id, `data:${m.mime};base64,AA==`])
    );
    const enrichedSlide = {
      type: 'pptx',
      reference: `${song.title} (1/12)`,
      ...s1,
      bgImageResolved: mediaMap.get(s1.bgMediaId),
      imageResolved: mediaMap.get(s1.imageMediaId),
      elements: s1.elements.map((el) =>
        el.mediaId ? { ...el, mediaResolved: mediaMap.get(el.mediaId) } : el
      )
    };

    document.body.innerHTML = `
      <div id="sStage">
        <div id="sBgImage" class="hidden"></div>
        <div id="sBgOverlay" class="hidden"></div>
        <img id="sPptxImage" class="hidden" />
        <div id="sPptxLayer" class="hidden"></div>
        <div id="sTopBar" class="hidden"><div id="sHeader"></div></div>
        <div id="sCenterZone">
          <div id="sSlideContent"><p id="sRefTop"></p><div id="sTextContainer"></div><p id="sRefBottom"></p></div>
          <div id="sTimerContent" class="hidden"><p id="sTimerLabel"></p><p id="sTimerClock"></p><div id="sTimerBar"></div></div>
        </div>
        <div id="sBottomBar" class="hidden"><div id="sFooter"></div></div>
        <div id="sMiniTimer" class="hidden"></div>
        <div id="sBlackout" class="hidden"></div>
      </div>
    `;
    const els = {
      stageEl: document.getElementById('sStage'),
      bgImg: document.getElementById('sBgImage'),
      bgOv: document.getElementById('sBgOverlay'),
      pptxImg: document.getElementById('sPptxImage'),
      pptxLayer: document.getElementById('sPptxLayer'),
      topBar: document.getElementById('sTopBar'),
      headerEl: document.getElementById('sHeader'),
      bottomBar: document.getElementById('sBottomBar'),
      footerEl: document.getElementById('sFooter'),
      centerZone: document.getElementById('sCenterZone'),
      slideWrap: document.getElementById('sSlideContent'),
      timerWrap: document.getElementById('sTimerContent'),
      refTop: document.getElementById('sRefTop'),
      refBot: document.getElementById('sRefBottom'),
      textCont: document.getElementById('sTextContainer'),
      miniTimer: document.getElementById('sMiniTimer'),
      timerLabel: document.getElementById('sTimerLabel'),
      timerClock: document.getElementById('sTimerClock'),
      timerBar: document.getElementById('sTimerBar'),
      blackout: document.getElementById('sBlackout')
    };

    for (const mode of ['original', 'theme']) {
      renderStageIntoDom(
        els,
        { stage: defaultStageConfig(), slide: enrichedSlide, pptxDisplayMode: mode, fitPx: 48 },
        1280
      );
      expect(els.pptxLayer.style.display).toBe('flex');
      expect(els.pptxLayer.textContent).toContain('Digno Es El Cordero');
      expect(els.pptxLayer.querySelectorAll('img').length).toBeGreaterThanOrEqual(2);
      expect(els.slideWrap.style.display).toBe('none');
    }
  });

  it('marca presentaciones heredadas sin parserVersion y las actualiza al reimportar el .pptx', async () => {
    const samplePath = 'C:\\Users\\ixcam\\Downloads\\245 Digno Es El Cordero.pptx';
    if (!fs.existsSync(samplePath)) return;

    const rootDir = path.resolve(import.meta.dirname, '..');
    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    document.open();
    document.write(indexHtml);
    document.close();

    state.stage = defaultStageConfig();
    state.praise.activeMode = 'pptx';
    state.praise.selectedPptxId = 'legacy-245';
    state.praise.activePptxSlideIndex = 0;
    state.praise.pptxSongs = [
      {
        id: 'legacy-245',
        title: '245 Digno Es El Cordero',
        fileName: '245 Digno Es El Cordero.pptx',
        slideCount: 12,
        needsReimport: true,
        slides: [{ index: 0, text: 'George Crawford Hugg\nDigno Es El Cordero', bgColor: null, bgMediaId: null, imageMediaId: null }]
      }
    ];

    renderPraise();
    expect(document.getElementById('pptxUpgradeNotice')).toBeTruthy();
    expect(document.getElementById('btnReimportLegacyPptx')).toBeTruthy();

    const buf = fs.readFileSync(samplePath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    await importPptxFiles([{ name: '245 Digno Es El Cordero.pptx', arrayBuffer: async () => ab }]);

    const updated = state.praise.pptxSongs.find((s) => s.fileName === '245 Digno Es El Cordero.pptx');
    expect(updated).toBeTruthy();
    expect(updated.parserVersion).toBe(2);
    expect(updated.needsReimport).toBeFalsy();
    expect(document.getElementById('pptxUpgradeNotice')).toBeNull();
    expect(state.liveSlide?.elements?.filter((e) => e.kind === 'image').length).toBe(2);
  });
});
