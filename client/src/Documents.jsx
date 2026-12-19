import { useEffect, useState } from 'react';

export default function Documents() {
  const [file, setFile] = useState(null);
  const [documents, setDocuments] = useState(null);
  const [listError, setListError] = useState('');
  const [status, setStatus] = useState('');
  const [uploading, setUploading] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/documents', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        setDocuments(data.documents);
        setListError('');
      } catch {
        if (!controller.signal.aborted) setListError('Could not load the document list.');
      }
    }
    load();
    return () => controller.abort();
  }, [revision]);

  async function upload(event) {
    event.preventDefault();
    if (!file || uploading) return;
    const form = event.currentTarget;
    const body = new FormData();
    body.append('file', file);
    setUploading(true);
    setStatus('');
    try {
      const response = await fetch('/api/documents', { method: 'POST', body });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setStatus(data?.error?.message || data?.error || `Upload failed (HTTP ${response.status}).`);
        return;
      }
      setStatus(`Uploaded ${file.name}.`);
      setFile(null);
      form.reset();
      setRevision(value => value + 1);
    } catch {
      setStatus('Upload interrupted. Check the backend and refresh the list before retrying.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={upload} className="documents">
      <h2>Documents</h2>
      <label htmlFor="pdf">Choose a PDF (up to 5 MiB)</label>
      <input id="pdf" type="file" accept=".pdf,application/pdf" disabled={uploading}
        onChange={event => { setFile(event.target.files[0] || null); setStatus(''); }} />
      <button disabled={!file || uploading}>{uploading ? 'Uploading…' : 'Upload PDF'}</button>
      <div role="status">{status}</div>
      {listError ? (
        <div>{listError} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry list</button></div>
      ) : documents === null ? <p>Loading documents…</p> : documents.length === 0 ? <p>No PDFs uploaded yet.</p> : (
        <ul>
          {documents.map(doc => (
            <li key={doc.id}><strong>{doc.fileName}</strong> · {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} · {doc.chunkCount} {doc.chunkCount === 1 ? 'chunk' : 'chunks'}</li>
          ))}
        </ul>
      )}
    </form>
  );
}
