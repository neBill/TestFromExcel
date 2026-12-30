// netlify/functions/express.cjs
const serverless = require('serverless-http');
const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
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
app.use(express.static(path.join(process.cwd(), 'public')));

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <title>Загрузка Excel‑файла</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <div class="container">
    <h1>Загрузка и обработка Excel‑файла</h1>
    <form action="/upload" method="post" enctype="multipart/form-data">
      <input type="file" name="excelFile" accept=".xlsx" required>
      <button type="submit">Загрузить и обработать</button>
      <br><br>
      <a href="/files">Посмотреть созданные файлы</a>
    </form>
  </div>
</body>
</html>`);
});

app.post('/upload', multer({ storage: multer.diskStorage({
  destination: (req, file, cb) => { ensureDirs(); cb(null, uploadsDir); },
  filename: (req, file, cb) => { cb(null, `${Date.now()}-${path.basename(file.originalname)}`); }
})}).single('excelFile'), (req, res) => {
  if (!req.file) return res.status(400).send('Файл не был загружен.');
  const jsFileName = getDataFromExcel(req.file.path);
  res.send(`<!DOCTYPE html>
<html>
<head><title>Файл готов</title>
<style>body{font-family:Arial;text-align:center;margin-top:50px}.btn{display:inline-block;padding:10px 20px;background:#007bff;color:white;text-decoration:none;border-radius:5px;margin:10px}.btn:hover{background:#0056b3}</style>
</head>
<body>
<h1>Файл готов к скачиванию!</h1>
<a href="/download/${jsFileName}" class="btn">Скачать ${jsFileName}</a>
<br>
<a href="/download-complete/${jsFileName}" class="btn" style="background:#28a745">Завершить и вернуться на главную</a>
<br>
<a href="/files" class="btn" style="background:#6c757d">К списку файлов</a>
</body></html>`);
});

app.get('/download/:fileName', (req, res) => {
  const fileName = req.params.fileName;
  const cleanFileName = path.basename(fileName);
  if (fileName !== cleanFileName) return res.status(400).send('Недопустимое имя файла.');
  const filePath = path.join(processedDir, cleanFileName);
  if (!fs.existsSync(filePath)) return res.status(404).send('Файл не найден.');
  const stats = fs.statSync(filePath);
  if (!stats.isFile()) return res.status(400).send('Не является файлом.');
  res.setHeader('Content-Type', 'application/javascript');
  res.download(filePath, cleanFileName);
});

app.get('/download-complete/:fileName', (req, res) => {
  const cleanFileName = path.basename(req.params.fileName);
  const filePath = path.join(processedDir, cleanFileName);
  fs.unlink(filePath, () => res.redirect('/'));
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
    const onlyFiles = fileStats.filter(item => item.isFile);
    let rows = '';
    if (onlyFiles.length === 0) {
      rows = '<p>В папке processed пока нет файлов.</p>';
    } else {
      for (const file of onlyFiles) {
        rows += `<tr><td>${file.name}</td><td>${(file.size/1024).toFixed(2)} KB</td><td>${new Date(file.modified).toLocaleString()}</td><td><a href="/download/${file.name}" class="download-btn">Скачать</a></td></tr>`;
      }
    }
    res.send(`<!DOCTYPE html>
<html>
<head><title>Список файлов</title>
<style>body{font-family:Arial;margin:40px}.header{text-align:center;margin-bottom:30px}.back-btn{display:inline-block;padding:10px 20px;background:#6c757d;color:white;text-decoration:none;border-radius:5px;margin-bottom:20px}.error{color:red;text-align:center}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:12px;text-align:left}th{background-color:#f2f2f2}tr:nth-child(even){background-color:#f9f9f9}.download-btn{padding:5px 10px;background:#007bff;color:white;text-decoration:none;border-radius:3px;font-size:0.9em}</style>
</head>
<body>
<div class="header"><h1>Список файлов</h1><a href="/" class="back-btn">← На главную</a></div>
<table><thead><tr><th>Имя файла</th><th>Размер</th><th>Дата</th><th>Действия</th></tr></thead><tbody>${rows}</tbody></table>
</body></html>`);
  } catch (error) {
    console.error('Ошибка:', error);
    res.send('<p style="color:red;text-align:center">Ошибка при чтении папки с файлами.</p>');
  }
});

const handler = serverless(app);
module.exports.handler = handler;
