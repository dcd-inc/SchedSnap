import { createAnalyzeHandler } from '../api/analyze.js';
import { createVisitsHandler } from '../api/visits.js';
import { createAdminHandler } from '../api/admin.js';
import { createPublicCatalogHandler } from '../api/catalog.js';
import { createDownloadsHandler } from '../api/downloads.js';
import { createLikesHandler } from '../api/likes.js';
import { createCreatorSubmissionsHandler } from '../api/creator-submissions.js';
import { createFeedbackHandler } from '../api/feedback.js';
import { createFeedbackStore } from '../server/feedbackStore.js';
import { MAX_BODY_BYTES } from '../shared/uploadLimits.js';
import { snoopyTemplates } from '../src/assets/snoopyTemplates.js';
import { meepTemplates } from '../src/assets/meepTemplates.js';
import { ghibliTemplates } from '../src/assets/ghibliTemplates.js';
import { genshinTemplates } from '../src/assets/genshinTemplates.js';
import { genshinBackgroundTemplates } from '../src/assets/genshinBackgroundTemplates.js';
import { genshinChibiTemplates } from '../src/assets/genshinChibiTemplates.js';
import { genshinElementalTemplates } from '../src/assets/genshinElementalTemplates.js';
import { hunterTemplates } from '../src/assets/hunterTemplates.js';
import { generativePatternTemplates } from '../src/assets/generativePatterns.js';
import { narutoTemplates } from '../src/assets/narutoTemplates.js';
import { animeTemplates } from '../src/assets/animeTemplates.js';
import { jinxTemplates } from '../src/assets/jinxTemplates.js';
import { arcaneTemplates } from '../src/assets/arcaneTemplates.js';
import { gachiakutaTemplates } from '../src/assets/gachiakutaTemplates.js';
import { noctisTemplates } from '../src/assets/noctisTemplates.js';
import { transformersTemplates } from '../src/assets/transformersTemplates.js';
import { wutheringWavesTemplates } from '../src/assets/wutheringWavesTemplates.js';
import { collageTemplates } from '../src/assets/collageTemplates.js';
import { fruitTemplates } from '../src/assets/fruitTemplates.js';
import { spaceTemplates } from '../src/assets/spaceTemplates.js';
import { flowerTemplates } from '../src/assets/flowerTemplates.js';


// Runs only inside Vite's Node process. No credentials enter the browser bundle.
export function localApiPlugin(env) {
  return {
    name: 'unitoolbox-local-api',
    configureServer(server) {
      const feedback = createFeedbackHandler({ store: createFeedbackStore({ env }) });
      const creator = createCreatorSubmissionsHandler({ env });
      const analyze = createAnalyzeHandler({ env });
      const visits = createVisitsHandler({ env });
      const admin = createAdminHandler({ env });
      const catalog = createPublicCatalogHandler({ env, previewTemplates: [...spaceTemplates, ...gachiakutaTemplates, ...fruitTemplates, ...flowerTemplates, ...noctisTemplates, ...transformersTemplates, ...collageTemplates, ...narutoTemplates, ...wutheringWavesTemplates, ...arcaneTemplates, ...jinxTemplates, ...animeTemplates, ...generativePatternTemplates, ...hunterTemplates, ...snoopyTemplates, ...genshinElementalTemplates, ...genshinChibiTemplates, ...genshinTemplates, ...genshinBackgroundTemplates, ...ghibliTemplates, ...meepTemplates] });
      const likes = createLikesHandler({ env });
      const downloads = createDownloadsHandler({ env });
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split('?')[0];
        if (!['/api/analyze', '/api/visits', '/api/admin', '/api/catalog', '/api/likes', '/api/downloads', '/api/feedback', '/api/creator-submissions'].includes(path)) return next();
        response.setHeader('Cache-Control', 'no-store');
        response.status = (code) => { response.statusCode = code; return response; };
        response.json = (body) => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(body)); return response; };
        if (path === '/api/visits') return visits(request, response);
        if (path === '/api/catalog') return catalog(request, response);
        try {
          if (request.method === 'POST') {
            const limit = path === '/api/feedback' ? 6000 : ['/api/likes', '/api/downloads'].includes(path) ? 1024 : path === '/api/admin' ? 100000 : MAX_BODY_BYTES;
            const chunks = [];
            let size = 0;
            for await (const chunk of request) {
              size += chunk.length;
              if (size <= limit) chunks.push(chunk);
            }
            if (size > limit) return response.status(413).json({ error: { code: 'IMAGE_TOO_LARGE', message: 'The request is too large.' } });
            request.body = JSON.parse(Buffer.concat(chunks).toString());
          }
          await (path === '/api/creator-submissions' ? creator : path === '/api/feedback' ? feedback : path === '/api/downloads' ? downloads : path === '/api/likes' ? likes : path === '/api/admin' ? admin : analyze)(request, response);
        } catch {
          response.status(400).json({ error: { code: path === '/api/likes' ? 'INVALID_REQUEST' : 'INVALID_IMAGE', message: path === '/api/likes' ? 'Invalid like request.' : 'Upload a valid schedule image.' } });
        }
      });
    },
  };
}
