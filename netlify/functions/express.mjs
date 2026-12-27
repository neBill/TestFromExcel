// netlify/functions/express.mjs
// import { handler } from 'serverless-http';
// import app from '../../app.js';

// export const handler = handler(app);

import { handler as serverless } from 'serverless-http';
import app from '../../app.js';

export const handler = serverless(app);
