/** The server refused the file and said why, in a text for the user. */
export class UploadRefusedError extends Error {}

/** Sends an image of a note and returns its address. */
export async function uploadImage(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  const response = await fetch('/api/upload', { method: 'POST', body: formData })
  const data = await response.json().catch(() => ({}))
  if (response.ok) return data.url
  if (data.errorKey) throw new UploadRefusedError(data.error)
  throw new Error('Upload failed')
}
