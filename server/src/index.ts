import path from 'path';
import express from 'express';
import app from './app';

const PORT = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === 'production';

// In production (non-Vercel hosts): the server also serves the static frontend
if (isProduction) {
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDistPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} (${isProduction ? 'production' : 'development'})`);
});

export default app;
