const axios = require('axios');

module.exports = (baseURLsrv) => {
    const timeout = Number(process.env.TIME_OUT || 10000);
    if (!Number.isFinite(timeout) || timeout <= 0) {
        throw new Error('TIME_OUT must be a positive number of milliseconds');
    }

    return axios.create({
        baseURL: baseURLsrv,
        timeout,
    });
};