// netlify/functions/express.js
import { handler } from 'serverless-http';
import app from '../../app.js';

export const handler = handler(app);
