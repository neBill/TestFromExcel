// paths.js
import os from 'os';
import path from 'path';
import fs from 'fs';

// Netlify Lambda Functions: /var/task — readonly, пишем только в /tmp
const isLambda = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.AWS_LAMBDA_RUNTIME_DIR);
const baseDir = isLambda ? os.tmpdir() : process.cwd();

export const uploadsDir = path.join(baseDir, 'uploads');
export const processedDir = path.join(baseDir, 'processed');

export function ensureDirs() {
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(processedDir, { recursive: true });
}
