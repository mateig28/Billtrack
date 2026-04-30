import path from 'path';
import express from 'express';
import app from './app';

const PORT = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === 'production';

// Pe Railway: serverul servește și frontend-ul static
if (isProduction) {
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDistPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server pornit pe portul ${PORT} (${isProduction ? 'producție' : 'development'})`);
});

export default app;
