import { Logger } from '@nestjs/common';

export const apiLoggerMiddleware = (req, res, next) => {
  const logger = new Logger('ApiLogger');
  const start = Date.now();
  res.on('close', () => {
    const end = Date.now();
    logger.warn(
      `${req.method} ${req.url} - ${res.statusCode} ${end - start}ms`,
    );
  });
  next();
};
