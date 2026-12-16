const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { nodeEnv } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const analyzeRoutes = require('./routes/analyze.routes');
const scanRoutes = require('./routes/scan.routes');
const avoidedRoutes = require('./routes/avoided.routes');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));
if (nodeEnv !== 'test') app.use(morgan('dev'));

app.get('/', (req, res) => {
  res.json({ success: true, message: 'Halal Detector API berjalan', data: { version: '1.0.0' } });
});

app.use('/auth', authRoutes);
app.use('/analyze', analyzeRoutes);
app.use('/scans', scanRoutes);
app.use('/avoided-ingredients', avoidedRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
