// netlify/functions/express.cjs
const serverless = require('serverless-http');
const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const ejs = require('ejs');
const os = require('os');
const path = require('path');
const fs = require('fs');

// === Пути ===
const isLambda = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.AWS_LAMBDA_RUNTIME_DIR);
const baseDir = isLambda ? os.tmpdir() : process.cwd();
const uploadsDir = path.join(baseDir, 'uploads');
const processedDir = path.join(baseDir, 'processed');

function ensureDirs() {
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(processedDir, { recursive: true });
}

ensureDirs();

// === Парсер Excel ===
function getDataFromExcel(filePath) {
  let objectsContainer = [];

  try {
    const workbook = XLSX.readFile(filePath);
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    let testsCount = 0;

    for (let i = 1; i <= data.length; i++) {
      let row = data[i];
      if (row === undefined) continue;

      if (row[1] && row[1].toString() === "ПМ") {
        let question = row[3] ? row[3].toString() : "";
        let answers = [];

        for (let y = 5; y <= 8; y++) {
          const answer = row[y]?.toString().trim();
          if (answer) {
            let id = y - 5;
            let success = id === 0 ? true : false;
            answers.push({ id, success, text: answer });
          }
        }

        let questionsData = { question, answers };
        let arrayName = row[10] ? row[10].toString() : "undefined";

        let found = objectsContainer.find(item => item.testTitle === arrayName);
        if (found) {
          found.testBody.push(questionsData);
        } else {
          found = { testTitle: arrayName, testId: testsCount, testBody: [] };
          objectsContainer.push(found);
          testsCount++;
        }
      }
    }

    const jsContent = `const testBases = ${JSON.stringify(objectsContainer, null, 2)}`;
    const jsFileName = 'fulltest.js';
    const jsFilePath = path.join(processedDir, jsFileName);
    fs.writeFileSync(jsFilePath, jsContent, 'utf-8');

    return jsFileName;
  } catch (error) {
    console.error('Ошибка обработки файла:', error);
    throw error;
  } finally {
    fs.unlink(filePath, () => {});
  }
}

// === Express App ===
const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'views'));
app.use(express.static(path.join(process.cwd(), 'public')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureDirs();
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${path.basename(file.originalname)}`);
  }
});

const upload = multer({ storage });

app.get('/', (req, res) => {
  res.render('index');
});

app.post('/upload', upload.single('excelFile'), (req, res) => {
  if (!req.file) {
    return res.status(400).send('Файл не был загружен.');
  }
  const jsFileName = getDataFromExcel(req.file.path);
  res.render('download', { fileName: jsFileName });
});

app.get('/download/:fileName', (req, res) => {
  const fileName = req.params.fileName;
  const cleanFileName = path.basename(fileName);
  if (fileName !== cleanFileName) {
    return res.status(400).send('Недопустимое имя файла.');
  }
  const filePath = path.join(processedDir, cleanFileName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).send('Файл не найден.');
  }
  const stats = fs.statSync(filePath);
  if (!stats.isFile()) {
    return res.status(400).send('Указанный ресурс не является файлом.');
  }
  res.setHeader('Content-Type', 'application/javascript');
  res.download(filePath, cleanFileName);
});

app.get('/download-complete/:fileName', (req, res) => {
  const cleanFileName = path.basename(req.params.fileName);
  const filePath = path.join(processedDir, cleanFileName);
  fs.unlink(filePath, () => {
    res.redirect('/');
  });
});

app.get('/files', async (req, res) => {
  try {
    fs.mkdirSync(processedDir, { recursive: true });
    const files = await fs.promises.readdir(processedDir);
    const fileStats = await Promise.all(
      files.map(async (fileName) => {
        const filePath = path.join(processedDir, fileName);
        const stats = await fs.promises.stat(filePath);
        return { name: fileName, isFile: stats.isFile(), size: stats.size, modified: stats.mtime };
      })
    );
    res.render('files', { files: fileStats.filter((item) => item.isFile), error: null });
  } catch (error) {
    console.error('Ошибка чтения папки processed:', error);
    res.render('files', { files: [], error: 'Ошибка при чтении папки с файлами.' });
  }
});

// === Netlify Handler ===
const handler = serverless(app);

module.exports.handler = handler;
