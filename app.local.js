// app.local.js
import app from './app.js';

const PORT = 5050;
app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});
