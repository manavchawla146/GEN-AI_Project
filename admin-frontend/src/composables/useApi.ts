import api from '@/api'

export function useApi() {
  async function request<T>(method: string, path: string, data?: any, isFormData = false): Promise<T> {
    try {
      let response
      const config: any = {
        headers: {},
      }

      if (isFormData) {
        config.headers['Content-Type'] = 'multipart/form-data'
      } else if (data) {
        config.headers['Content-Type'] = 'application/json'
      }

      switch (method.toLowerCase()) {
        case 'get':
          response = await api.get(path, config)
          break
        case 'post':
          response = await api.post(path, data, config)
          break
        case 'put':
          response = await api.put(path, data, config)
          break
        case 'delete':
          response = await api.delete(path, config)
          break
        default:
          throw new Error(`Unsupported method: ${method}`)
      }
      return response.data as T
    } catch (error: any) {
      const message = (error.response && error.response.data && (error.response.data.error || error.response.data.message)) || error.message || 'An unexpected error occurred'
      throw new Error(message)
    }
  }

  return {
    get: <T>(path: string) => request<T>('get', path),
    post: <T>(path: string, data?: any) => request<T>('post', path, data),
    put: <T>(path: string, data?: any) => request<T>('put', path, data),
    del: <T>(path: string) => request<T>('delete', path),
    upload: <T>(path: string, formData: FormData) => request<T>('post', path, formData, true)
  }
}