/*
 *
 * Helper: `createOptimizedAxiosRequest`.
 *
 */
import axios from "axios";

// Create axios instance with optimized defaults
const optimizedAxios = axios.create({
  timeout: 30000, // 30 seconds timeout
  maxRedirects: 5,
  validateStatus: (status) => status < 500, // Don't throw on 4xx errors
});

// Add request interceptor for logging
optimizedAxios.interceptors.request.use(
  (config) => {
    console.log(
      `Making ${config.method?.toUpperCase()} request to: ${config.url}`
    );
    return config;
  },
  (error) => {
    console.warn("Request interceptor error:", error.message);
    return Promise.reject(error);
  }
);

// Add response interceptor for better error handling
optimizedAxios.interceptors.response.use(
  (response) => {
    console.log(
      `Response received from ${response.config.url}: ${response.status}`
    );
    return response;
  },
  (error) => {
    const { config, response } = error;
    console.warn(
      `Request failed for ${config?.url}: ${response?.status || error.code} - ${
        error.message
      }`
    );
    return Promise.reject(error);
  }
);

const createOptimizedAxiosRequest = async ({
  apiUrl,
  bodyData,
  requestOptions,
  retries = 2,
}) => {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data, status } = await optimizedAxios.post(
        apiUrl,
        bodyData,
        requestOptions
      );
      return {
        response: data,
        responseStatus: status,
      };
    } catch (error) {
      lastError = error;

      // Don't retry on client errors (4xx)
      if (error.response?.status >= 400 && error.response?.status < 500) {
        break;
      }

      // Don't retry on network errors after max attempts
      if (attempt === retries) {
        break;
      }

      // Wait before retrying (exponential backoff)
      const delay = Math.pow(2, attempt) * 1000;
      console.log(
        `Retrying request in ${delay}ms (attempt ${attempt + 1}/${retries + 1})`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  // Return error response in consistent format
  const { response: serverResponse } = lastError || {};
  const { data: responseData, status } = serverResponse || {};

  return {
    response: responseData || { error: lastError?.message },
    responseStatus: status || 500,
  };
};

export default createOptimizedAxiosRequest;
