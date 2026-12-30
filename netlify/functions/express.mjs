// netlify/functions/express.mjs
import http from 'http';
import URL from 'url';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(dirname(__filename));
const appPath = resolve(__dirname, '..', 'app.js');

// --- Inlined serverless-http (v3) ---

const headerEnd = '\r\n\r\n';
const BODY = Symbol();
const HEADERS = Symbol();

function getString(data) {
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (typeof data === 'string') return data;
  throw new Error(`response.write() of unexpected type: ${typeof data}`);
}

function addData(stream, data) {
  if (Buffer.isBuffer(data) || typeof data === 'string' || data instanceof Uint8Array) {
    stream[BODY].push(Buffer.from(data));
  }
}

class ServerlessResponse extends http.ServerResponse {
  static body(res) {
    return Buffer.concat(res[BODY]);
  }

  constructor({ method }) {
    super({ method });
    this[BODY] = [];
    this[HEADERS] = {};
    this.useChunkedEncodingByDefault = false;
    this.chunkedEncoding = false;
    this._header = '';

    this.assignSocket({
      _writableState: {},
      writable: true,
      on: Function.prototype,
      removeListener: Function.prototype,
      destroy: Function.prototype,
      cork: Function.prototype,
      uncork: Function.prototype,
      write: (data, encoding, cb) => {
        if (typeof encoding === 'function') { cb = encoding; encoding = null; }
        if (this._header === '' || this._wroteHeader) {
          addData(this, data);
        } else {
          const string = getString(data);
          const index = string.indexOf(headerEnd);
          if (index !== -1) {
            const remainder = string.slice(index + headerEnd.length);
            if (remainder) addData(this, remainder);
            this._wroteHeader = true;
          }
        }
        if (typeof cb === 'function') cb();
      },
    });

    this.once('finish', () => this.emit('close'));
  }
}

class ServerlessRequest extends http.IncomingMessage {
  constructor({ method, url, headers, body, remoteAddress }) {
    super({
      encrypted: true,
      readable: false,
      remoteAddress,
      address: () => ({ port: 443 }),
      end: Function.prototype,
      destroy: Function.prototype,
    });
    if (typeof headers['content-length'] === 'undefined') {
      headers['content-length'] = Buffer.byteLength(body);
    }
    Object.assign(this, {
      ip: remoteAddress,
      complete: true,
      httpVersion: '1.1',
      method,
      headers,
      body,
      url,
    });
    this._read = () => { this.push(body); this.push(null); };
  }
}

function requestMethod(event) {
  if (event.version === '2.0') return event.requestContext.http.method;
  return event.httpMethod || 'GET';
}

function requestRemoteAddress(event) {
  if (event.version === '2.0') return event.requestContext.http.sourceIp;
  if (event.requestContext && event.requestContext.identity) return event.requestContext.identity.sourceIp;
  return '127.0.0.1';
}

function requestHeaders(event) {
  const h = {};
  if (event.headers) {
    for (const k of Object.keys(event.headers)) {
      h[k.toLowerCase()] = event.headers[k];
    }
  }
  return h;
}

function requestBody(event) {
  if (!event.body) return Buffer.alloc(0);
  if (typeof event.body === 'string') {
    return Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8');
  }
  if (typeof event.body === 'object') return Buffer.from(JSON.stringify(event.body));
  return Buffer.alloc(0);
}

function requestUrl(event) {
  const query = event.multiValueQueryStringParameters || {};
  if (event.queryStringParameters) {
    for (const key of Object.keys(event.queryStringParameters)) {
      if (Array.isArray(query[key])) {
        if (!query[key].includes(event.queryStringParameters[key])) {
          query[key].push(event.queryStringParameters[key]);
        }
      } else {
        query[key] = [event.queryStringParameters[key]];
      }
    }
  }
  return URL.format({ pathname: event.path || '/', query });
}

function formatResponse(event, response) {
  const { statusCode } = response;
  const headers = {};
  for (const [k, v] of Object.entries(response[HEADERS] || {})) {
    headers[k] = v;
  }

  let isBase64Encoded = false;
  const body = ServerlessResponse.body(response).toString('utf8');

  return { statusCode, headers, isBase64Encoded, body };
}

// --- Handler ---

let appPromise = null;

async function getApp() {
  if (!appPromise) {
    appPromise = import(pathToFileURL(appPath).href);
  }
  return appPromise;
}

export const handler = async (event_, context = {}) => {
  const event = event_ || {};
  event.requestContext = event.requestContext || {};
  event.body = event.body || '';
  event.headers = event.headers || {};

  if (event.version === '2.0') {
    event.requestContext.authorizer = event.requestContext.authorizer || {};
    event.requestContext.http.method = event.requestContext.http.method || 'GET';
  } else {
    event.requestContext.identity = event.requestContext.identity || {};
    event.httpMethod = event.httpMethod || 'GET';
  }

  const method = requestMethod(event);
  const remoteAddress = requestRemoteAddress(event);
  const headers = requestHeaders(event);
  const body = requestBody(event);
  const url = requestUrl(event);

  const appModule = await getApp();
  const app = appModule.default;

  const req = new ServerlessRequest({ method, headers, body, remoteAddress, url });
  req.requestContext = event.requestContext;
  req.apiGateway = { event, context };

  const response = new ServerlessResponse({ method });

  return new Promise((resolve) => {
    response.once('finish', () => {
      resolve(formatResponse(event, response));
    });
    response.once('close', () => {
      resolve(formatResponse(event, response));
    });

    app(req, response);
  });
};
