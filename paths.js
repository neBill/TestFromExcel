// paths.js
import os from 'os';
import path from 'path';
import fs from 'fs';

const isNetlify = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
const baseDir = isNetlify ? os.tmpdir() : process.cwd();

export const uploadsDir = path.join(baseDir, 'uploads');
export const processedDir = path.join(baseDir, 'processed');

export function ensureDirs() {
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(processedDir, { recursive: true });
}
