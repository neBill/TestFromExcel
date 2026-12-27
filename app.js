// import express from 'express';
// //import ejs from 'ejs';
// import multer from 'multer';

// import path from 'path';
// import fs from 'fs';
// //import { parsXlsx } from './parser.js';
// import { getDataFromExcel } from './multiparser.js';
// import { fileURLToPath } from 'url';

// const app = express();
// const PORT = 5050;

// // Эмуляция __dirname для ES Modules
//  const __filename = fileURLToPath(import.meta.url);
//  const __dirname = path.dirname(__filename);

// // Создание папок, если их нет
// const uploads = path.join(__dirname, 'uploads');
// const processed = path.join(__dirname, 'processed');

// // Настройка EJS
// app.set('view engine', 'ejs');
// app.set('views', path.join(process.cwd(), 'views'));

// // Статические файлы
// app.use(express.static('public'));

// // Конфигурация Multer для загрузки файлов
// const storage = multer.diskStorage({
//   destination: (req, file, cb) => {
//     cb(null, 'uploads/');
//   },
//   filename: (req, file, cb) => {
//     cb(null, Date.now() + '-' + file.originalname);
//   }
// });

// const upload = multer({ storage: storage });

// // Главная страница с формой загрузки
// app.get('/', (req, res) => {
//   res.render('index');
// });

// // Обработка загрузки и обработки файла
// app.post('/upload', upload.single('excelFile'), (req, res) => {
//   if (!req.file) {
//     return res.status(400).send('Файл не был загружен.');  }

//   //const jsFileName = parsXlsx(req.file.path)

//   const jsFileName = getDataFromExcel(req.file.path)

//   //const result = getDataFromExcel(req.file.path)



//   res.render('download', { fileName: jsFileName });

//  // console.log(result);

  
// });



// app.get('/download/:fileName', (req, res) => {
//   const fileName = req.params.fileName;
//   const filePath = path.join(processed, fileName);

//   console.log('Попытка скачать файл:', filePath);

//   // Валидация имени файла
//   const cleanFileName = path.basename(fileName);
//   if (fileName !== cleanFileName) {
//     return res.status(400).send('Недопустимое имя файла.');
//   }

//   // Проверка существования файла
//   fs.access(filePath, fs.constants.F_OK, (err) => {
//     if (err) {
//       console.error('Файл не найден:', filePath);
//       return res.status(404).send('Файл не найден.');
//     }

//     // Проверка, что это файл, а не папка
//     fs.stat(filePath, (statErr, stats) => {
//       if (statErr) {
//         console.error('Ошибка получения информации о файле:', statErr);
//         return res.status(500).send('Ошибка доступа к файлу.');
//       }
//       if (!stats.isFile()) {
//         console.error('Указанный путь — не файл:', filePath);
//         return res.status(400).send('Указанный ресурс не является файлом.');
//       }

//       // Установка заголовков
//       res.setHeader('Content-Type', 'application/javascript');
//       res.setHeader('Content-Disposition', `attachment; filename="${cleanFileName}"`);

//       // Скачивание файла — это завершает ответ
//       res.download(filePath, (downloadErr) => {
//         if (downloadErr) {
//           console.error('Ошибка скачивания файла:', downloadErr);
//           if (!res.headersSent) {
//             res.status(500).send('Ошибка при скачивании файла.');
//           }
//         } else {
//           console.log('Файл успешно скачан:', cleanFileName);
//           // НЕ делаем ничего с res здесь — ответ уже отправлен!
//         }
//       });
//     });
//   });
// });

// app.get('/download-complete/:fileName', (req, res) => {
//   const fileName = req.params.fileName;
//   const filePath = path.join(processed, fileName);

//   console.log('Попытка удалить файл после скачивания:', filePath);

//   // Удаление файла
//   fs.unlink(filePath, (deleteErr) => {
//     if (deleteErr) {
//       console.error('Не удалось удалить файл:', deleteErr);
//       // Продолжаем перенаправление даже если удаление не удалось
//     } else {
//       console.log('Файл удалён после скачивания:', fileName);
//     }

//     // Перенаправление на главную — новый ответ
//     res.redirect('/');
//   });
// });



// app.get('/files', async (req, res) => {
//   try {
//     // Проверяем существование папки
//     if (!fs.existsSync(processed)) {
//       fs.mkdirSync(processed, { recursive: true });
//       return res.render('files', { files: [], error: 'Папка processed создана, файлов пока нет.' });
//     }

//     // Читаем содержимое папки (асинхронно)
//     const files = await fs.promises.readdir(processed);


//     // Фильтруем только файлы (исключаем подпапки)
//     const fileStats = await Promise.all(
//       files.map(async (fileName) => {
//         const filePath = path.join(processed, fileName);
//         const stats = await fs.promises.stat(filePath);
//         return {
//           name: fileName,
//           isFile: stats.isFile(),
//           size: stats.size,
//           modified: stats.mtime
//         };
//       })
//     );

//     const onlyFiles = fileStats.filter(item => item.isFile);

//     res.render('files', {
//       files: onlyFiles,
//       error: null
//     });
//   } catch (error) {
//     console.error('Ошибка чтения папки processed:', error);
//     res.render('files', {
//       files: [],
//       error: 'Ошибка при чтении папки с файлами.'
//     });
//   }
// });


// app.listen(PORT, () => {
//   console.log(`Сервер запущен на http://localhost:${PORT}`);
// });

////////////////////////

// app.js
import express from 'express';
import multer from 'multer';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { getDataFromExcel } from './multiparser.js';
import { uploadsDir, processedDir, ensureDirs } from './paths.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

ensureDirs();


const app = express();

// На Netlify писать можно только во временную директорию ОС (/tmp)
const baseTmpDir = process.env.NETLIFY ? os.tmpdir() : process.cwd();
const uploads = path.join(baseTmpDir, 'uploads');
const processed = path.join(baseTmpDir, 'processed');

fs.mkdirSync(uploads, { recursive: true });
fs.mkdirSync(processed, { recursive: true });

app.set('view engine', 'ejs');
app.set('views', join(__dirname, 'views'));

app.use(express.static(join(__dirname, 'public')));

// const storage = multer.diskStorage({
//   destination: (req, file, cb) => {
//     fs.mkdirSync(uploads, { recursive: true });
//     cb(null, uploadsDir);
//   },
//   filename: (req, file, cb) => {
//     cb(null, `${Date.now()}-${path.basename(file.originalname)}`);
//   }
// });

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

  const filePath = path.join(processed, cleanFileName);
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
  const filePath = path.join(processed, cleanFileName);

  fs.unlink(filePath, () => {
    res.redirect('/');
  });
});

app.get('/files', async (req, res) => {
  try {
    fs.mkdirSync(processed, { recursive: true });
    const files = await fs.promises.readdir(processed);

    const fileStats = await Promise.all(
      files.map(async (fileName) => {
        const filePath = path.join(processed, fileName);
        const stats = await fs.promises.stat(filePath);
        return {
          name: fileName,
          isFile: stats.isFile(),
          size: stats.size,
          modified: stats.mtime
        };
      })
    );

    res.render('files', {
      files: fileStats.filter((item) => item.isFile),
      error: null
    });
  } catch (error) {
    console.error('Ошибка чтения папки processed:', error);
    res.render('files', {
      files: [],
      error: 'Ошибка при чтении папки с файлами.'
    });
  }
});

export default app;
