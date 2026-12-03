const apiAdapter = require('./apiAdapter');

const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const hopByHopHeaders = [
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade'
];

function forwardedHeaders(headers) {
  const result = { ...headers };
  const connectionHeaders = (headers.connection || '').split(',');
  for (const header of hopByHopHeaders.concat(connectionHeaders)) {
    delete result[header.trim().toLowerCase()];
  }
  return result;
}

module.exports = (baseURL) => {
  const api = apiAdapter(baseURL);

  return async (req, res) => {
    if (!methods.includes(req.method)) {
      res.set('Allow', methods.join(', ')).sendStatus(405);
      return;
    }

    const headers = forwardedHeaders(req.headers);
    delete headers.host;
    const controller = new AbortController();
    req.on('aborted', () => controller.abort());
    res.on('close', () => {
      if (!res.writableFinished) controller.abort();
    });

    try {
      const response = await api.request({
        method: req.method,
        url: req.originalUrl,
        headers,
        data: req,
        signal: controller.signal,
        responseType: 'stream',
        validateStatus: () => true,
        maxRedirects: 0,
        decompress: false
      });

      res.status(response.status).set(forwardedHeaders(response.headers));
      response.data.on('error', (error) => {
        console.error('Backend response stream failed:', error.message);
        res.destroy(error);
      });
      response.data.pipe(res);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('Backend request failed:', error.message);
      res.status(error.code === 'ECONNABORTED' ? 504 : 502).json({
        error: error.code === 'ECONNABORTED' ? 'Backend timeout' : 'Backend unavailable'
      });
    }
  };
};
