export function extractData(response) {
  return response?.data?.data ?? response?.data
}

export function extractSuccess(response) {
  return response?.data?.success ?? false
}

export function extractMessage(response) {
  return response?.data?.message || ''
}
