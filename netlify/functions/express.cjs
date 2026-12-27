// netlify/functions/express.cjs
const { handler } = require('serverless-http');
const app = require('../../app.js').default;

module.exports = { handler: handler(app) };
