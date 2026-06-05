import axios from 'axios'

const api = axios.create({
  baseURL: '/',
  withCredentials: true,
  timeout: 35000
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export function apiGet(url, config = {}) {
  return api.get(url, config)
}

export function apiPost(url, data = {}, config = {}) {
  return api.post(url, data, config)
}

export default api
